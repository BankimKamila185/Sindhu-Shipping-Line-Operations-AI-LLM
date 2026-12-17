import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import http from 'http';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });
import express from 'express';
import { Server as SocketIOServer } from 'socket.io';
import { connectDatabase } from './config/db.js';
import { applySecurityMiddleware } from './middleware/security.js';
import { createApiRouter } from './routes/api.js';
import { checkOllamaHealth } from './services/ollamaClient.js';

const PORT = Number(process.env.PORT || 5001);
const HOST = process.env.HOST === 'localhost' ? 'localhost' : '127.0.0.1';
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/sindhu_shipping';
const DEMO_MODE = process.env.DEMO_MODE || 'auto';

const app = express();
const server = http.createServer(app);

const io = new SocketIOServer(server, {
  cors: {
    origin: [
      process.env.FRONTEND_ORIGIN || 'http://localhost:5173',
      'http://127.0.0.1:5173',
      'http://localhost:5173',
    ],
    methods: ['GET', 'POST'],
  },
});

applySecurityMiddleware(app);
app.use(express.json({ limit: '256kb' }));

app.use('/api', createApiRouter(io));

// Generic error handler without leaking stack traces
app.use((err, _req, res, _next) => {
  const status = err.message?.includes('CORS') ? 403 : 500;
  res.status(status).json({ error: status === 403 ? 'Forbidden origin' : 'Internal server error' });
});

io.on('connection', (socket) => {
  socket.emit('system:connected', {
    message: 'Connected to Sindhu Shipping Line live monitoring stream',
    timestamp: new Date().toISOString(),
  });
});

export async function startServer() {
  const dbStatus = await connectDatabase(MONGODB_URI, DEMO_MODE);
  const ollamaStatus = await checkOllamaHealth();

  return new Promise((resolve, reject) => {
    server.once('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        console.error(
          `[Sindhu Shipping Backend] Port ${PORT} on ${HOST} is already in use. Stop the existing process (lsof -ti :${PORT} | xargs kill) or change PORT in backend/.env.`
        );
      }
      reject(err);
    });

    server.listen(PORT, HOST, () => {
      console.log(`[Sindhu Shipping Backend] Listening at http://${HOST}:${PORT}`);
      console.log(`[Database] ${dbStatus.reason}`);
      console.log(
        `[Ollama] available=${ollamaStatus.available}, configured=${ollamaStatus.configuredModel}, installed=${ollamaStatus.modelInstalled}`
      );
      resolve({ server, io, dbStatus, ollamaStatus });
    });
  });
}

if (process.argv[1] && process.argv[1].endsWith('server.js')) {
  startServer();
}

export { app, server, io };
