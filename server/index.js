// CITYVERSE Multiplayer Server — Phase 2
// Bootstrap ng Colyseus + Express (health check) + CORS
const http = require('http');
const express = require('express');
const cors = require('cors');
const { Server } = require('colyseus');
const { WebSocketTransport } = require('@colyseus/ws-transport');
const { CityRoom } = require('./rooms');

const PORT = parseInt(process.env.PORT, 10) || 2567;

const app = express();
app.use(cors({ origin: '*' }));

// Health check para sa Railway/Render uptime monitoring
app.get('/', (_req, res) => {
  res.json({ status: 'ok', service: 'cityverse-multiplayer', rooms: 'city' });
});

const server = http.createServer(app);

const gameServer = new Server({
  transport: new WebSocketTransport({ server })
});

// Dito nakarehistro ang room type. Client mula web at APK
// ay kumokonekta sa "city" room type.
gameServer.define('city', CityRoom);

gameServer.listen(PORT).then(() => {
  console.log(`✅ CITYVERSE server listening on port ${PORT}`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, closing...');
  gameServer.gracefullyShutdown(false).then(() => process.exit(0));
});