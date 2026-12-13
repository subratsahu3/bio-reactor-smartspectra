import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { BioReactorSessionManager, type InputMode } from './sdk-session.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(__dirname, '../public');
const envPath = path.resolve(__dirname, '../.env');

const app = express();
app.use(express.json({ limit: '256kb' }));
app.use(express.static(publicDir));

const session = new BioReactorSessionManager();
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

function broadcast(type: string, payload: unknown) {
  const msg = JSON.stringify({ type, payload });
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(msg);
    }
  }
}

session.on('biometrics', (snap) => broadcast('biometrics', snap));
session.on('status', (st) => broadcast('status', st));
session.on('validation', (v) => broadcast('validation', v));
session.on('insight', (ins) => broadcast('insight', ins));
session.on('sdkError', (err) => broadcast('sdkError', err));

wss.on('connection', (ws) => {
  ws.send(JSON.stringify({ type: 'init', payload: session.getStatus() }));

  ws.on('message', (data, isBinary) => {
    if (!isBinary) return;
    const buf = Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer);
    if (buf.length < 5) return;
    // Binary frame protocol: [uint16LE width][uint16LE height][RGB bytes...]
    const width = buf.readUInt16LE(0);
    const height = buf.readUInt16LE(2);
    const rgb = buf.subarray(4);
    if (width > 0 && height > 0) {
      session.pushBrowserRgbFrame(rgb, width, height);
    }
  });
});

app.get('/api/status', (_req, res) => {
  res.json(session.getStatus());
});

app.post('/api/config', (req, res) => {
  const { apiKey, videoPath } = req.body ?? {};
  if (typeof apiKey === 'string') process.env.SMARTSPECTRA_API_KEY = apiKey.trim();
  if (typeof videoPath === 'string') process.env.SMARTSPECTRA_VIDEO_PATH = videoPath.trim();

  const lines = [
    `SMARTSPECTRA_API_KEY=${process.env.SMARTSPECTRA_API_KEY || ''}`,
    `SMARTSPECTRA_VIDEO_PATH=${process.env.SMARTSPECTRA_VIDEO_PATH || ''}`,
    `PORT=${process.env.PORT || '4020'}`,
  ];
  fs.writeFileSync(envPath, lines.join('\n') + '\n', { encoding: 'utf8', mode: 0o600 });
  res.json({ ok: true, status: session.getStatus() });
});

app.post('/api/start', async (req, res) => {
  const { inputMode, cameraId, videoPath, enableTelemetry, consentAccepted, apiKey } = req.body ?? {};
  const validModes: InputMode[] = ['browser-stream', 'native-camera', 'video-file', 'sandbox-demo'];
  const mode: InputMode = validModes.includes(inputMode) ? inputMode : 'browser-stream';

  try {
    const result = await session.start({
      apiKey: typeof apiKey === 'string' ? apiKey : undefined,
      inputMode: mode,
      cameraId: typeof cameraId === 'string' ? cameraId : undefined,
      videoPath: typeof videoPath === 'string' ? videoPath : undefined,
      enableTelemetry: Boolean(enableTelemetry),
      consentAccepted: Boolean(consentAccepted),
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.post('/api/stop', async (_req, res) => {
  await session.stop();
  res.json({ ok: true });
});

app.post('/api/insight', (req, res) => {
  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
  if (!prompt) {
    res.status(400).json({ error: 'prompt is required' });
    return;
  }
  const requestId = session.requestInsight(prompt);
  if (requestId == null) {
    res.status(409).json({ error: 'SmartSpectra SDK session is not active (Insights require a live SDK session).' });
    return;
  }
  res.json({ ok: true, requestId });
});

const port = Number(process.env.PORT || 4020);
server.listen(port, () => {
  console.log(`CHRONO-PULSE SmartSpectra Reactor running at http://localhost:${port}`);
});
