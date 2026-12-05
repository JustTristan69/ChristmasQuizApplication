const roomManager = require('../rooms/manager');

function handlePlayerJoin(socket, io, { code, name, playerId }) {
  code = (code || '').toUpperCase();
  const room = roomManager.getRoom(code);
  if (!room) return socket.emit('error', 'Room not found');
  if (room.state !== 'lobby') return socket.emit('error', 'Game already started');

  const id = playerId || socket.id;
  let existingPlayer = null;
  if (playerId && room.players[playerId]) {
    existingPlayer = room.players[playerId];
    existingPlayer.id = id;
    existingPlayer.lastAnswerTime = null;
    existingPlayer.lastAnswer = null;
    console.log(`Player ${name} re-joined lobby with new socket ID: ${id} (was ${playerId})`);
  } else {
    room.players[id] = { id, name, score: 0, lastAnswerTime: null, lastAnswer: null };
    console.log(`New player ${name} joined with socket ID: ${id}`);
  }
  socket.join(code);
  socket.emit('player:joined', { code, name, playerId: id });
  io.to(room.presenter).emit('lobby:update', { players: Object.values(room.players) });
}

function handlePlayerRejoin(socket, io, { code, playerId, socketId }) {
  code = (code || '').toUpperCase();
  const room = roomManager.getRoom(code);
  if (!room) return socket.emit('player:rejoined', { state: 'none' });

  const player = room.players[playerId];
  if (!player) {
    console.log(`Rejoin failed: player ${playerId} not found in room ${code}`);
    return socket.emit('player:rejoined', { state: 'none' });
  }

  // Move player to new socket ID key
  delete room.players[playerId];
  player.id = socketId;
  room.players[socketId] = player;
  socket.join(code);
  console.log(`Player ${player.name} re-joined game with new socket ID: ${socketId} (was ${playerId}), score: ${player.score}`);

  if (room.state === 'lobby') {
    socket.emit('player:rejoined', { state: 'lobby', name: player.name });
  } else if (room.state === 'question' || room.state === 'reveal') {
    const round = room.questions[room.roundIndex];
    const q = round.questions[room.questionIndex];
    const answeredIndex = player.lastAnswer;
    socket.emit('player:rejoined', {
      state: room.state,
      name: player.name,
      options: q.options,
      correctIndex: room.state === 'reveal' ? q.correctIndex : undefined,
      answeredIndex,
      roundName: round.name,
      roundDescription: round.description,
      roundIndex: room.roundIndex,
      totalRounds: room.questions.length
    });
  } else {
    socket.emit('player:rejoined', { state: 'none' });
  }
}

module.exports = { handlePlayerJoin, handlePlayerRejoin };