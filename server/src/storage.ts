import { promises as fs } from 'node:fs';
import path from 'node:path';
import { DEPARTMENT_ORDER } from '@iradi/shared';
import type { GameSession } from './types.js';

interface PersistedSnapshot {
  version: 1;
  savedAt: number;
  sessions: GameSession[];
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sanitizeSessionsForDisk(sessions: Map<string, GameSession>): GameSession[] {
  const output: GameSession[] = [];
  for (const session of sessions.values()) {
    const clonedTeams: GameSession['teams'] = {};
    for (const [teamId, teamRecord] of Object.entries(session.teams)) {
      const sanitizedSeats: typeof teamRecord.seats = {};
      for (const role of DEPARTMENT_ORDER) {
        const seat = teamRecord.seats[role];
        if (seat) {
          sanitizedSeats[role] = {
            ...seat,
            socketId: null,
          };
        }
      }
      clonedTeams[teamId] = {
        ...teamRecord,
        seats: sanitizedSeats,
      };
    }

    output.push({
      ...session,
      teams: clonedTeams,
    });
  }
  return output;
}

/**
 * Atomic JSON snapshot store using tmp -> rename with serialized write queue.
 * Windows-safe (no native C++ addons) and retries transient EPERM/EBUSY renames.
 */
export class SnapshotStore {
  private readonly filePath: string;
  private dirty = false;
  private writeChain: Promise<void> = Promise.resolve();
  private timer: NodeJS.Timeout | null = null;
  private sessionsProvider: (() => Map<string, GameSession>) | null = null;

  constructor(filePath = path.resolve(process.cwd(), 'data', 'state.json')) {
    this.filePath = filePath;
  }

  getFilePath(): string {
    return this.filePath;
  }

  markDirty(): void {
    this.dirty = true;
  }

  isDirty(): boolean {
    return this.dirty;
  }

  attachProvider(provider: () => Map<string, GameSession>): void {
    this.sessionsProvider = provider;
  }

  startPeriodicFlush(intervalMs = 15_000): void {
    this.stopPeriodicFlush();
    this.timer = setInterval(() => {
      if (this.dirty && this.sessionsProvider) {
        void this.save(this.sessionsProvider());
      }
    }, intervalMs);
    this.timer.unref();
  }

  stopPeriodicFlush(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async load(): Promise<Map<string, GameSession>> {
    const map = new Map<string, GameSession>();
    try {
      const raw = await fs.readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedSnapshot>;
      if (parsed && parsed.version === 1 && Array.isArray(parsed.sessions)) {
        for (const session of parsed.sessions) {
          if (session && typeof session.roomCode === 'string') {
            map.set(session.roomCode, session);
          }
        }
      }
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code !== 'ENOENT') {
        console.warn(`[IRADI Snapshot] Could not load ${this.filePath}:`, (err as Error).message);
      }
    }
    return map;
  }

  async save(sessions: Map<string, GameSession>): Promise<void> {
    const payload: PersistedSnapshot = {
      version: 1,
      savedAt: Date.now(),
      sessions: sanitizeSessionsForDisk(sessions),
    };
    const serialized = JSON.stringify(payload);
    this.dirty = false;

    this.writeChain = this.writeChain
      .then(async () => {
        const dir = path.dirname(this.filePath);
        await fs.mkdir(dir, { recursive: true });
        const tmpPath = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
        await fs.writeFile(tmpPath, serialized, 'utf8');

        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            await fs.rename(tmpPath, this.filePath);
            return;
          } catch (err) {
            const code = (err as NodeJS.ErrnoException)?.code;
            if ((code === 'EPERM' || code === 'EBUSY') && attempt < 2) {
              await sleep(25);
              continue;
            }
            try {
              await fs.unlink(tmpPath);
            } catch {
              // ignore cleanup error
            }
            throw err;
          }
        }
      })
      .catch((err) => {
        this.dirty = true;
        console.error('[IRADI Snapshot] Atomic save failed:', (err as Error).message);
      });

    return this.writeChain;
  }

  async flushNow(): Promise<void> {
    if (this.sessionsProvider) {
      await this.save(this.sessionsProvider());
    } else {
      await this.writeChain;
    }
  }
}
