const config = require('../config');
const roomManager = require('../rooms/manager');
const { leaderboard } = require('./game');
const QRCode = require('qrcode');

async function handlePresenterCreate(socket, io, { password }) {
  if (password !== config.presenterPassword) {
    return socket.emit('presenter:auth', { success: false, message: 'Onjuist wachtwoord' });
  }

  const code = config.roomCode;
  // Use getOrCreateRoom to preserve existing room with player scores
  let room = roomManager.getRoom(code);
  const isNewRoom = !room;
  
  if (isNewRoom) {
    room = roomManager.createRoom(code, config);
  } else {
    // Reset for new game but preserve players
    room.state = 'lobby';
    room.roundIndex = -1;
    room.questionIndex = -1;
    room.presenter = socket.id;
  }
  
  room.presenter = socket.id;
  socket.join(code);
  socket.emit('lobby:update', { players: Object.values(room.players) });

  const base = process.env.RENDER_EXTERNAL_URL || process.env.BASE_URL || `http://localhost:${config.port}`;
  const url = `${base.replace(/\/$/,'')}/player/?room=${code}`;
  
  socket.emit('room:created', { code, url, isNewRoom });
  socket.emit('presenter:auth', { success: true });

  // QR code asynchroon genereren zodat auth niet geblokkeerd wordt
  QRCode.toDataURL(url, { width: 300 }).then(dataUrl => {
    socket.emit('room:qr', { code, dataUrl });
  }).catch(e => {
    console.error('QR code generation failed:', e.message);
  });
}

async function handlePresenterRejoin(socket, io, { code, socketId, newSocketId }) {
  code = (code || '').toUpperCase();
  const room = roomManager.getRoom(code);
  if (!room) return socket.emit('presenter:rejoined', { state: 'none' });

  room.presenter = newSocketId;
  socket.join(code);

  if (room.state === 'lobby') {
    socket.emit('presenter:rejoined', { state: 'lobby', code: room.code, players: Object.values(room.players) });
  } else if (room.state === 'question' || room.state === 'reveal') {
    const round = room.questions[room.roundIndex];
    const q = round.questions[room.questionIndex];
    socket.emit('presenter:rejoined', {
      state: room.state,
      code: room.code,
      questionIndex: room.questionIndex,
      round: round,
      players: Object.values(room.players),
      correctIndex: room.state === 'reveal' ? q.correctIndex : undefined
    });
  } else if (room.state === 'roundIntro') {
    const round = room.questions[room.roundIndex];
    socket.emit('presenter:rejoined', {
      state: room.state,
      code: room.code,
      roundIndex: room.roundIndex,
      roundName: round.name,
      roundDescription: round.description,
      emoji: round.emoji,
      totalRounds: room.questions.length
    });
  } else if (room.state === 'feud') {
    const round = room.questions[room.roundIndex];
    const q = round.questions[room.questionIndex];
    socket.emit('presenter:rejoined', {
      state: room.state,
      code: room.code,
      roundIndex: room.roundIndex,
      questionIndex: room.questionIndex,
      round: round,
      players: Object.values(room.players),
      feud: room.feud
    });
  } else if (room.state === 'roundEnd' || room.state === 'finished') {
    const finishedRound = room.questions[room.roundIndex];
    socket.emit('presenter:rejoined', {
      state: room.state,
      code: room.code,
      roundIndex: room.roundIndex,
      roundName: finishedRound ? finishedRound.name : '',
      roundDescription: finishedRound ? finishedRound.description : '',
      leaderboard: leaderboard(room),
      totalRounds: room.questions.length,
      isFinal: room.state === 'finished'
    });
  } else {
    socket.emit('presenter:rejoined', { state: 'none' });
  }
}

module.exports = { handlePresenterCreate, handlePresenterRejoin };