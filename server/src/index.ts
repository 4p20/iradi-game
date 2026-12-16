import { createIradiServer } from './app.js';

async function main(): Promise<void> {
  const port = Number(process.env.PORT ?? 3000);
  const server = await createIradiServer();
  const boundPort = await server.start(port);
  console.log(`[IRADI] Server listening on http://localhost:${boundPort}`);

  const shutdown = async (signal: string): Promise<void> => {
    console.log(`[IRADI] Received ${signal}, flushing snapshot and shutting down...`);
    await server.close();
    process.exit(0);
  };

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
}

void main();
