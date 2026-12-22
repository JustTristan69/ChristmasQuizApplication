const roomManager = require('../rooms/manager');

const byScoreThenLastAnswer = (a,b) => {
  const scoreDiff = (b.score || 0) - (a.score || 0);
  if (scoreDiff !== 0) return scoreDiff;
  // Ties are broken by most recent answer first, then by name so the order is stable.
  const ta = a.lastAnswerTime || 0;
  const tb = b.lastAnswerTime || 0;
  if (ta !== tb) return tb - ta;
  return String(a.name || '').localeCompare(String(b.name || ''));
};

function leaderboard(room) {
  const lb = Object.values(room.players)
    .sort(byScoreThenLastAnswer)
    .map(p => ({ name: p.name, emoji: p.emoji || '🎄', score: p.score || 0, lastAnswer: p.lastAnswer, lastAnswerTime: p.lastAnswerTime, persistentId: p.persistentId || p.id }));
  console.log('Leaderboard:', lb);
  return lb;
}

// Round 4 (Familie Feud): the most popular answer is worth 60, then 50, 40, 30, 20, 10…
function feudAnswerPoints(answerIndex) {
  return Math.max(10, 60 - answerIndex * 10);
}

// Points already awarded to a team for the current question (recomputed when the team changes).
function feudPointsForTeam(room, teamId) {
  if (!teamId || !room.feud) return 0;
  let total = 0;
  room.feud.answers.forEach((ans, i) => {
    if (ans.revealed && ans.teamId === teamId) total += feudAnswerPoints(i);
  });
  return total;
}

// Recalculate the feud points of every player from the board so changing a team can never double count.
// Keys are persistentId (not socket id) so reconnecting a player mid-question keeps their score right.
function feudPlayerKey(p) { return p.persistentId || p.id; }
function syncFeudScores(room) {
  if (!room.feud) return;
  if (!room.feud.baseScores) {
    room.feud.baseScores = {};
    Object.values(room.players).forEach(p => { room.feud.baseScores[feudPlayerKey(p)] = p.score || 0; });
  }
  Object.values(room.players).forEach(p => {
    const key = feudPlayerKey(p);
    const base = room.feud.baseScores[key] !== undefined ? room.feud.baseScores[key] : (p.score || 0);
    p.score = base + feudPointsForTeam(room, p.id);
  });
}

function broadcastQuestion(room, io) {
  const round = room.questions[room.roundIndex];
  const q = round.questions[room.questionIndex];

  // Round 4 is Family Feud style - enter feud state
  if (room.roundIndex === 3) {
    room.state = 'feud';
    const baseScores = {};
    Object.values(room.players).forEach(p => { baseScores[feudPlayerKey(p)] = p.score || 0; });
    // Reset per-question timing so the standings order by who answered/assigned most recently.
    Object.values(room.players).forEach(p => { p.lastAnswer = null; p.lastAnswerTime = null; });
    room.feud = {
      questionIndex: room.questionIndex,
      baseScores,
      answers: q.options.map((text, i) => ({ text, revealed: false, teamId: null, teamName: null, points: feudAnswerPoints(i) }))
    };
    const payload = {
      index: room.questionIndex,
      total: round.questions.length,
      question: q.question,
      options: q.options,
      roundName: round.name,
      roundDescription: round.description,
      answers: room.feud.answers,
      players: Object.values(room.players)
    };
    // Presenter receives the question first (with a backwards option); players only see it
    // once the presenter presses "Volgende vraag", so the next question is never skipped by accident.
    io.to(room.code).except(room.presenter).emit('feud:question', payload);
    io.to(room.presenter).emit('feud:question', { ...payload, canGoBack: room.questionIndex > 0 });
    return;
  }

  room.questionStart = Date.now();
  console.log(`Broadcasting question ${room.questionIndex} of round ${room.roundIndex}, questionStart set to: ${room.questionStart}`);
  Object.values(room.players).forEach(p => { p.lastAnswer = null; p.lastAnswerTime = null; p.answerText = null; p.answerCorrect = null; });

  const open = q.type === 'open';
  const payload = {
    index: room.questionIndex,
    total: round.questions.length,
    question: q.question,
    type: q.type || 'mc',
    options: q.options,
    timeLimit: q.timeLimit,
    isAudioQuestion: Boolean(q.isAudioQuestion),
    photo: q.photo || undefined,
    photoLeft: q.photoLeft || undefined,
    photoRight: q.photoRight || undefined,
    sideLabels: q.sideLabels === true ? true : undefined,
    photoLabels: q.photoLabels || undefined,
    audio: q.audio || undefined,
    roundIndex: room.roundIndex,
    roundName: round.name,
    roundDescription: round.description
  };
  io.to(room.code).emit('question:new', payload);
  io.to(room.presenter).emit('question:new', { ...payload, correctIndex: q.correctIndex, openAnswer: open ? (q.openAnswer || '') : undefined, answerPhoto: q.answerPhoto || undefined, players: Object.values(room.players) });
}

