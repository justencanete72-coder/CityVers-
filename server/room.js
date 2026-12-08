const { Room } = require('colyseus');
const { Schema, MapSchema, type, ArraySchema } = require('@colyseus/schema');

class PlayerState extends Schema {
  constructor() { super(); this.x = 0; this.y = 0; this.z = 0; this.ry = 0; this.anim = 'idle'; this.username = ''; }
}
type('number')(PlayerState.prototype, 'x');
type('number')(PlayerState.prototype, 'y');
type('number')(PlayerState.prototype, 'z');
type('number')(PlayerState.prototype, 'ry');
type('string')(PlayerState.prototype, 'anim');
type('string')(PlayerState.prototype, 'username');

class ChatMessage extends Schema {
  constructor() { super(); this.username = ''; this.text = ''; this.ts = 0; }
}
type('string')(ChatMessage.prototype, 'username');
type('string')(ChatMessage.prototype, 'text');
type('number')(ChatMessage.prototype, 'ts');

class RoomState extends Schema {
  constructor() {
    super();
    this.hostId = '';
    this.roomName = '';
    this.isPrivate = false;
    this.players = new MapSchema();
    this.messages = new ArraySchema();
  }
}
type('string')(RoomState.prototype, 'hostId');
type('string')(RoomState.prototype, 'roomName');
type('boolean')(RoomState.prototype, 'isPrivate');
type({ map: PlayerState })(RoomState.prototype, 'players');
type({ array: ChatMessage })(RoomState.prototype, 'messages');

const MAX_PLAYERS = 20;

class CityRoom extends Room {
  onCreate(options) {
    this.maxClients = MAX_PLAYERS;
    this.setState(new RoomState());
    this.state.roomName = (options && options.roomName) || 'City Room';
    this.state.isPrivate = !!(options && options.isPrivate);
    this.state.hostId = '';

    this.setMetadata({
      roomName: this.state.roomName,
      isPrivate: this.state.isPrivate,
      createdAt: Date.now()
    });

    this.onMessage('move', (client, data) => {
      const p = this.state.players.get(client.sessionId);
      if (p && Number.isFinite(data.x) && Number.isFinite(data.y) && Number.isFinite(data.z)) {
        p.x = data.x; p.y = data.y; p.z = data.z; p.ry = data.ry; p.anim = data.anim;
      }
    });

    this.onMessage('chat', (client, data) => {
      const p = this.state.players.get(client.sessionId);
      if (p && data.text) {
        this.state.messages.push(new ChatMessage().assign({
          username: p.username,
          text: String(data.text).substring(0, 100),
          ts: Date.now()
        }));
      }
    });
  }

  onAuth(client, options) {
    const username = options && options.username;
    if (typeof username !== 'string' || username.trim().length < 2) throw new Error('Invalid username');
    return { username: username.trim() };
  }

  onJoin(client, options, auth) {
    if (!this.state.hostId) this.state.hostId = client.sessionId;

    const player = new PlayerState();
    player.x = 0; player.y = 0; player.z = 30; player.username = auth.username;
    this.state.players.set(client.sessionId, player);
  }

  onLeave(client) {
    this.state.players.delete(client.sessionId);
    if (this.state.hostId === client.sessionId && this.state.players.size > 0) {
      this.state.hostId = Array.from(this.state.players.keys())[0];
    }
  }
}

module.exports = { CityRoom };
