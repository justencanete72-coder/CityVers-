// CITYVERSE Multiplayer Room — Phase 2
// Schema-based synchronization + validation + chat + room management
const { Room } = require('colyseus');
const { Schema, MapSchema, type } = require('@colyseus/schema');

// ============================================================
// STATE SCHEMAS
// ============================================================
class PlayerState extends Schema {}
type({
  x: 'number',
  y: 'number',
  z: 'number',
  ry: 'number',       // rotation Y
  anim: 'string',     // 'idle' | 'walk' | 'run' | 'jump'
  username: 'string'
})(PlayerState);

class ChatMessage extends Schema {}
type({
  username: 'string',
  text: 'string',
  ts: 'number'
})(ChatMessage);

class RoomState extends Schema {}
type({
  hostId: 'string',
  roomName: 'string',
  isPrivate: 'boolean',
  players: { map: PlayerState },
  messages: { array: ChatMessage }
})(RoomState);

// ============================================================
// ROOM
// ============================================================
const MAX_PLAYERS = 20;
const MAX_MESSAGES = 50;
const MAX_MESSAGE_LEN = 200;
const CHAT_RATE_LIMIT_MS = 800; // max 1 msg per 0.8s per player

// Coordinate bounds (katugma ng Phase 1 city: ±266 na sakop ng ground
// na 1400x1400, ngunit nililimitahan natin sa 500 upang maiwasan ang
// out-of-bounds griefing)
const WORLD_LIMIT = 500;
const MAX_SPEED = 25; // units per second (higher than any legit run)

class CityRoom extends Room {
  onCreate(options) {
    this.maxClients = MAX_PLAYERS;
    this.setState(new RoomState());
    this.state.roomName = (options && options.roomName) || 'City Room';
    this.state.isPrivate = !!(options && options.isPrivate);
    this.state.hostId = '';
    this.state.messages = [];
    this._lastChatTime = new Map(); // sessionId -> timestamp
    this._lastPos = new Map();      // sessionId -> {x,z,t}

    this.setMetadata({
      roomName: this.state.roomName,
      isPrivate: this.state.isPrivate,
      createdAt: Date.now()
    });

    // Client sends full state every 100ms (10 Hz)
    this.onMessage('move', (client, data) => {
      this._handleMove(client, data);
    });

    // Client sends chat messages
    this.onMessage('chat', (client, data) => {
      this._handleChat(client, data);
    });

    console.log(`[CityRoom] created: ${this.roomId} (${this.state.isPrivate ? 'private' : 'public'})`);
  }

  onAuth(client, options) {
    // Phase 2: basic validation. Phase 3 will swap this for JWT.
    const username = options && options.username;
    if (typeof username !== 'string') {
      throw new Error('Username required');
    }
    const trimmed = username.trim();
    if (trimmed.length < 2 || trimmed.length > 20) {
      throw new Error('Username must be 2-20 chars');
    }
    // Sanitize: alphanumeric + underscore only
    if (!/^[a-zA-Z0-9_]+$/.test(trimmed)) {
      throw new Error('Username may only contain letters, numbers, underscore');
    }
    return { username: trimmed };
  }

  onJoin(client, options, auth) {
    // First joiner becomes host
    if (!this.state.hostId) {
      this.state.hostId = client.sessionId;
    }

    const player = new PlayerState();
    player.x = 0;
    player.y = 0;
    player.z = 30;
    player.ry = 0;
    player.anim = 'idle';
    player.username = auth.username;

    this.state.players.set(client.sessionId, player);
    this._lastPos.set(client.sessionId, { x: 0, z: 30, t: Date.now() });

    this._systemMessage(`${auth.username} joined`);
    console.log(`[CityRoom] ${auth.username} (${client.sessionId}) joined. Players: ${this.state.players.size}`);
  }

  onLeave(client, consented) {
    const player = this.state.players.get(client.sessionId);
    const name = player ? player.username : 'Unknown';
    this.state.players.delete(client.sessionId);
    this._lastChatTime.delete(client.sessionId);
    this._lastPos.delete(client.sessionId);

    // Reassign host kung umalis ang host
    if (this.state.hostId === client.sessionId && this.state.players.size > 0) {
      const nextId = Array.from(this.state.players.keys())[0];
      this.state.hostId = nextId;
    }

    if (player) this._systemMessage(`${name} left`);
    console.log(`[CityRoom] ${name} left (consented=${consented}). Players: ${this.state.players.size}`);
  }

  onDispose() {
    console.log(`[CityRoom] disposing ${this.roomId}`);
  }

  // ------------------------------------------------------------
  // MOVEMENT VALIDATION
  // ------------------------------------------------------------
  _handleMove(client, data) {
    const player = this.state.players.get(client.sessionId);
    if (!player) return;

    if (!data || typeof data !== 'object') return;

    const now = Date.now();
    const last = this._lastPos.get(client.sessionId) || { x: player.x, z: player.z, t: now };
    const dt = Math.max(0.05, (now - last.t) / 1000); // seconds, min 50ms

    let x = Number(data.x);
    let y = Number(data.y);
    let z = Number(data.z);
    let ry = Number(data.ry);
    const anim = String(data.anim || 'idle');

    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z) || !Number.isFinite(ry)) {
      return; // reject invalid payload
    }

    // Clamp to world bounds
    x = Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT, x));
    y = Math.max(0, Math.min(100, y));
    z = Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT, z));

    // Speed sanity check (anti-teleport)
    const dx = x - last.x;
    const dz = z - last.z;
    const dist = Math.hypot(dx, dz);
    const maxDist = MAX_SPEED * dt + 2; // slack para sa latency bursts
    if (dist > maxDist) {
      // Reject and snap back (server corrects)
      player.x = last.x;
      player.z = last.z;
      return;
    }

    player.x = x;
    player.y = y;
    player.z = z;
    player.ry = ry;
    player.anim = ['idle', 'walk', 'run', 'jump'].includes(anim) ? anim : 'idle';

    this._lastPos.set(client.sessionId, { x, z, t: now });
  }

  // ------------------------------------------------------------
  // CHAT
  // ------------------------------------------------------------
  _handleChat(client, data) {
    const player = this.state.players.get(client.sessionId);
    if (!player) return;

    const now = Date.now();
    const last = this._lastChatTime.get(client.sessionId) || 0;
    if (now - last < CHAT_RATE_LIMIT_MS) return; // rate-limit silently
    this._lastChatTime.set(client.sessionId, now);

    let text = String((data && data.text) || '').trim();
    if (!text) return;
    if (text.length > MAX_MESSAGE_LEN) text = text.slice(0, MAX_MESSAGE_LEN);

    // Strip control characters (defense-in-depth; client also escapes)
    text = text.replace(/[\x00-\x1F\x7F]/g, '');

    this._pushMessage({
      username: player.username,
      text,
      ts: now
    });
  }

  _systemMessage(text) {
    this._pushMessage({
      username: 'SYSTEM',
      text,
      ts: Date.now()
    });
  }

  _pushMessage(msg) {
    this.state.messages.push(new ChatMessage().assign(msg));
    while (this.state.messages.length > MAX_MESSAGES) {
      this.state.messages.shift();
    }
  }
}

module.exports = { CityRoom };