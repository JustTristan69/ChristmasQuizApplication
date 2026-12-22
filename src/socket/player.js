const roomManager = require('../rooms/manager');
const { leaderboard } = require('./game');

const EMOJIS = ['🎄','🎅','🦌','🧝','🎁','❄️','⭐','🔔','🎀','🍊','🥨','🍪','🥂','🎉','❤️','☃️','🐻','🦊','🐰','🍕','🚗','🎈','🧤','🍓'];
function pickEmoji(players) {
  const used = new Set(Object.values(players || {}).map(p => p.emoji).filter(Boolean));
  return EMOJIS.find(e => !used.has(e)) || EMOJIS[Math.floor(Math.random() * EMOJIS.length)];
}

function handlePlayerJoin(socket, io, { code, name, playerId }) {
  code = (code || '').toUpperCase();
  const room = roomManager.getRoom(code);
  if (!room) return socket.emit('error', 'Room not found');
  if (room.state !== 'lobby') return socket.emit('error', 'Game already started');

  // Always use current socket.id as the key for answer lookup
  const socketId = socket.id;
  let existingPlayer = null;
  
  // Find existing player by persistent playerId
  if (playerId) {
    for (const p of Object.values(room.players)) {
      if (p.persistentId === playerId) {
        existingPlayer = p;
        break;
      }
    }
  }
  
  if (existingPlayer) {
    // Re-joining lobby: update to new socket ID
    delete room.players[existingPlayer.id];
    existingPlayer.id = socketId;
    existingPlayer.lastAnswerTime = null;
    existingPlayer.lastAnswer = null;
    if (!existingPlayer.emoji) existingPlayer.emoji = pickEmoji(room.players);
    room.players[socketId] = existingPlayer;
    console.log(`Player ${name} re-joined lobby with new socket ID: ${socketId} (persistentId: ${playerId})`);
  } else {
    // New player: create with socket.id as key, persistentId for reconnection
    room.players[socketId] = { id: socketId, persistentId: socketId, name, emoji: pickEmoji(room.players), score: 0, lastAnswerTime: null, lastAnswer: null };
    console.log(`New player ${name} joined with socket ID: ${socketId}`);
  }
  
  socket.join(code);
  // Return persistentId so client can store it for future reconnection
  const player = room.players[socketId];
  socket.emit('player:joined', { code, name, playerId: player.persistentId });
  io.to(room.presenter).emit('lobby:update', { players: Object.values(room.players) });
}

function handlePlayerRejoin(socket, io, { code, playerId, socketId }) {
  code = (code || '').toUpperCase();
  const room = roomManager.getRoom(code);
  if (!room) return socket.emit('player:rejoined', { state: 'none' });

  // Find player by persistentId
  let player = null;
  for (const p of Object.values(room.players)) {
    if (p.persistentId === playerId) {
      player = p;
      break;
    }
  }
  
  if (!player) {
    console.log(`Rejoin failed: player with persistentId ${playerId} not found in room ${code}`);
    return socket.emit('player:rejoined', { state: 'none' });
  }

  // Move player to new socket ID key
  delete room.players[player.id];
  player.id = socketId;
  room.players[socketId] = player;
  socket.join(code);
  console.log(`Player ${player.name} re-joined game with new socket ID: ${socketId} (persistentId: ${playerId}), score: ${player.score}`);

  if (room.state === 'lobby') {
    socket.emit('player:rejoined', { state: 'lobby', name: player.name });
    io.to(room.presenter).emit('lobby:update', { players: Object.values(room.players) });
  } else if (room.state === 'question' || room.state === 'reveal') {
    const round = room.questions[room.roundIndex];
    const q = round.questions[room.questionIndex];
    const answeredIndex = player.lastAnswer;
    socket.emit('player:rejoined', {
      state: room.state,
      name: player.name,
      type: q.type || 'mc',
      question: q.question,
      options: q.options,
      openAnswer: q.type === 'open' && room.state === 'reveal' ? (q.openAnswer || '') : undefined,
      photo: q.photo || undefined,
      photoLeft: q.photoLeft || undefined,
      photoRight: q.photoRight || undefined,
      sideLabels: q.sideLabels === true ? true : undefined,
      photoLabels: q.photoLabels || undefined,
      answerPhoto: room.state === 'reveal' ? (q.answerPhoto || undefined) : undefined,
      correctIndex: room.state === 'reveal' ? q.correctIndex : undefined,
      answeredIndex,
      answeredText: player.answerText || undefined,
      roundName: round.name,
      roundDescription: round.description,
      roundIndex: room.roundIndex,
      totalRounds: room.questions.length
    });
  } else if (room.state === 'roundIntro') {
    const round = room.questions[room.roundIndex];
    socket.emit('player:rejoined', {
      state: room.state,
      name: player.name,
      roundIndex: room.roundIndex,
      roundName: round.name,
      roundDescription: round.description,
      emoji: round.emoji,
      totalRounds: room.questions.length
    });
  } else if (room.state === 'feud') {
    const round = room.questions[room.roundIndex];
    const q = round.questions[room.questionIndex];
    socket.emit('player:rejoined', {
      state: room.state,
      name: player.name,
      roundIndex: room.roundIndex,
      questionIndex: room.questionIndex,
      roundName: round.name,
      roundDescription: round.description,
      totalRounds: room.questions.length,
      question: q.question,
      options: q.options,
      feud: room.feud,
      players: Object.values(room.players)
    });
  } else if (room.state === 'roundEnd' || room.state === 'finished') {
    const finishedRound = room.questions[room.roundIndex];
    socket.emit('player:rejoined', {
      state: room.state,
      name: player.name,
      roundIndex: room.roundIndex,
      roundName: finishedRound ? finishedRound.name : '',
      roundDescription: finishedRound ? finishedRound.description : '',
      leaderboard: leaderboard(room),
      totalRounds: room.questions.length,
      isFinal: room.state === 'finished'
    });
  } else {
    socket.emit('player:rejoined', { state: 'none' });
  }
}

module.exports = { handlePlayerJoin, handlePlayerRejoin };