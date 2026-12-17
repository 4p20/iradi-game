import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { RoomSession, SerializedRoomSession, SerializedTeamRecord, TeamRecord } from './types.js';

interface PersistedSnapshotV2 {
  version: 2;
  savedAt: number;
  sessions: SerializedRoomSession[];
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function serializeSessionsForDisk(sessions: Map<string, RoomSession>): SerializedRoomSession[] {
  const output: SerializedRoomSession[] = [];
  for (const session of sessions.values()) {
    const serializedTeams: Record<string, SerializedTeamRecord> = {};
    for (const [teamId, team] of session.teams.entries()) {
      serializedTeams[teamId] = {
        state: team.state,
        humanSeats: { ...team.humanSeats },
        botRoles: Array.from(team.botRoles),
      };
    }

    const sanitizedPlayers = Array.from(session.players.values()).map((p) => ({
      ...p,
      socketId: null,
    }));

    output.push({
      roomCode: session.roomCode,
      settings: { ...session.settings },
      phase: session.phase,
      round: session.round,
      phaseEndsAt: session.phaseEndsAt,
      hostPlayerId: session.hostPlayerId,
      scenarioSeed: session.scenarioSeed,
      featuredSlot: session.featuredSlot,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
      breakingNews: [...session.breakingNews],
      chatMessages: [...session.chatMessages],
      players: sanitizedPlayers,
      teams: serializedTeams,
    });
  }
  return output;
}

function hydrateSessionFromDisk(raw: SerializedRoomSession): RoomSession {
  const players = new Map(
    raw.players.map((p) => [
      p.playerId,
      {
        ...p,
        socketId: null,
      },
    ])
  );

  const teams = new Map<string, TeamRecord>();
  for (const [teamId, rec] of Object.entries(raw.teams)) {
    teams.set(teamId, {
      state: rec.state,
      humanSeats: { ...rec.humanSeats },
      botRoles: new Set(rec.botRoles),
    });
  }

  return {
    roomCode: raw.roomCode,
    settings: {
      ...raw.settings,
      eventIntensity: raw.settings.eventIntensity ?? 'normal',
    },
    phase: raw.phase,
    round: raw.round,
    phaseEndsAt: raw.phaseEndsAt,
    hostPlayerId: raw.hostPlayerId,
    scenarioSeed: raw.scenarioSeed || raw.roomCode,
    featuredSlot: raw.featuredSlot ?? null,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    breakingNews: raw.breakingNews,
    chatMessages: Array.isArray(raw.chatMessages) ? raw.chatMessages : [],
    players,
    teams,
    settling: false,
  };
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
  private sessionsProvider: (() => Map<string, RoomSession>) | null = null;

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

  attachProvider(provider: () => Map<string, RoomSession>): void {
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

  async load(): Promise<Map<string, RoomSession>> {
    const map = new Map<string, RoomSession>();
    try {
      const raw = await fs.readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedSnapshotV2>;
      if (parsed && parsed.version === 2 && Array.isArray(parsed.sessions)) {
        for (const item of parsed.sessions) {
          if (item && typeof item.roomCode === 'string' && Array.isArray(item.players)) {
            map.set(item.roomCode, hydrateSessionFromDisk(item));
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

  async save(sessions: Map<string, RoomSession>): Promise<void> {
    const payload: PersistedSnapshotV2 = {
      version: 2,
      savedAt: Date.now(),
      sessions: serializeSessionsForDisk(sessions),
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
