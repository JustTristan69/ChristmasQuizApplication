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
rooms['KERST'] = { code: 'KERST', presenter: null, players: {}, state: 'lobby', questionIndex: -1, questions: defaultQuestions() };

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
    room.questionIndex = 0;
    broadcastQuestion(room);
  });

  socket.on('presenter:next', ({ code }) => {
    const room = rooms[code];
    if (!room || room.presenter !== socket.id) return;
    room.questionIndex++;
    if (room.questionIndex >= room.questions.length) {
      room.state = 'finished';
      io.to(code).emit('game:finished', { leaderboard: leaderboard(room) });
      io.to(room.presenter).emit('game:finished', { leaderboard: leaderboard(room) });
      return;
    }
    room.state = 'question';
    // reset answers
    Object.values(room.players).forEach(p => { p.lastAnswer = null; p.lastAnswerTime = null; });
    broadcastQuestion(room);
  });

  socket.on('presenter:reveal', ({ code }) => {
    const room = rooms[code];
    if (!room || room.presenter !== socket.id) return;
    room.state = 'reveal';
    const q = room.questions[room.questionIndex];
    io.to(code).emit('question:reveal', { correctIndex: q.correctIndex, leaderboard: leaderboard(room) });
    io.to(room.presenter).emit('question:reveal', { correctIndex: q.correctIndex, leaderboard: leaderboard(room) });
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
        io.to(room.presenter).emit('lobby:update', { players: Object.values(room.players) });
      }
    }
  });
});

function broadcastQuestion(room) {
  const q = room.questions[room.questionIndex];
  room.questionStart = Date.now();
  Object.values(room.players).forEach(p => { p.lastAnswer = null; p.lastAnswerTime = null; });
  const payload = { index: room.questionIndex, total: room.questions.length, question: q.question, options: q.options, timeLimit: q.timeLimit };
  io.to(room.code).emit('question:new', payload);
  io.to(room.presenter).emit('question:new', { ...payload, correctIndex: q.correctIndex, players: Object.values(room.players) });
}

function leaderboard(room) {
  return Object.values(room.players).sort((a,b) => b.score - a.score).map(p => ({ name: p.name, score: p.score, lastAnswer: p.lastAnswer, lastAnswerTime: p.lastAnswerTime }));
}

function defaultQuestions() {
  return [
    { question: 'Welke kleur heeft de kerstman zijn pak?', options: ['Blauw','Rood','Groen','Wit'], correctIndex: 1, timeLimit: 20 },
    { question: 'In welk land is glühwein het populairst?', options: ['Duitsland','Frankrijk','Italië','Spanje'], correctIndex: 0, timeLimit: 20 },
    { question: 'Hoeveel rendieren trekt de slee van de kerstman (incl. Rudolf)?', options: ['8','9','10','12'], correctIndex: 1, timeLimit: 20 },
    { question: 'Welk liedje begint met "Last Christmas I gave you my heart"?', options: ['Wham!','Band Aid','Mariah Carey','Bing Crosby'], correctIndex: 0, timeLimit: 20 },
    { question: 'Wat eet de kerstman traditioneel?', options: ['Pizza','Koekjes en melk','Hamburger','Sushi'], correctIndex: 1, timeLimit: 20 }
  ];
}

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log('Server running on port', PORT));