function broadcastRoundStart(room, io) {
  room.state = 'roundIntro';
  const round = room.questions[room.roundIndex];
  io.to(room.code).emit('round:start', { 
    roundIndex: room.roundIndex, 
    roundName: round.name, 
    roundDescription: round.description,
    emoji: round.emoji,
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

function questionRevealPayload(q) {
  const open = q.type === 'open';
  return {
    type: q.type || 'mc',
    correctIndex: q.correctIndex,
    options: q.options,
    openAnswer: open ? (q.openAnswer || '') : undefined,
    photo: q.photo || undefined,
    photoLeft: q.photoLeft || undefined,
    photoRight: q.photoRight || undefined,
    sideLabels: q.sideLabels === true ? true : undefined,
    photoLabels: q.photoLabels || undefined,
    answerPhoto: q.answerPhoto || undefined
  };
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
      ...questionRevealPayload(q),
      leaderboard: leaderboard(room),
      answeredIndex: player.lastAnswer,
      answeredText: player.answerText || undefined,
      answerCorrect: player.answerCorrect
    });
  });
  io.to(room.presenter).emit('question:reveal', {
    ...questionRevealPayload(q),
    leaderboard: leaderboard(room),
    players: Object.values(room.players)
  });
}

function forceRevealQuestion(room, io) {
  if (!room || room.state !== 'question') return;
  room.state = 'reveal';
  const round = room.questions[room.roundIndex];
  const q = round.questions[room.questionIndex];
  Object.entries(room.players).forEach(([socketId, player]) => {
    io.to(socketId).emit('question:reveal', {
      ...questionRevealPayload(q),
      leaderboard: leaderboard(room),
      answeredIndex: player.lastAnswer,
      answeredText: player.answerText || undefined,
      answerCorrect: player.answerCorrect
    });
  });
  io.to(room.presenter).emit('question:reveal', {
    ...questionRevealPayload(q),
    leaderboard: leaderboard(room),
    players: Object.values(room.players)
  });
}

function handlePresenterStart(socket, io, { code }) {
  const room = roomManager.getRoom(code);
  if (!room || room.presenter !== socket.id) return;
  
  // Reset scores for fresh game
  Object.values(room.players).forEach(p => { p.score = 0; });
  
  room.roundIndex = 0;
  room.questionIndex = 0;
  broadcastRoundStart(room, io);
}

function handlePresenterNext(socket, io, { code }) {
  const room = roomManager.getRoom(code);
  if (!room || room.presenter !== socket.id) return;
  
  // Presenter dismisses the round intro screen and starts the first question
  if (room.state === 'roundIntro') {
    room.state = 'question';
    broadcastQuestion(room, io);
    return;
  }
  
  // Presenter continues from the round leaderboard to the next round
  if (room.state === 'roundEnd') {
    room.roundIndex++;
    room.questionIndex = 0;
    Object.values(room.players).forEach(p => { p.lastAnswer = null; p.lastAnswerTime = null; p.answerText = null; p.answerCorrect = null; });
    broadcastRoundStart(room, io);
    return;
  }

  // In feud round: the presenter confirms (showNextFeudQuestion) before the next question is shown
  if (room.state === 'feud') return;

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
  Object.values(room.players).forEach(p => { p.lastAnswer = null; p.lastAnswerTime = null; p.answerText = null; p.answerCorrect = null; });
  broadcastQuestion(room, io);
}

function handlePresenterReveal(socket, io, { code }) {
  const room = roomManager.getRoom(code);
  if (!room || room.presenter !== socket.id) return;
  forceRevealQuestion(room, io);
}

function handlePresenterShowNextFeudQuestion(socket, io, { code }) {
  const room = roomManager.getRoom(code);
  if (!room || room.presenter !== socket.id) return;
  if (room.state !== 'feud' || !room.feud) return;
  // Only move on once every answer is on the board; the presenter confirms the next question explicitly.
  if (!room.feud.answers.every(a => a.revealed)) return;

  const currentRound = room.questions[room.roundIndex];
  if (room.questionIndex + 1 >= currentRound.questions.length) {
    const finishedRoundIndex = room.roundIndex;
    const isFinal = finishedRoundIndex >= room.questions.length - 1;
    if (isFinal) {
      room.state = 'finished';
      emitRoundLeaderboard(room, io, finishedRoundIndex, true);
      io.to(code).emit('game:finished', { leaderboard: leaderboard(room) });
      return;
    }
    room.state = 'roundEnd';
    emitRoundLeaderboard(room, io, finishedRoundIndex, false);
    return;
  }
  room.questionIndex++;
  broadcastQuestion(room, io);
}

