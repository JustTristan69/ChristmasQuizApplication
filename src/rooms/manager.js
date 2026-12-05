const { getDefaultRounds } = require('../questions');

class RoomManager {
  constructor() {
    this.rooms = {};
  }

  createRoom(code, config) {
    this.rooms[code] = {
      code,
      presenter: null,
      players: {},
      state: 'lobby',
      roundIndex: -1,
      questionIndex: -1,
      questions: getDefaultRounds()
    };
    return this.rooms[code];
  }

  getRoom(code) {
    return this.rooms[code];
  }

  getOrCreateRoom(code, config) {
    if (!this.rooms[code]) {
      return this.createRoom(code, config);
    }
    return this.rooms[code];
  }

  deleteRoom(code) {
    delete this.rooms[code];
  }

  getAllRooms() {
    return this.rooms;
  }
}

module.exports = new RoomManager();