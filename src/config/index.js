require('dotenv').config();

module.exports = {
  port: process.env.PORT || 3000,
  presenterPassword: process.env.PRESENTER_PASSWORD || 'kerst2026',
  roomCode: 'KERST',
  corsOrigin: '*'
};