function handlePresenterPrevFeudQuestion(socket, io, { code }) {
  const room = roomManager.getRoom(code);
  if (!room || room.presenter !== socket.id) return;
  if (room.state !== 'feud') return;
  if (room.questionIndex <= 0) return;

  room.questionIndex--;
  broadcastQuestion(room, io);
}

function handlePresenterRevealFeudAnswer(socket, io, { code, answerIndex, teamId }) {
  const room = roomManager.getRoom(code);
  if (!room || room.presenter !== socket.id) return;
  if (room.state !== 'feud' || !room.feud) return;
  if (answerIndex < 0 || answerIndex >= room.feud.answers.length) return;
  if (room.feud.answers[answerIndex].revealed) return;

  // Geen team / "niemand" geselecteerd -> antwoord onthuld zonder toekennende speler
  let teamName;
  if (!teamId || teamId === 'none') {
    teamId = null;
    teamName = null;
  } else {
    const team = room.players[teamId];
    teamName = team ? team.name : 'Onbekend team';
  }

  room.feud.answers[answerIndex].revealed = true;
  room.feud.answers[answerIndex].teamId = teamId;
  room.feud.answers[answerIndex].teamName = teamName;
  if (teamId && room.players[teamId]) {
    room.players[teamId].lastAnswer = answerIndex;
    room.players[teamId].lastAnswerTime = Date.now();
  }
  syncFeudScores(room);

  io.to(room.code).emit('feud:answer:revealed', {
    answerIndex,
    text: room.feud.answers[answerIndex].text,
    teamId,
    teamName,
    points: feudAnswerPoints(answerIndex),
    answers: room.feud.answers,
    players: Object.values(room.players),
    revealed: true
  });
  if (teamId) io.to(room.code).emit('feud:score:update', { players: Object.values(room.players) });
  // The presenter only gets a signal that all answers are on the board; the next question is still
  // shown on purpose when the presenter presses "Volgende vraag".
  if (room.feud.answers.every(ans => ans.revealed)) {
    io.to(room.presenter).emit('feud:allRevealed', { answers: room.feud.answers });
  }
}

function handlePresenterResetFeudAnswer(socket, io, { code, answerIndex }) {
  const room = roomManager.getRoom(code);
  if (!room || room.presenter !== socket.id) return;
  if (room.state !== 'feud' || !room.feud) return;
  if (answerIndex < 0 || answerIndex >= room.feud.answers.length) return;

  const ans = room.feud.answers[answerIndex];
  ans.revealed = false;
  ans.teamId = null;
  ans.teamName = null;
  syncFeudScores(room);

  io.to(room.code).emit('feud:answer:revealed', {
    answerIndex,
    text: null,
    teamId: null,
    teamName: null,
    answers: room.feud.answers,
    players: Object.values(room.players),
    revealed: false,
    reset: true
  });
  io.to(room.code).emit('feud:score:update', { players: Object.values(room.players) });
}

function handlePresenterRevealAllFeudAnswers(socket, io, { code }) {
  const room = roomManager.getRoom(code);
  if (!room || room.presenter !== socket.id) return;
  if (room.state !== 'feud' || !room.feud) return;

  room.feud.answers.forEach(ans => {
    if (!ans.revealed) {
      ans.revealed = true;
      ans.teamId = null;
      ans.teamName = null;
    }
  });
  syncFeudScores(room);

  // The presenter only learns that the board is complete; the next question is still shown
  // on purpose when the presenter presses "Volgende vraag".
  io.to(room.presenter).emit('feud:allRevealed', {
    answers: room.feud.answers,
    players: Object.values(room.players)
  });
  io.to(room.code).except(room.presenter).emit('feud:answer:revealed', {
    answerIndex: null,
    text: null,
    teamId: null,
    teamName: null,
    answers: room.feud.answers,
    players: Object.values(room.players),
    revealed: true,
    revealAll: true
  });
  io.to(room.code).emit('feud:score:update', { players: Object.values(room.players) });
}

