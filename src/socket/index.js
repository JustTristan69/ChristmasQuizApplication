const { handlePresenterCreate, handlePresenterRejoin } = require('./presenter');
const { handlePlayerJoin, handlePlayerRejoin } = require('./player');
const { 
  handlePresenterStart, 
  handlePresenterNext, 
  handlePresenterReveal, 
  handlePresenterRevealFeudAnswer,
  handlePresenterResetFeudAnswer,
  handlePresenterKick, 
  handlePlayerAnswer, 
  handleDisconnect 
} = require('./game');

function setupSocketHandlers(io) {
  io.on('connection', (socket) => {
    // Presenter events
    socket.on('presenter:create', (data) => handlePresenterCreate(socket, io, data));
    socket.on('presenter:rejoin', (data) => handlePresenterRejoin(socket, io, data));
    socket.on('presenter:start', (data) => handlePresenterStart(socket, io, data));
    socket.on('presenter:next', (data) => handlePresenterNext(socket, io, data));
    socket.on('presenter:reveal', (data) => handlePresenterReveal(socket, io, data));
    socket.on('presenter:revealFeudAnswer', (data) => handlePresenterRevealFeudAnswer(socket, io, data));
    socket.on('presenter:resetFeudAnswer', (data) => handlePresenterResetFeudAnswer(socket, io, data));
    socket.on('presenter:revealAllFeudAnswers', (data) => handlePresenterRevealAllFeudAnswers(socket, io, data));
    socket.on('presenter:kick', (data) => handlePresenterKick(socket, io, data));

    // Player events
    socket.on('player:join', (data) => handlePlayerJoin(socket, io, data));
    socket.on('player:rejoin', (data) => handlePlayerRejoin(socket, io, data));
    socket.on('player:answer', (data) => handlePlayerAnswer(socket, io, data));

    // Disconnect
    socket.on('disconnect', () => handleDisconnect(socket, io));
  });
}

module.exports = { setupSocketHandlers };