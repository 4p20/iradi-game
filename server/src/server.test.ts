import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createInitialTeamState } from '@iradi/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { evaluateTeamEconomy } from './aiDirector.js';
import { SocketRateLimiter } from './rateLimiter.js';
import { SessionManager } from './sessionManager.js';
import { SnapshotStore } from './storage.js';

const tempDirs: string[] = [];

async function makeTempSnapshotPath(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'iradi-srv-test-'));
  tempDirs.push(dir);
  return path.join(dir, 'state.json');
}

afterEach(async () => {
  vi.unstubAllGlobals();
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    await fs.rm(dir, { recursive: true, force: true });
  }
});

describe('IRADI Hardened Server Modules', () => {
  it('1. SocketRateLimiter allows 15 burst events/sec, drops excess, and refills over time', () => {
    const limiter = new SocketRateLimiter(15);
    const t0 = 10_000;

    for (let i = 0; i < 15; i++) {
      expect(limiter.allow('sock-1', t0)).toBe(true);
    }
    // 16th immediate event is dropped
    expect(limiter.allow('sock-1', t0)).toBe(false);
    expect(limiter.allow('sock-1', t0 + 10)).toBe(false);

    // After 1 second, bucket refills back to 15
    expect(limiter.allow('sock-1', t0 + 1_000)).toBe(true);
    limiter.remove('sock-1');
    expect(limiter.size()).toBe(0);
  });

  it('2. SessionManager enforces strict role isolation, triggers Auto-Unlock, and blocks invalid approvals', async () => {
    const snapPath = await makeTempSnapshotPath();
    const store = new SnapshotStore(snapPath);
    const manager = new SessionManager(store);

    const session = manager.createRoom('9999', 'ROOM1');
    manager.startGame(session.roomCode);

    const joinProc = manager.joinTeam({
      roomCode: 'ROOM1',
      teamId: 'alpha',
      teamName: 'فريق ألفا',
      role: 'procurement',
      socketId: 's-proc',
    });
    expect(joinProc.ok).toBe(true);

    const joinFin = manager.joinTeam({
      roomCode: 'ROOM1',
      teamId: 'alpha',
      role: 'finance',
      socketId: 's-fin',
    });
    expect(joinFin.ok).toBe(true);

    // Approve both roles on valid default draft
    expect(manager.setApproval('ROOM1', 'alpha', 'finance', true).ok).toBe(true);
    expect(manager.setApproval('ROOM1', 'alpha', 'procurement', true).ok).toBe(true);
    expect(session.teams['alpha']!.state.approvals.finance).toBe(true);

    // Procurement patch updates ONLY procurement slice and resets all approvals (Auto-Unlock)
    const patchRes = manager.applyDepartmentPatch('ROOM1', 'alpha', 'procurement', {
      nearshoreUnits: 1_500,
    });
    expect(patchRes.ok).toBe(true);
    if (patchRes.ok) {
      expect(patchRes.changed).toBe(true);
      expect(patchRes.team.state.draft.procurement.nearshoreUnits).toBe(1_500);
      expect(patchRes.team.state.approvals.finance).toBe(false);
      expect(patchRes.team.state.approvals.procurement).toBe(false);
      expect(patchRes.team.state.lastChangeToast?.department).toBe('procurement');
    }

    // Finance lowers procurement budget cap too far -> approval blocked with BUDGET_CAP_EXCEEDED
    manager.applyDepartmentPatch('ROOM1', 'alpha', 'finance', {
      procurementBudgetCapSar: 100_000,
      enforceStrictCaps: true,
    });
    const blockedApprove = manager.setApproval('ROOM1', 'alpha', 'finance', true);
    expect(blockedApprove.ok).toBe(false);
    if (!blockedApprove.ok) {
      expect(blockedApprove.blockingErrors?.[0]?.code).toBe('BUDGET_CAP_EXCEEDED');
    }

    await store.flushNow();
  });

  it('3. SnapshotStore persists atomically to disk and strips live socketIds on reload', async () => {
    const snapPath = await makeTempSnapshotPath();
    const store1 = new SnapshotStore(snapPath);
    const manager1 = new SessionManager(store1);
    manager1.createRoom('1234', 'SNAP01');
    manager1.joinTeam({
      roomCode: 'SNAP01',
      teamId: 'beta',
      teamName: 'فريق بيتا',
      role: 'supplyChain',
      playerToken: 'token-abc-1234',
      socketId: 'live-socket-99',
    });
    await store1.flushNow();

    const store2 = new SnapshotStore(snapPath);
    const manager2 = new SessionManager(store2);
    await manager2.init();

    const reloaded = manager2.getSession('SNAP01');
    expect(reloaded).toBeDefined();
    const seat = reloaded!.teams['beta']!.seats.supplyChain;
    expect(seat?.playerToken).toBe('token-abc-1234');
    expect(seat?.socketId).toBeNull();
  });

  it('4. AI Director falls back seamlessly when offline and clamps out-of-bounds Ollama modifiers', async () => {
    const team = createInitialTeamState('team-ai', 'فريق الذكاء');

    // Empty URL -> deterministic fallback
    const fb = await evaluateTeamEconomy('', team, null, 'ROOMX');
    expect(fb.source).toBe('fallback');
    expect(fb.storySummaryAr.length).toBeGreaterThan(10);

    // Mock Ollama returning out-of-bounds modifiers -> must be clamped strictly
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          message: {
            content: JSON.stringify({
              modifiers: {
                marketDemandMultiplier: 9.9,
                baseInterestRateDelta: -0.5,
                spoilageRiskMultiplier: 5.0,
                wasteRiskMultiplier: 0.1,
                freightCostMultiplier: 3.0,
                supplierDiscountBonus: 0.9,
              },
              storySummaryAr: 'توسع حاد في الطلب مع تقلب تكاليف الشحن.',
              breakingHeadlineAr: 'عاجل: انتعاش قياسي في حركة الواردات',
              privateChallenge: {
                targetDepartment: 'procurement',
                titleAr: 'تأمين الشحنات',
                descriptionAr: 'تحدي التوريد السريع',
                recommendedActionAr: 'زيادة حصة المورد الإقليمي',
              },
            }),
          },
        }),
      }))
    );

    const ollamaRes = await evaluateTeamEconomy('https://fake.trycloudflare.com', team, null, 'ROOMX');
    expect(ollamaRes.source).toBe('ollama');
    expect(ollamaRes.modifiers.marketDemandMultiplier).toBe(1.3);
    expect(ollamaRes.modifiers.baseInterestRateDelta).toBe(-0.02);
    expect(ollamaRes.modifiers.spoilageRiskMultiplier).toBe(1.35);
    expect(ollamaRes.modifiers.wasteRiskMultiplier).toBe(0.85);
    expect(ollamaRes.modifiers.freightCostMultiplier).toBe(1.4);
    expect(ollamaRes.modifiers.supplierDiscountBonus).toBe(0.08);
  });

  it('5. Generated Colab notebook (/colab/iradi_colab.ipynb) is valid nbformat 4 with 3 cells', async () => {
    const nbPath = path.resolve(process.cwd(), 'colab', 'iradi_colab.ipynb');
    const raw = await fs.readFile(nbPath, 'utf8');
    const nb = JSON.parse(raw) as {
      nbformat: number;
      cells: Array<{ cell_type: string; source: string[] }>;
    };
    expect(nb.nbformat).toBe(4);
    expect(nb.cells).toHaveLength(3);
    const joined = nb.cells.map((c) => c.source.join('')).join('\n');
    expect(joined).toContain('qwen2.5:7b');
    expect(joined).toContain('iradi-director');
    expect(joined).toContain('cloudflared');
    expect(joined).toContain('http://localhost:11434');
  });
});
