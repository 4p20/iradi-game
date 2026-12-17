import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createInitialTeamState, resetOneShotDraftLeversForNewRound, sanitizeDraftForTimeoutSettlement } from '@iradi/shared';
import type { RoomSettings } from '@iradi/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { evaluateTeamEconomy } from './aiDirector.js';
import { createIradiServer } from './app.js';
import { SocketRateLimiter } from './rateLimiter.js';
import { SessionManager } from './sessionManager.js';
import { SnapshotStore } from './storage.js';

const tempDirs: string[] = [];

async function makeTempSnapshotPath(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'iradi-srv-test-'));
  tempDirs.push(dir);
  return path.join(dir, 'state.json');
}

function defaultSettings(overrides: Partial<RoomSettings> = {}): RoomSettings {
  return {
    roomName: 'طاولة الاختبار',
    visibility: 'public',
    gameMode: 'single_table',
    companyCount: 1,
    fillWithBots: true,
    roundDurationMinutes: 4,
    totalRounds: 3,
    difficulty: 'balanced',
    eventIntensity: 'normal',
    ...overrides,
  };
}

afterEach(async () => {
  vi.unstubAllGlobals();
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    await fs.rm(dir, { recursive: true, force: true });
  }
});

describe('IRADI Public Multiplayer Server Modules', () => {
  it('1. SocketRateLimiter allows burst events, drops excess, and refills over time', () => {
    const limiter = new SocketRateLimiter(15);
    const t0 = 10_000;

    for (let i = 0; i < 15; i++) {
      expect(limiter.allow('sock-1', t0)).toBe(true);
    }
    expect(limiter.allow('sock-1', t0)).toBe(false);
    expect(limiter.allow('sock-1', t0 + 1_000)).toBe(true);
    limiter.remove('sock-1');
    expect(limiter.size()).toBe(0);
  });

  it('2. Atomic seat locking, strict role isolation, auto-unlock & budget cap blocking', async () => {
    const snapPath = await makeTempSnapshotPath();
    const store = new SnapshotStore(snapPath);
    const manager = new SessionManager(store, '', { botThinkDelayMs: 0 });

    const { session } = manager.createRoom({
      playerId: 'player-host-1111',
      nickname: 'سارة',
      settings: defaultSettings({ fillWithBots: true }),
      socketId: 'sock-host',
    });

    const joinRes = manager.joinRoom({
      roomCode: session.roomCode,
      playerId: 'player-guest-2222',
      nickname: 'فهد',
      socketId: 'sock-guest',
    });
    expect(joinRes.ok).toBe(true);

    // Guest cannot claim Host's occupied finance seat
    const collide = manager.claimSeat(
      session.roomCode,
      'player-guest-2222',
      'company-1',
      'finance'
    );
    expect(collide.ok).toBe(false);

    // Guest claims procurement seat cleanly
    const claimProc = manager.claimSeat(
      session.roomCode,
      'player-guest-2222',
      'company-1',
      'procurement'
    );
    expect(claimProc.ok).toBe(true);

    // Start game (bots fill supplyChain & salesMarketing)
    const startRes = manager.startGame(session.roomCode, 'player-host-1111');
    expect(startRes.ok).toBe(true);
    expect(session.phase).toBe('PLANNING');

    // Cross-role patch rejected
    const badPatch = manager.applyDepartmentPatch(
      session.roomCode,
      'player-guest-2222',
      'finance',
      { enforceStrictCaps: false }
    );
    expect(badPatch.ok).toBe(false);

    // Both humans approve -> triggers early settle; test partial approval + auto-unlock first
    expect(manager.setApproval(session.roomCode, 'player-host-1111', true).ok).toBe(true);
    const team = session.teams.get('company-1')!;
    expect(team.state.approvals.finance).toBe(true);

    // Guest patches procurement -> unlocks finance approval
    const procPatch = manager.applyDepartmentPatch(
      session.roomCode,
      'player-guest-2222',
      'procurement',
      { nearshoreUnits: 1_500 }
    );
    expect(procPatch.ok).toBe(true);
    expect(team.state.approvals.finance).toBe(false);

    // Finance lowers procurement cap too far -> approval blocked with BUDGET_CAP_EXCEEDED
    manager.applyDepartmentPatch(session.roomCode, 'player-host-1111', 'finance', {
      procurementBudgetCapSar: 100_000,
      enforceStrictCaps: true,
    });
    const blockedApprove = manager.setApproval(session.roomCode, 'player-host-1111', true);
    expect(blockedApprove.ok).toBe(false);
    if (!blockedApprove.ok) {
      expect(blockedApprove.blockingErrors?.[0]?.code).toBe('BUDGET_CAP_EXCEEDED');
    }

    manager.disposeAllTimers();
    await store.flushNow();
  });

  it('3. Host Migration & Empty Room GC remove dead rooms from Public Room Browser', async () => {
    const snapPath = await makeTempSnapshotPath();
    const store = new SnapshotStore(snapPath);
    const notices: string[] = [];
    const manager = new SessionManager(store, '', { botThinkDelayMs: 0 });
    manager.setLifecycleHooks({
      onRoomNotice: (_code, notice) => notices.push(notice.kind),
    });

    const { session } = manager.createRoom({
      playerId: 'host-aaa-1111',
      nickname: 'نورة',
      settings: defaultSettings({ visibility: 'public' }),
      socketId: 's1',
    });

    expect(manager.getPublicRooms()).toHaveLength(1);

    manager.joinRoom({
      roomCode: session.roomCode,
      playerId: 'guest-bbb-2222',
      nickname: 'خالد',
      socketId: 's2',
    });

    // Host leaves -> guest becomes new host
    manager.leaveRoom(session.roomCode, 'host-aaa-1111');
    expect(session.hostPlayerId).toBe('guest-bbb-2222');
    expect(notices).toContain('host_migrated');
    expect(manager.getPublicRooms()).toHaveLength(1);

    // Last human leaves -> room immediately garbage collected
    manager.leaveRoom(session.roomCode, 'guest-bbb-2222');
    expect(manager.getSession(session.roomCode)).toBeUndefined();
    expect(manager.getPublicRooms()).toHaveLength(0);

    manager.disposeAllTimers();
  });

  it('4. SnapshotStore v2 persists public RoomSession atomically and strips socketIds', async () => {
    const snapPath = await makeTempSnapshotPath();
    const store1 = new SnapshotStore(snapPath);
    const manager1 = new SessionManager(store1);
    const { session } = manager1.createRoom({
      playerId: 'tab-uuid-1234',
      nickname: 'ريم',
      settings: defaultSettings({ roomName: 'غرفة الصمود' }),
      socketId: 'live-sock-77',
    });
    await store1.flushNow();
    manager1.disposeAllTimers();

    const store2 = new SnapshotStore(snapPath);
    const manager2 = new SessionManager(store2);
    await manager2.init();

    const reloaded = manager2.getSession(session.roomCode);
    expect(reloaded).toBeDefined();
    expect(reloaded!.settings.roomName).toBe('غرفة الصمود');
    const p = reloaded!.players.get('tab-uuid-1234');
    expect(p?.nickname).toBe('ريم');
    expect(p?.socketId).toBeNull();

    manager2.disposeAllTimers();
  });

  it('5. AI Director falls back cleanly when offline and clamps Ollama modifiers', async () => {
    const team = createInitialTeamState('company-1', 'شركة ألفا');
    const fb = await evaluateTeamEconomy('', team, null, 'IRTEST');
    expect(fb.source).toBe('fallback');
    expect(fb.storySummaryAr.length).toBeGreaterThan(10);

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

    const ollamaRes = await evaluateTeamEconomy(
      'https://fake.trycloudflare.com',
      team,
      null,
      'IRTEST'
    );
    expect(ollamaRes.source).toBe('ollama');
    expect(ollamaRes.modifiers.marketDemandMultiplier).toBe(1.3);
    expect(ollamaRes.modifiers.baseInterestRateDelta).toBe(-0.02);
    expect(ollamaRes.modifiers.spoilageRiskMultiplier).toBe(1.35);
    expect(ollamaRes.modifiers.wasteRiskMultiplier).toBe(0.85);
    expect(ollamaRes.modifiers.freightCostMultiplier).toBe(1.4);
    expect(ollamaRes.modifiers.supplierDiscountBonus).toBe(0.08);
  });

  it('6. Featured lobbies always populate public list, promote first joiner to host, and replenish on start', async () => {
    const snapPath = await makeTempSnapshotPath();
    const store = new SnapshotStore(snapPath);
    const manager = new SessionManager(store, '', { botThinkDelayMs: 0 });
    manager.seedFeaturedLobbies();

    const initialList = manager.getPublicRooms();
    expect(initialList.length).toBeGreaterThanOrEqual(3);
    expect(initialList.every((r) => r.isFeatured)).toBe(true);

    // Quick play joins a featured room and makes the first joiner Host
    const qp = manager.quickPlay({
      playerId: 'qp-player-1111',
      nickname: 'تركي',
      socketId: 'sock-qp1',
    });
    expect(qp.createdNew).toBe(false);
    expect(qp.session.hostPlayerId).toBe('qp-player-1111');
    expect(qp.player.ready).toBe(true);

    // Starting that featured room converts it into an active match & replenishes the slot
    const startRes = manager.startGame(qp.session.roomCode, 'qp-player-1111');
    expect(startRes.ok).toBe(true);
    expect(qp.session.featuredSlot).toBeNull();
    const afterStartList = manager.getPublicRooms();
    expect(afterStartList.length).toBeGreaterThanOrEqual(3);

    manager.disposeAllTimers();
  });

  it('7. Host can shuffle seats, transfer host, and exchange lobby chat cleanly', async () => {
    const snapPath = await makeTempSnapshotPath();
    const store = new SnapshotStore(snapPath);
    const manager = new SessionManager(store, '', { botThinkDelayMs: 0 });

    const { session } = manager.createRoom({
      playerId: 'host-chat-1111',
      nickname: 'ليلى',
      settings: defaultSettings({ fillWithBots: true }),
      socketId: 's-host',
    });
    manager.joinRoom({
      roomCode: session.roomCode,
      playerId: 'guest-chat-2222',
      nickname: 'ماجد',
      socketId: 's-guest',
    });

    const shuffleRes = manager.shuffleSeats(session.roomCode, 'host-chat-1111');
    expect(shuffleRes.ok).toBe(true);
    const p1 = session.players.get('host-chat-1111')!;
    const p2 = session.players.get('guest-chat-2222')!;
    expect(p1.role).toBeTruthy();
    expect(p2.role).toBeTruthy();
    expect(`${p1.teamId}:${p1.role}`).not.toBe(`${p2.teamId}:${p2.role}`);

    const chatRes = manager.addChatMessage(session.roomCode, 'guest-chat-2222', 'جاهزين للتحدي!');
    expect(chatRes.ok).toBe(true);
    const state = manager.buildRoomStateForPlayer(session, 'host-chat-1111');
    expect(state.chatMessages.at(-1)?.text).toBe('جاهزين للتحدي!');

    const transferRes = manager.transferHost(
      session.roomCode,
      'host-chat-1111',
      'guest-chat-2222'
    );
    expect(transferRes.ok).toBe(true);
    expect(session.hostPlayerId).toBe('guest-chat-2222');

    manager.disposeAllTimers();
  });

  it('8. Round-2 resets one-shot loan/clearance levers and timeout sanitization prevents illegal blocking drafts', async () => {
    const snapPath = await makeTempSnapshotPath();
    const store = new SnapshotStore(snapPath);
    const manager = new SessionManager(store, '', { botThinkDelayMs: 0, resultsDurationMs: 500 });

    const { session } = manager.createRoom({
      playerId: 'solo-host-1111',
      nickname: 'فيصل',
      settings: defaultSettings({ fillWithBots: true }),
      socketId: 's-solo',
    });
    manager.startGame(session.roomCode, 'solo-host-1111');

    const team = session.teams.get('company-1')!;
    // Simulate Round-1 opening scenario & one-shot loan + extreme invalid spending
    expect(team.state.activeBreakingHeadlineAr.length).toBeGreaterThan(5);
    team.state.draft.finance.shortTermLoanDrawdownSar = 400_000;
    team.state.draft.finance.creditLineDrawdownSar = 200_000;
    team.state.draft.salesMarketing.emergencyClearance = true;

    const settled = await manager.settleCurrentRound(session.roomCode);
    expect(settled?.phase).toBe('ROUND_RESULTS');

    manager.advanceFromResults(session.roomCode);
    expect(session.phase).toBe('PLANNING');
    expect(session.round).toBe(2);
    expect(team.state.draft.finance.shortTermLoanDrawdownSar).toBe(0);
    expect(team.state.draft.finance.creditLineDrawdownSar).toBe(0);
    expect(team.state.draft.salesMarketing.emergencyClearance).toBe(false);

    // Timeout sanitizer repairs over-budget / over-loan drafts cleanly
    const brokenDraft = resetOneShotDraftLeversForNewRound(team.state);
    brokenDraft.finance.shortTermLoanDrawdownSar = 999_999;
    brokenDraft.procurement.economyUnits = 12_000;
    brokenDraft.procurement.standardUnits = 8_000;
    brokenDraft.procurement.paymentTerms = 'net60';
    brokenDraft.salesMarketing.performanceAdsSar = 150_000;
    brokenDraft.finance.enforceStrictCaps = true;
    brokenDraft.finance.salesMarketingBudgetCapSar = 20_000;

    const fixed = sanitizeDraftForTimeoutSettlement(team.state, brokenDraft);
    expect(
      fixed.procurement.economyUnits +
        fixed.procurement.standardUnits +
        fixed.procurement.nearshoreUnits
    ).toBeLessThanOrEqual(15_000);
    expect(fixed.finance.shortTermLoanDrawdownSar).toBeLessThanOrEqual(600_000);

    manager.disposeAllTimers();
  });

  it('9. Server exposes health check, redirects /gm, and serves Cache-Control no-store on root HTML when dist exists', async () => {
    const snapPath = await makeTempSnapshotPath();
    const server = await createIradiServer({ dataFilePath: snapPath, timing: { botThinkDelayMs: 0 } });
    const port = await server.start(0);
    try {
      const healthRes = await fetch(`http://127.0.0.1:${port}/api/health`);
      expect(healthRes.status).toBe(200);
      const health = (await healthRes.json()) as { ok: boolean; publicRooms: number };
      expect(health.ok).toBe(true);
      expect(health.publicRooms).toBeGreaterThanOrEqual(3);

      const gmRes = await fetch(`http://127.0.0.1:${port}/gm`, { redirect: 'manual' });
      expect(gmRes.status).toBe(302);

      const rootRes = await fetch(`http://127.0.0.1:${port}/`);
      expect(rootRes.status).toBe(200);
      // If built client dist is present, verify no-store header prevents stale SPA caching
      const cc = rootRes.headers.get('cache-control') ?? '';
      if (cc) {
        expect(cc.toLowerCase()).toContain('no-store');
      }
    } finally {
      await server.close();
    }
  });
});
