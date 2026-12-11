const roomManager = require('../rooms/manager');

function leaderboard(room) {
  const lb = Object.values(room.players)
    .sort((a,b) => (b.score || 0) - (a.score || 0))
    .map(p => ({ name: p.name, score: p.score || 0, lastAnswer: p.lastAnswer, lastAnswerTime: p.lastAnswerTime, persistentId: p.persistentId || p.id }));
  console.log('Leaderboard:', lb);
  return lb;
}

function broadcastQuestion(room, io) {
  const round = room.questions[room.roundIndex];
  const q = round.questions[room.questionIndex];
  room.questionStart = Date.now();
  console.log(`Broadcasting question ${room.questionIndex} of round ${room.roundIndex}, questionStart set to: ${room.questionStart}`);
  Object.values(room.players).forEach(p => { p.lastAnswer = null; p.lastAnswerTime = null; });
  
  const payload = { 
    index: room.questionIndex, 
    total: round.questions.length, 
    question: q.question, 
    options: q.options, 
    timeLimit: q.timeLimit, 
    isAudioQuestion: Boolean(q.isAudioQuestion), 
    roundName: round.name, 
    roundDescription: round.description 
  };
  io.to(room.code).emit('question:new', payload);
  io.to(room.presenter).emit('question:new', { ...payload, correctIndex: q.correctIndex, players: Object.values(room.players) });
}

function broadcastRoundStart(room, io) {
  const round = room.questions[room.roundIndex];
  io.to(room.code).emit('round:start', { 
    roundIndex: room.roundIndex, 
    roundName: round.name, 
    roundDescription: round.description, 
    totalRounds: room.questions.length 
  });
}

function emitRoundLeaderboard(room, io, finishedRoundIndex, isFinal) {
  const finishedRound = room.questions[finishedRoundIndex];
  const payload = {
    roundIndex: finishedRoundIndex,
    roundName: finishedRound.name,
    roundDescription: finishedRound.description,
    leaderboard: leaderboard(room),
    totalRounds: room.questions.length,
    isFinal
  };
  io.to(room.code).emit('round:leaderboard', payload);
  return payload;
}

function revealQuestion(room, io) {
  if (!room || room.state !== 'question') return;
  const players = Object.values(room.players);
  if (players.length === 0 || !players.every(player => player.lastAnswer !== null)) return;
  room.state = 'reveal';
  const round = room.questions[room.roundIndex];
  const q = round.questions[room.questionIndex];
  Object.entries(room.players).forEach(([socketId, player]) => {
    io.to(socketId).emit('question:reveal', { 
      correctIndex: q.correctIndex, 
      leaderboard: leaderboard(room),
      answeredIndex: player.lastAnswer,
      options: q.options
    });
  });
  io.to(room.presenter).emit('question:reveal', { 
    correctIndex: q.correctIndex, 
    leaderboard: leaderboard(room) 
  });
}

function forceRevealQuestion(room, io) {
  if (!room || room.state !== 'question') return;
  room.state = 'reveal';
  const round = room.questions[room.roundIndex];
  const q = round.questions[room.questionIndex];
  Object.entries(room.players).forEach(([socketId, player]) => {
    io.to(socketId).emit('question:reveal', { 
      correctIndex: q.correctIndex, 
      leaderboard: leaderboard(room),
      answeredIndex: player.lastAnswer,
      options: q.options
    });
  });
  io.to(room.presenter).emit('question:reveal', { 
    correctIndex: q.correctIndex, 
    leaderboard: leaderboard(room) 
  });
}

function handlePresenterStart(socket, io, { code }) {
  const room = roomManager.getRoom(code);
  if (!room || room.presenter !== socket.id) return;
  
  // Reset scores for fresh game
  Object.values(room.players).forEach(p => { p.score = 0; });
  
  room.state = 'question';
  room.roundIndex = 0;
  room.questionIndex = 0;
  broadcastRoundStart(room, io);
  setTimeout(() => broadcastQuestion(room, io), 3500);
}

function handlePresenterNext(socket, io, { code }) {
  const room = roomManager.getRoom(code);
  if (!room || room.presenter !== socket.id) return;
  
  // Presenter continues from the round leaderboard to the next round
  if (room.state === 'roundEnd') {
    room.roundIndex++;
    room.questionIndex = 0;
    room.state = 'question';
    Object.values(room.players).forEach(p => { p.lastAnswer = null; p.lastAnswerTime = null; });
    broadcastRoundStart(room, io);
    setTimeout(() => broadcastQuestion(room, io), 3500);
    return;
  }
  
  if (room.state !== 'reveal') return;
  
  room.questionIndex++;
  const currentRound = room.questions[room.roundIndex];
  
  if (room.questionIndex >= currentRound.questions.length) {
    const finishedRoundIndex = room.roundIndex;
    const isFinal = finishedRoundIndex >= room.questions.length - 1;
    if (isFinal) {
      room.state = 'finished';
      emitRoundLeaderboard(room, io, finishedRoundIndex, true);
      io.to(code).emit('game:finished', { leaderboard: leaderboard(room) });
      return;
    }
    // Show the standings first; presenter starts the next round from there
    room.state = 'roundEnd';
    emitRoundLeaderboard(room, io, finishedRoundIndex, false);
    return;
  }
  
  room.state = 'question';
  Object.values(room.players).forEach(p => { p.lastAnswer = null; p.lastAnswerTime = null; });
  broadcastQuestion(room, io);
}

function handlePresenterReveal(socket, io, { code }) {
  const room = roomManager.getRoom(code);
  if (!room || room.presenter !== socket.id) return;
  forceRevealQuestion(room, io);
}

function handlePresenterKick(socket, io, { code, playerId }) {
  const room = roomManager.getRoom(code);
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
}

function handlePlayerAnswer(socket, io, { code, answerIndex }) {
  const room = roomManager.getRoom(code);
  if (!room || room.state !== 'question') return;
  
  const p = room.players[socket.id];
  if (!p || p.lastAnswer !== null) return;
  
  p.lastAnswer = answerIndex;
  p.lastAnswerTime = Date.now();
  
  const round = room.questions[room.roundIndex];
  const q = round.questions[room.questionIndex];
  
  console.log(`questionStart: ${room.questionStart}, now: ${Date.now()}, state: ${room.state}, qIndex: ${room.questionIndex}, roundIndex: ${room.roundIndex}`);
  
  if (answerIndex === q.correctIndex) {
    const elapsed = (Date.now() - (room.questionStart || Date.now())) / 1000;
    const points = Math.max(100, Math.round(1000 - elapsed * 50));
    console.log(`Player ${p.name} answered correctly! elapsed: ${elapsed}s, points: ${points}, old score: ${p.score}, questionStart: ${room.questionStart}`);
    p.score += points;
    console.log(`New score for ${p.name}: ${p.score}`);
  } else {
    console.log(`Player ${p.name} answered incorrectly. Score unchanged: ${p.score}`);
  }
  
  io.to(room.presenter).emit('answer:update', { players: Object.values(room.players) });
  // Don't auto-reveal - wait for presenter to click "Toon antwoord"
}

function handleDisconnect(socket, io) {
  for (const code in roomManager.getAllRooms()) {
    const room = roomManager.getRoom(code);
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
    // Don't auto-reveal on disconnect either - wait for presenter
    }
  }
}

module.exports = {
  leaderboard,
  handlePresenterStart,
  handlePresenterNext,
  handlePresenterReveal,
  handlePresenterKick,
  handlePlayerAnswer,
  handleDisconnect
};