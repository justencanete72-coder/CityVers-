const http = require('http');
const express = require('express');
const cors = require('cors');
const { Server } = require('colyseus');
const { WebSocketTransport } = require('@colyseus/ws-transport');
const { CityRoom } = require('./rooms');

const PORT = parseInt(process.env.PORT, 10) || 2567;

const app = express();
app.use(cors({ origin: '*' }));

// Health Check: Kapag binisita mo ang Railway URL sa browser, dapat ito ang lumabas
app.get('/', (_req, res) => {
  res.json({ status: 'ok', service: 'cityverse-multiplayer' });
});

const server = http.createServer(app);

const gameServer = new Server({
  transport: new WebSocketTransport({ server })
});

gameServer.define('city', CityRoom);

gameServer.listen(PORT, '0.0.0.0').then(() => {
  console.log(`✅ CITYVERSE server listening on port ${PORT}`);
});
