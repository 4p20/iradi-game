import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { Server as SocketIOServer } from 'socket.io';
import { SocketRateLimiter } from './rateLimiter.js';
import { SessionManager } from './sessionManager.js';
import { registerSocketHandlers } from './socketHandlers.js';
import { SnapshotStore } from './storage.js';

export interface CreateServerOptions {
  dataFilePath?: string;
  clientDistPath?: string;
  aiDirectorUrl?: string;
  flushIntervalMs?: number;
}

export interface IradiServerInstance {
  app: express.Express;
  httpServer: http.Server;
  io: SocketIOServer;
  sessionManager: SessionManager;
  storage: SnapshotStore;
  rateLimiter: SocketRateLimiter;
  start(port?: number): Promise<number>;
  close(): Promise<void>;
}

export async function createIradiServer(
  options: CreateServerOptions = {}
): Promise<IradiServerInstance> {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const defaultClientDist = path.resolve(__dirname, '..', '..', 'client', 'dist');
  const clientDistPath = options.clientDistPath ?? defaultClientDist;

  const storage = new SnapshotStore(options.dataFilePath);
  const sessionManager = new SessionManager(
    storage,
    options.aiDirectorUrl ?? process.env.AI_DIRECTOR_URL ?? ''
  );
  await sessionManager.init();
  storage.startPeriodicFlush(options.flushIntervalMs ?? 15_000);

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '256kb' }));

  const httpServer = http.createServer(app);
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
    pingInterval: 25_000,
    pingTimeout: 20_000,
    maxHttpBufferSize: 128 * 1024,
  });

  const rateLimiter = new SocketRateLimiter(15);
  registerSocketHandlers(io, sessionManager, rateLimiter);

  app.get('/api/health', (_req, res) => {
    const heapUsedMb = Math.round((process.memoryUsage().heapUsed / (1024 * 1024)) * 10) / 10;
    res.json({
      ok: true,
      service: 'iradi-server',
      rooms: sessionManager.getSessionsMap().size,
      activeSockets: io.engine.clientsCount,
      heapUsedMb,
      uptimeSec: Math.round(process.uptime()),
    });
  });

  if (fs.existsSync(clientDistPath)) {
    app.use(express.static(clientDistPath, { maxAge: '1h' }));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/socket.io')) {
        next();
        return;
      }
      res.sendFile(path.join(clientDistPath, 'index.html'));
    });
  } else {
    app.get('/', (_req, res) => {
      res.status(200).send(
        '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>إيرادي | IRADI</title></head><body style="background:#09090B;color:#E2B75B;font-family:sans-serif;padding:2rem"><h1>إيرادي | IRADI Server</h1><p>الخادم يعمل بنجاح. قم ببناء واجهة /client لعرض التطبيق الكامل.</p></body></html>'
      );
    });
  }

  return {
    app,
    httpServer,
    io,
    sessionManager,
    storage,
    rateLimiter,
    start(port = Number(process.env.PORT ?? 3000)): Promise<number> {
      return new Promise((resolve) => {
        httpServer.listen(port, '0.0.0.0', () => {
          const addr = httpServer.address();
          const boundPort = typeof addr === 'object' && addr ? addr.port : port;
          resolve(boundPort);
        });
      });
    },
    async close(): Promise<void> {
      storage.stopPeriodicFlush();
      if (storage.isDirty()) {
        await storage.flushNow();
      }
      await new Promise<void>((resolve) => {
        io.close(() => resolve());
      });
      await new Promise<void>((resolve) => {
        httpServer.close(() => resolve());
      });
    },
  };
}
