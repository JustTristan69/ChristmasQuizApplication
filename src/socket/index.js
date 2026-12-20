const { handlePresenterCreate, handlePresenterRejoin } = require('./presenter');
const { handlePlayerJoin, handlePlayerRejoin } = require('./player');
const { 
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
} = require('./game');

function setupSocketHandlers(io) {
  io.on('connection', (socket) => {
    const on = (event, handler) => {
      socket.on(event, (data) => {
        data = data || {};
        try {
          const result = handler(socket, io, data);
          if (result && typeof result.then === 'function') {
            result.catch(err => {
              console.error(`Error handling ${event}:`, err);
              socket.emit('error', 'Er ging iets mis op de server. Probeer het opnieuw.');
            });
          }
        } catch (err) {
          console.error(`Error handling ${event}:`, err);
          socket.emit('error', 'Er ging iets mis op de server. Probeer het opnieuw.');
        }
      });
    };

    // Presenter events
    on('presenter:create', handlePresenterCreate);
    on('presenter:rejoin', handlePresenterRejoin);
    on('presenter:start', handlePresenterStart);
    on('presenter:next', handlePresenterNext);
    on('presenter:reveal', handlePresenterReveal);
    on('presenter:revealFeudAnswer', handlePresenterRevealFeudAnswer);
    on('presenter:resetFeudAnswer', handlePresenterResetFeudAnswer);
    on('presenter:revealAllFeudAnswers', handlePresenterRevealAllFeudAnswers);
    on('presenter:setFeudTeam', handlePresenterSetFeudTeam);
    on('presenter:showNextFeudQuestion', handlePresenterShowNextFeudQuestion);
    on('presenter:prevFeudQuestion', handlePresenterPrevFeudQuestion);
    on('presenter:kick', handlePresenterKick);
    on('presenter:judgeOpen', handlePresenterJudgeOpen);
    on('presenter:startFinale', handlePresenterStartFinale);

    // Player events
    on('player:join', handlePlayerJoin);
    on('player:rejoin', handlePlayerRejoin);
    on('player:answer', handlePlayerAnswer);

    // Disconnect
    socket.on('disconnect', () => handleDisconnect(socket, io));
  });
}

module.exports = { setupSocketHandlers };