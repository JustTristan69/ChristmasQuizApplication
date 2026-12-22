require('dotenv').config();
const express = require('express');
const fs = require('fs');
const path = require('path');
const http = require('http');
const { Server } = require('socket.io');
const QRCode = require('qrcode');

const config = require('./src/config');
const { setupSocketHandlers } = require('./src/socket');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: config.corsOrigin } });

app.get('/healthz', (req, res) => res.type('text/plain').send('ok'));
app.use(express.static('public', { setHeaders: res => res.setHeader('Cache-Control', 'no-store') }));
const questionsDir = path.join(__dirname, 'src/questions');
fs.readdirSync(questionsDir, { withFileTypes: true })
  .filter(entry => entry.isDirectory())
  .forEach(entry => {
    const assetsDir = path.join(questionsDir, entry.name, 'assets');
    if (fs.existsSync(assetsDir)) {
      app.use('/rounds/' + entry.name + '/assets', express.static(assetsDir));
    }
  });
app.use(express.json());

app.get('/api/room/:code/qr', async (req, res) => {
  const code = req.params.code.toUpperCase();
  const proto = req.headers['x-forwarded-proto'] || req.protocol;
  const host = req.headers['x-forwarded-host'] || req.get('host');
  const base = `${proto}://${host}`;
  const url = `${base}/player/?room=${code}`;
  try {
    const dataUrl = await QRCode.toDataURL(url, { width: 300 });
    res.json({ dataUrl, url });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

setupSocketHandlers(io);

server.listen(config.port, () => console.log('Server running on port', config.port));