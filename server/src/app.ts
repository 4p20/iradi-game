import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { Server as SocketIOServer } from 'socket.io';
import { SocketRateLimiter } from './rateLimiter.js';
import { SessionManager, type SessionTimingOptions } from './sessionManager.js';
import { registerSocketHandlers } from './socketHandlers.js';
import { SnapshotStore } from './storage.js';

export interface CreateServerOptions {
  dataFilePath?: string;
  clientDistPath?: string;
  aiDirectorUrl?: string;
  flushIntervalMs?: number;
  timing?: SessionTimingOptions;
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

  // Strictly server-side AI Director URL from .env (with automatic fallback)
  const serverAiUrl =
    options.aiDirectorUrl ??
    process.env.AI_BRAIN_URL ??
    process.env.AI_DIRECTOR_URL ??
    '';

  const storage = new SnapshotStore(options.dataFilePath);
  const sessionManager = new SessionManager(storage, serverAiUrl, options.timing);
  await sessionManager.init();
  sessionManager.seedFeaturedLobbies();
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

  const rateLimiter = new SocketRateLimiter(20);
  registerSocketHandlers(io, sessionManager, rateLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'iradi-server',
      publicRooms: sessionManager.getPublicRooms().length,
      uptimeSec: Math.round(process.uptime()),
    });
  });

  // Legacy /gm routes redirect cleanly to public home
  app.get(['/gm', '/gm/*'], (_req, res) => {
    res.redirect(302, '/');
  });

  if (fs.existsSync(clientDistPath)) {
    const assetsPath = path.join(clientDistPath, 'assets');
    if (fs.existsSync(assetsPath)) {
      app.use(
        '/assets',
        express.static(assetsPath, {
          maxAge: '365d',
          immutable: true,
        })
      );
    }

    app.use(
      express.static(clientDistPath, {
        maxAge: 0,
        etag: true,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
          }
        },
      })
    );
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/socket.io')) {
        next();
        return;
      }
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.sendFile(path.join(clientDistPath, 'index.html'));
    });
  } else {
    app.get('/', (_req, res) => {
      res.status(200).send(
        '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>إيرادي | IRADI</title></head><body style="background:#ECE4D5;color:#1C1917;font-family:sans-serif;padding:2rem"><h1>إيرادي | IRADI</h1><p>الخادم يعمل بنجاح. قم ببناء واجهة /client لعرض اللعبة الكاملة.</p></body></html>'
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
      sessionManager.disposeAllTimers();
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
