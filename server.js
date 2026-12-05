const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const QRCode = require('qrcode');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.use(express.static('public'));
app.use(express.json());

// In-memory rooms
const rooms = {};
rooms['KERST'] = { code: 'KERST', presenter: null, players: {}, state: 'lobby', roundIndex: -1, questions: defaultQuestions() };

function genCode() {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

function getBaseUrl(req) {
  const proto = req.headers['x-forwarded-proto'] || req.protocol;
  const host = req.headers['x-forwarded-host'] || req.get('host');
  return `${proto}://${host}`;
}

app.get('/api/room/:code/qr', async (req, res) => {
  const code = req.params.code.toUpperCase();
  const base = getBaseUrl(req);
  const url = `${base}/player/?room=${code}`;
  try {
    const dataUrl = await QRCode.toDataURL(url, { width: 300 });
    res.json({ dataUrl, url });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

io.on('connection', (socket) => {
  socket.on('presenter:create', async () => {
    const code = 'KERST';
    rooms[code] = { code, presenter: socket.id, players: {}, state: 'lobby', questionIndex: -1, questions: defaultQuestions() };
    socket.join(code);
    socket.emit('lobby:update', { players: Object.values(rooms[code].players) });
    const base = process.env.RENDER_EXTERNAL_URL || process.env.BASE_URL || `http://localhost:${process.env.PORT||3000}`;
    const url = `${base.replace(/\/$/,'')}/player/?room=${code}`;
    let dataUrl = '';
    try { dataUrl = await QRCode.toDataURL(url, { width: 300 }); } catch(e){ console.error('QR err', e); }
    socket.emit('room:created', { code, dataUrl, url });
  });

  socket.on('player:join', ({ code, name }) => {
    code = (code || '').toUpperCase();
    const room = rooms[code];
    if (!room) return socket.emit('error', 'Room not found');
    if (room.state !== 'lobby') return socket.emit('error', 'Game already started');
    const id = socket.id;
    room.players[id] = { id, name, score: 0, lastAnswerTime: null, lastAnswer: null };
    socket.join(code);
    socket.emit('player:joined', { code, name });
    io.to(room.presenter).emit('lobby:update', { players: Object.values(room.players) });
  });

  socket.on('presenter:start', ({ code }) => {
    const room = rooms[code];
    if (!room || room.presenter !== socket.id) return;
    room.state = 'question';
    room.roundIndex = 0;
    room.questionIndex = 0;
    broadcastRoundStart(room);
    setTimeout(() => broadcastQuestion(room), 3500);
  });

  socket.on('presenter:next', ({ code }) => {
    const room = rooms[code];
    if (!room || room.presenter !== socket.id) return;
    room.questionIndex++;
    const currentRound = room.questions[room.roundIndex];
    if (room.questionIndex >= currentRound.questions.length) {
      room.roundIndex++;
      if (room.roundIndex >= room.questions.length) {
        room.state = 'finished';
        io.to(code).emit('game:finished', { leaderboard: leaderboard(room) });
        io.to(room.presenter).emit('game:finished', { leaderboard: leaderboard(room) });
        return;
      }
      room.questionIndex = 0;
      broadcastRoundStart(room);
      setTimeout(() => broadcastQuestion(room), 3500);
      return;
    }
    room.state = 'question';
    Object.values(room.players).forEach(p => { p.lastAnswer = null; p.lastAnswerTime = null; });
    broadcastQuestion(room);
  });

  socket.on('presenter:reveal', ({ code }) => {
    const room = rooms[code];
    if (!room || room.presenter !== socket.id) return;
    revealQuestion(room);
  });

  socket.on('presenter:kick', ({ code, playerId }) => {
    const room = rooms[code];
    if (!room || room.presenter !== socket.id) return;
    const playerSocket = io.sockets.sockets.get(playerId);
    if (playerSocket) {
      playerSocket.emit('kicked', 'Je bent gekicked door de presentator');
      playerSocket.leave(code);
      playerSocket.disconnect(true);
    }
    delete room.players[playerId];
    const players = Object.values(room.players);
    io.to(room.presenter).emit('lobby:update', { players });
    if (room.state === 'question') io.to(room.presenter).emit('answer:update', { players });
  });

  socket.on('player:answer', ({ code, answerIndex }) => {
    const room = rooms[code];
    if (!room || room.state !== 'question') return;
    const p = room.players[socket.id];
    if (!p || p.lastAnswer !== null) return;
    p.lastAnswer = answerIndex;
    p.lastAnswerTime = Date.now();
    const q = room.questions[room.questionIndex];
    if (answerIndex === q.correctIndex) {
      const elapsed = (Date.now() - room.questionStart) / 1000;
      const points = Math.max(100, Math.round(1000 - elapsed * 50));
      p.score += points;
    }
    io.to(room.presenter).emit('answer:update', { players: Object.values(room.players) });
    const players = Object.values(room.players);
    if (players.length > 0 && players.every(player => player.lastAnswer !== null)) revealQuestion(room);
  });

  socket.on('disconnect', () => {
    for (const code in rooms) {
      const room = rooms[code];
      if (room.presenter === socket.id) {
        room.presenter = null;
        return;
      }
      if (room.players[socket.id]) {
        delete room.players[socket.id];
        const players = Object.values(room.players);
        if (room.presenter) {
          io.to(room.presenter).emit('lobby:update', { players });
          if (room.state === 'question') io.to(room.presenter).emit('answer:update', { players });
        }
        if (room.state === 'question' && players.length > 0 && players.every(player => player.lastAnswer !== null)) revealQuestion(room);
      }
    }
  });
});

function revealQuestion(room) {
  if (!room || room.state !== 'question') return;
  const players = Object.values(room.players);
  if (players.length === 0 || !players.every(player => player.lastAnswer !== null)) return;
  room.state = 'reveal';
  const q = room.questions[room.questionIndex];
  io.to(room.code).emit('question:reveal', { correctIndex: q.correctIndex, leaderboard: leaderboard(room) });
}

function broadcastQuestion(room) {
  const round = room.questions[room.roundIndex];
  const q = round.questions[room.questionIndex];
  room.questionStart = Date.now();
  Object.values(room.players).forEach(p => { p.lastAnswer = null; p.lastAnswerTime = null; });
  const payload = { index: room.questionIndex, total: round.questions.length, question: q.question, options: q.options, timeLimit: q.timeLimit, isAudioQuestion: Boolean(q.isAudioQuestion), roundName: round.name, roundDescription: round.description };
  io.to(room.code).emit('question:new', payload);
  io.to(room.presenter).emit('question:new', { ...payload, correctIndex: q.correctIndex, players: Object.values(room.players) });
}

function broadcastRoundStart(room) {
  const round = room.questions[room.roundIndex];
  io.to(room.code).emit('round:start', { roundIndex: room.roundIndex, roundName: round.name, roundDescription: round.description, totalRounds: room.questions.length });
}

function leaderboard(room) {
  return Object.values(room.players).sort((a,b) => b.score - a.score).map(p => ({ name: p.name, score: p.score, lastAnswer: p.lastAnswer, lastAnswerTime: p.lastAnswerTime }));
}

function defaultQuestions() {
  return [
    {
      name: 'Ronde 1: Kerstkennis',
      description: 'Toon aan dat jij de ultieme kerst-expert bent!',
      questions: [
        { question: 'Wat vieren christenen met kerst?', options: ['De geboorte van Jezus Christus','De dood van Jezus Christus','De aankondiging van de geboorte van Jezus Christus','De aankomst van de drie wijzen bij Jezus'], correctIndex: 0, timeLimit: 20 },
        { question: 'Waarom leggen mensen cadeautjes onder de kerstboom?', options: ['Als herinnering aan de geschenken die de drie wijzen aan Jezus gaven','Als symbool voor de cadeaus die de kerstman vroeger aan kinderen gaf','Omdat kerst vroeger het traditionele moment was om elkaar nieuwjaarsgeschenken te geven','Als verwijzing naar de geschenken die Jozef en Maria bij de geboorte kregen'], correctIndex: 0, timeLimit: 20 },
        { question: 'Hoe heet de plant waaronder mensen elkaar traditioneel mogen kussen met kerst?', options: ['Hulst','Maretak','Kerstroos','Klimop'], correctIndex: 1, timeLimit: 20 },
        { question: 'Wat wordt traditioneel boven op de kerstboom geplaatst?', options: ['Een engel of een ster','Een bel of een kaars','Een kerstkrans of een hulsttak','Een sneeuwvlok of een rendier'], correctIndex: 0, timeLimit: 20 },
        { question: 'Welk kerstlied wordt afgespeeld? Luister naar het audiofragment.', options: ['Last Christmas','All I Want for Christmas Is You',`Do They Know It's Christmas?`,'Merry Christmas Everyone'], correctIndex: 0, timeLimit: 20, isAudioQuestion: true },
        { question: 'Hoe heet het rendier met de rode neus?', options: ['Dasher','Blitzen','Rudolph','Comet'], correctIndex: 2, timeLimit: 20 },
        { question: 'Hoeveel rendieren trekken de slee van de Kerstman als je Rudolph meetelt?', options: ['6','8','9','12'], correctIndex: 2, timeLimit: 20 },
        { question: 'Wat zit er traditioneel in een kerststol?', options: ['Amandelspijs','Banketbakkersroom','Marsepein','Vanillepudding'], correctIndex: 0, timeLimit: 20 },
        { question: 'Hoe heet de periode van vier zondagen vóór kerst?', options: ['Advent','Epifanie','Kersttijd','Midwinter'], correctIndex: 0, timeLimit: 20 },
        { question: 'Welke kleur had de kerstman vroeger in sommige oude afbeeldingen, voordat rood zijn bekende kleur werd?', options: ['Groen','Paars','Blauw','Zwart'], correctIndex: 0, timeLimit: 20 }
      ]
    }
  ];
}

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log('Server running on port', PORT));

