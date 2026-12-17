import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { io as createSocketClient } from 'socket.io-client';
import { createIradiServer } from '../server/dist/app.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const CLIENT_DIST = path.join(ROOT_DIR, 'client', 'dist');

function emitAck(socket, event, payload = {}) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Ack timeout on ${event}`)), 8_000);
    socket.emit(event, payload, (ack) => {
      clearTimeout(timer);
      resolve(ack);
    });
  });
}

function connectSocket(url) {
  return new Promise((resolve, reject) => {
    const sock = createSocketClient(url, {
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
    });
    const timer = setTimeout(() => {
      sock.disconnect();
      reject(new Error('Socket connect timeout'));
    }, 8_000);
    sock.once('connect', () => {
      clearTimeout(timer);
      resolve(sock);
    });
    sock.once('connect_error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function waitForCondition(fn, timeoutMs = 4_000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      if (fn()) {
        resolve();
        return;
      }
      if (Date.now() - start > timeoutMs) {
        reject(new Error('Timed out waiting for condition'));
        return;
      }
      setTimeout(tick, 30);
    };
    tick();
  });
}

async function main() {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'iradi-verify-'));
  const snapshotPath = path.join(tempDir, 'state.json');

  const server = await createIradiServer({
    dataFilePath: snapshotPath,
    clientDistPath: CLIENT_DIST,
    aiDirectorUrl: '',
    flushIntervalMs: 15_000,
    timing: {
      lobbyDisconnectGraceMs: 250,
      gameDisconnectGraceMs: 300,
      resultsDurationMs: 20_000,
      botThinkDelayMs: 0,
    },
  });

  const port = await server.start(0);
  const baseUrl = `http://127.0.0.1:${port}`;
  const sockets = [];

  try {
    // Verify /gm redirects cleanly to / AND root HTML sends Cache-Control: no-store
    const gmRes = await fetch(`${baseUrl}/gm`, { redirect: 'manual' });
    assert.equal(gmRes.status, 302, '/gm must redirect to /');
    assert.equal(gmRes.headers.get('location'), '/');

    const rootRes = await fetch(`${baseUrl}/`);
    assert.equal(rootRes.status, 200);
    const cacheHeader = (rootRes.headers.get('cache-control') ?? '').toLowerCase();
    assert.ok(cacheHeader.includes('no-store'), `Expected no-store Cache-Control on /, got: ${cacheHeader}`);

    // Browser watcher subscribed to Public Room Browser
    const browserSock = await connectSocket(baseUrl);
    sockets.push(browserSock);
    let publicRooms = [];
    browserSock.on('rooms:public_list', (list) => {
      publicRooms = list;
    });
    const subAck = await emitAck(browserSock, 'rooms:subscribe_public');
    assert.equal(subAck.ok, true);
    assert.ok(
      subAck.rooms.filter((r) => r.isFeatured).length >= 3,
      'Featured open lobbies must be seeded automatically'
    );
    assert.equal(subAck.rooms.filter((r) => !r.isFeatured).length, 0);

    // Quick Play joins featured room cleanly, promotes first human to Host, and replenishes slot on start
    const qpHost = await connectSocket(baseUrl);
    sockets.push(qpHost);
    const qpAck = await emitAck(qpHost, 'room:quick_play', {
      playerId: 'qp-tab-0001',
      nickname: 'مازن',
    });
    assert.equal(qpAck.ok, true);
    assert.equal(qpAck.roomState.hostPlayerId, 'qp-tab-0001');
    const qpGuest = await connectSocket(baseUrl);
    sockets.push(qpGuest);
    await emitAck(qpGuest, 'room:join', {
      roomCode: qpAck.roomCode,
      playerId: 'qp-tab-0002',
      nickname: 'عبير',
    });
    // Host shuffles seats, sends chat, transfers host, then leaves before cleanup
    assert.equal((await emitAck(qpHost, 'room:shuffle_seats')).ok, true);
    assert.equal((await emitAck(qpHost, 'room:chat', { text: 'أهلاً بالجميع' })).ok, true);
    assert.equal((await emitAck(qpHost, 'room:transfer_host', { targetPlayerId: 'qp-tab-0002' })).ok, true);
    assert.equal((await emitAck(qpHost, 'room:leave')).ok, true);
    assert.equal((await emitAck(qpGuest, 'room:leave')).ok, true);
    await waitForCondition(() => publicRooms.filter((r) => !r.isFeatured).length === 0);

    // ------------------------------------------------------------------
    // (a) Two independent tabs in the same room + atomic seat lock + reconnect
    // ------------------------------------------------------------------
    const tab1 = await connectSocket(baseUrl);
    const tab2 = await connectSocket(baseUrl);
    sockets.push(tab1, tab2);

    let tab1State = null;
    let tab2State = null;
    const tab2Notices = [];
    tab1.on('room:state', (s) => {
      tab1State = s;
    });
    tab2.on('room:state', (s) => {
      tab2State = s;
    });
    tab2.on('room:notice', (n) => {
      tab2Notices.push(n);
    });

    const createAck = await emitAck(tab1, 'room:create', {
      playerId: 'tab-uuid-11111111',
      nickname: 'أحمد',
      settings: {
        roomName: 'طاولة الأصدقاء',
        visibility: 'public',
        gameMode: 'single_table',
        companyCount: 1,
        fillWithBots: true,
        roundDurationMinutes: 4,
        totalRounds: 3,
        difficulty: 'balanced',
      },
    });
    assert.equal(createAck.ok, true);
    tab1State = createAck.roomState;
    const roomCode = createAck.roomCode;

    await waitForCondition(() => publicRooms.some((r) => r.roomCode === roomCode));
    assert.equal(tab1State.myRole, 'finance');

    // Tab 2 joins independently with its own playerId
    const joinAck = await emitAck(tab2, 'room:join', {
      roomCode,
      playerId: 'tab-uuid-22222222',
      nickname: 'ليلى',
    });
    assert.equal(joinAck.ok, true);
    tab2State = joinAck.roomState;
    assert.notEqual(tab2State.myPlayerId, tab1State.myPlayerId);
    assert.notEqual(tab2State.myRole, 'finance');

    // Atomic seat lock: Tab 2 cannot claim Tab 1's occupied finance seat
    const collideAck = await emitAck(tab2, 'room:claim_seat', {
      teamId: 'company-1',
      role: 'finance',
    });
    assert.equal(collideAck.ok, false, 'Occupied seat must be locked atomically');

    // Tab 2 claims procurement seat cleanly
    const claimAck = await emitAck(tab2, 'room:claim_seat', {
      teamId: 'company-1',
      role: 'procurement',
    });
    assert.equal(claimAck.ok, true);
    await waitForCondition(() => tab2State?.myRole === 'procurement');

    // ------------------------------------------------------------------
    // (b) Host leaving migrates Host cleanly to remaining human player
    // ------------------------------------------------------------------
    await emitAck(tab1, 'room:leave');
    await waitForCondition(() => tab2State?.hostPlayerId === 'tab-uuid-22222222');
    assert.ok(
      tab2Notices.some((n) => n.kind === 'host_migrated'),
      'Remaining player must receive host_migrated notice'
    );

    // ------------------------------------------------------------------
    // (c) Empty rooms vanish immediately on leave AND after disconnect grace
    // ------------------------------------------------------------------
    await emitAck(tab2, 'room:leave');
    await waitForCondition(() => publicRooms.filter((r) => !r.isFeatured).length === 0);
    assert.equal(server.sessionManager.getPublicRooms().filter((r) => !r.isFeatured).length, 0);

    // Also test abrupt socket disconnect garbage collection after lobbyDisconnectGraceMs
    const tempTab = await connectSocket(baseUrl);
    sockets.push(tempTab);
    const tempCreate = await emitAck(tempTab, 'room:create', {
      playerId: 'tab-uuid-temp3333',
      nickname: 'ماجد',
      settings: {
        roomName: 'غرفة مؤقتة',
        visibility: 'public',
        gameMode: 'single_table',
        companyCount: 1,
        fillWithBots: true,
        roundDurationMinutes: 2,
        totalRounds: 3,
        difficulty: 'easy',
      },
    });
    assert.equal(tempCreate.ok, true);
    await waitForCondition(() => publicRooms.some((r) => r.roomCode === tempCreate.roomCode));
    tempTab.disconnect();
    await waitForCondition(() => publicRooms.filter((r) => !r.isFeatured).length === 0, 3_000);

    // ------------------------------------------------------------------
    // (d) 2 Humans + 2 Smart AI Bots complete all 3 rounds + Play Again
    // ------------------------------------------------------------------
    const h1 = await connectSocket(baseUrl);
    const h2 = await connectSocket(baseUrl);
    sockets.push(h1, h2);

    let h1State = null;
    let h2State = null;
    h1.on('room:state', (s) => {
      h1State = s;
    });
    h2.on('room:state', (s) => {
      h2State = s;
    });

    const gCreate = await emitAck(h1, 'room:create', {
      playerId: 'human-1-aaaa1111',
      nickname: 'طارق',
      settings: {
        roomName: 'شركة التحدي',
        visibility: 'public',
        gameMode: 'single_table',
        companyCount: 1,
        fillWithBots: true,
        roundDurationMinutes: 4,
        totalRounds: 3,
        difficulty: 'challenge',
      },
    });
    assert.equal(gCreate.ok, true);
    h1State = gCreate.roomState;
    const gCode = gCreate.roomCode;

    const gJoin = await emitAck(h2, 'room:join', {
      roomCode: gCode,
      playerId: 'human-2-bbbb2222',
      nickname: 'مها',
    });
    assert.equal(gJoin.ok, true);
    h2State = gJoin.roomState;
    await emitAck(h2, 'room:claim_seat', { teamId: 'company-1', role: 'procurement' });
    await waitForCondition(() => h2State?.myRole === 'procurement');

    // Start game -> bots take supplyChain & salesMarketing, room leaves public browser
    const startAck = await emitAck(h1, 'room:start');
    assert.equal(startAck.ok, true);
    await waitForCondition(() => h1State?.phase === 'PLANNING' && h2State?.phase === 'PLANNING');
    await waitForCondition(() => !publicRooms.some((r) => r.roomCode === gCode));

    // Same-tab refresh recovery for h2 while game is running
    h2.disconnect();
    const h2Reconnected = await connectSocket(baseUrl);
    sockets.push(h2Reconnected);
    h2Reconnected.on('room:state', (s) => {
      h2State = s;
    });
    const recAck = await emitAck(h2Reconnected, 'room:join', {
      roomCode: gCode,
      playerId: 'human-2-bbbb2222',
      nickname: 'مها',
    });
    assert.equal(recAck.ok, true);
    assert.equal(recAck.roomState.myRole, 'procurement');

    for (let r = 1; r <= 3; r++) {
      await waitForCondition(() => h1State?.phase === 'PLANNING' && h1State?.round === r);

      // Verify Round-2 resets one-shot short-term loan drawdown to 0
      if (r === 2) {
        assert.equal(h1State.team.draft.finance.shortTermLoanDrawdownSar, 0);
      }

      // Humans patch their own departments while bots adapt automatically
      const p1 = await emitAck(h1, 'draft:patch', {
        role: 'finance',
        patch: {
          procurementBudgetCapSar: 1_100_000,
          enforceStrictCaps: true,
          ...(r === 1 ? { shortTermLoanDrawdownSar: 200_000 } : {}),
        },
      });
      assert.equal(p1.ok, true);

      const p2 = await emitAck(h2Reconnected, 'draft:patch', {
        role: 'procurement',
        patch: { economyUnits: 1_000, standardUnits: 1_000, nearshoreUnits: 800 },
      });
      assert.equal(p2.ok, true);

      // Cross-role patch must fail
      const illegal = await emitAck(h2Reconnected, 'draft:patch', {
        role: 'finance',
        patch: { enforceStrictCaps: false },
      });
      assert.equal(illegal.ok, false);

      // Both humans approve -> bots auto-approve -> round settles early into ROUND_RESULTS!
      assert.equal((await emitAck(h1, 'draft:approve', { approved: true })).ok, true);
      assert.equal((await emitAck(h2Reconnected, 'draft:approve', { approved: true })).ok, true);

      await waitForCondition(() => h1State?.phase === 'ROUND_RESULTS');
      assert.equal(h1State.team.history.length, r);
      const lastMetrics = h1State.team.history[r - 1].metrics;
      assert.ok(Number.isFinite(lastMetrics.actualProfitMarginPct));
      assert.ok(Number.isFinite(lastMetrics.wastePct));
      assert.ok(Number.isFinite(lastMetrics.spoilagePct));

      // Both humans click Ready for next round -> advances immediately
      assert.equal((await emitAck(h1, 'room:toggle_ready', { ready: true })).ok, true);
      assert.equal((await emitAck(h2Reconnected, 'room:toggle_ready', { ready: true })).ok, true);
    }

    await waitForCondition(() => h1State?.phase === 'FINAL_DEBRIEF' && h2State?.phase === 'FINAL_DEBRIEF');
    assert.equal(h1State.leaderboard.length, 1);
    assert.equal(h1State.departmentAwards.length, 4);

    // Host clicks "Play Again" -> resets cleanly back to LOBBY & re-lists public room
    const againAck = await emitAck(h1, 'room:play_again');
    assert.equal(againAck.ok, true);
    await waitForCondition(() => h1State?.phase === 'LOBBY' && h1State?.round === 1);
    await waitForCondition(() => publicRooms.some((r) => r.roomCode === gCode));

    console.log(
      JSON.stringify(
        {
          status: 'ALL_PUBLIC_MULTIPLAYER_CHECKS_PASSED',
        checks: [
            'legacy_gm_redirect',
            'cache_control_no_store_root',
            'featured_open_lobbies_and_quick_play',
            'shuffle_seats_chat_and_transfer_host',
            'two_independent_tabs_atomic_seat_lock',
            'host_migration_on_leave',
            'empty_room_gc_on_leave_and_disconnect',
            'same_tab_refresh_recovery',
            'round_2_one_shot_loan_reset',
            'two_humans_plus_two_bots_full_3_rounds_to_play_again',
          ],
        },
        null,
        2
      )
    );
  } finally {
    for (const s of sockets) {
      s.disconnect();
    }
    await server.close();
    await fs.rm(tempDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('[VERIFY] FAILED:', err);
  process.exit(1);
});