function handlePresenterSetFeudTeam(socket, io, { code, answerIndex, teamId }) {
  const room = roomManager.getRoom(code);
  if (!room || room.presenter !== socket.id) return;
  if (room.state !== 'feud' || !room.feud) return;
  if (answerIndex < 0 || answerIndex >= room.feud.answers.length) return;
  const ans = room.feud.answers[answerIndex];
  if (!ans.revealed) return;

  let teamName;
  if (!teamId || teamId === 'none') {
    teamId = null;
    teamName = null;
  } else {
    const team = room.players[teamId];
    teamName = team ? team.name : 'Onbekend team';
  }

  ans.teamId = teamId;
  ans.teamName = teamName;
  if (teamId && room.players[teamId]) {
    room.players[teamId].lastAnswer = answerIndex;
    room.players[teamId].lastAnswerTime = Date.now();
  }
  syncFeudScores(room);

  io.to(room.code).emit('feud:answer:revealed', {
    answerIndex,
    text: ans.text,
    teamId,
    teamName,
    points: feudAnswerPoints(answerIndex),
    answers: room.feud.answers,
    players: Object.values(room.players),
    revealed: true
  });
  io.to(room.code).emit('feud:score:update', { players: Object.values(room.players) });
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

function handlePlayerAnswer(socket, io, { code, answerIndex, answerText }) {
  const room = roomManager.getRoom(code);
  if (!room || room.state !== 'question') return;
  
  const p = room.players[socket.id];
  if (!p || p.lastAnswer !== null) return;

  const round = room.questions[room.roundIndex];
  const q = round.questions[room.questionIndex];

  if (q.type === 'open') {
    // Open question: the player types an answer, the presenter decides whether it's correct.
    const text = String(answerText === undefined || answerText === null ? '' : answerText).trim().slice(0, 200);
    if (!text) return;
    p.lastAnswer = -2; // marks "answered" so the reveal flow can proceed
    p.answerText = text;
    p.answerCorrect = null; // pending presenter judgement
    p.lastAnswerTime = Date.now();
    io.to(room.presenter).emit('answer:update', { players: Object.values(room.players) });
    return;
  }
  
  p.lastAnswer = answerIndex;
  p.lastAnswerTime = Date.now();
  
  if (answerIndex === q.correctIndex) {
    // Points by finishing order among correct answers: 50, 40, 30, 20, 10, then 10.
    // The step down is always 10, no matter how many players/teams there are.
    const correctBefore = Object.values(room.players).filter(other => other !== p && other.lastAnswer === q.correctIndex).length;
    const rank = correctBefore + 1;
    const points = Math.max(10, 50 - (rank - 1) * 10);
    p.score += points;
    console.log(`Player ${p.name} answered correctly! rank: ${rank}, points: ${points}, new score: ${p.score}`);
  } else {
    console.log(`Player ${p.name} answered incorrectly. Score unchanged: ${p.score}`);
  }
  
  io.to(room.presenter).emit('answer:update', { players: Object.values(room.players) });
  // Don't auto-reveal - wait for presenter to click "Toon antwoord"
}

// Presenter presses "Onthul de eindstand": every player gets the signal to start the same reveal animation.
function handlePresenterStartFinale(socket, io, { code }) {
  const room = roomManager.getRoom(code);
  if (!room || room.presenter !== socket.id) return;
  if (room.state !== 'finished') return;
  room.finaleStarted = true;
  io.to(room.code).emit('finale:start', { leaderboard: leaderboard(room) });
}

// Presenter judges an open question answer: award points if correct, reject otherwise.
function handlePresenterJudgeOpen(socket, io, { code, playerId, correct }) {
  const room = roomManager.getRoom(code);
  if (!room || room.presenter !== socket.id) return;
  const round = room.questions[room.roundIndex];
  const q = round.questions[room.questionIndex];
  if (!q || q.type !== 'open') return;
  const p = room.players[playerId];
  if (!p || p.lastAnswer !== -2) return;
  if (p.answerCorrect === true || p.answerCorrect === false) return; // already judged

  if (correct) {
    // Same points rule as multiple choice: 50, 40, 30, 20, 10, based on how many were correct before.
    const correctBefore = Object.values(room.players).filter(other => other !== p && other.answerCorrect === true).length;
    const rank = correctBefore + 1;
    const points = Math.max(10, 50 - (rank - 1) * 10);
    p.score += points;
    p.answerCorrect = true;
    console.log(`Player ${p.name} open answer approved! rank: ${rank}, points: ${points}, new score: ${p.score}`);
  } else {
    p.answerCorrect = false;
    console.log(`Player ${p.name} open answer rejected. Score unchanged: ${p.score}`);
  }
  // Only the presenter gets the updated verdicts now. The players see whether they were right
  // only when the presenter presses "Toon antwoord" (question:reveal), not at judging time.
  io.to(room.presenter).emit('answer:update', { players: Object.values(room.players) });
  io.to(room.presenter).emit('open:judged', { playerId, correct: !!correct, players: Object.values(room.players) });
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
  handlePresenterRevealFeudAnswer,
  handlePresenterResetFeudAnswer,
  handlePresenterRevealAllFeudAnswers,
  handlePresenterSetFeudTeam,
  handlePresenterShowNextFeudQuestion,
  handlePresenterPrevFeudQuestion,
  handlePresenterKick,
  handlePresenterJudgeOpen,
  handlePresenterStartFinale,
  handlePlayerAnswer,
  handleDisconnect
};