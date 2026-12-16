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

const ROLES = ['finance', 'supplyChain', 'salesMarketing', 'procurement'];
const TEAM_COUNT = 10; // 10 teams * 4 roles = 40 concurrent player sockets
const TOTAL_ROUNDS = 6;

function emitAck(socket, event, payload) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timeout waiting for ack on ${event}`));
    }, 10_000);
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
      reject(new Error('Socket connection timeout'));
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

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  const startedAt = Date.now();
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'iradi-stress-'));
  const snapshotPath = path.join(tempDir, 'state.json');

  const server = await createIradiServer({
    dataFilePath: snapshotPath,
    clientDistPath: CLIENT_DIST,
    aiDirectorUrl: '', // Exercise built-in deterministic fallback director
    flushIntervalMs: 15_000,
  });

  const port = await server.start(0);
  const baseUrl = `http://127.0.0.1:${port}`;
  console.log(`[STRESS] Production server started on ${baseUrl}`);

  const allSockets = [];
  let peakHeapMb = 0;
  let peakRssMb = 0;
  const sampleMemory = () => {
    const mem = process.memoryUsage();
    peakHeapMb = Math.max(peakHeapMb, mem.heapUsed / (1024 * 1024));
    peakRssMb = Math.max(peakRssMb, mem.rss / (1024 * 1024));
  };

  try {
    // 1. Verify single-port HTTP production serving
    const rootRes = await fetch(`${baseUrl}/`);
    assert.equal(rootRes.status, 200, 'GET / should return 200');
    const rootHtml = await rootRes.text();
    assert.ok(rootHtml.includes('IRADI'), 'GET / should serve built IRADI index.html');

    const gmRes = await fetch(`${baseUrl}/gm`);
    assert.equal(gmRes.status, 200, 'GET /gm should return 200 via SPA fallback');

    const manifestRes = await fetch(`${baseUrl}/manifest.webmanifest`);
    assert.equal(manifestRes.status, 200, 'GET /manifest.webmanifest should return 200');
    const manifestJson = await manifestRes.json();
    assert.equal(manifestJson.dir, 'rtl');

    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200, 'GET /api/health should return 200');
    const healthJson = await healthRes.json();
    assert.equal(healthJson.ok, true);

    // 2. Connect GM socket + 40 concurrent player sockets
    const gmSocket = await connectSocket(baseUrl);
    allSockets.push(gmSocket);

    let gmStateCount = 0;
    let latestGmState = null;
    gmSocket.on('gm:state', (payload) => {
      gmStateCount += 1;
      latestGmState = payload;
    });

    const roomAck = await emitAck(gmSocket, 'gm:create_room', {
      pin: '4321',
      roomCode: 'STRESS',
    });
    assert.equal(roomAck.ok, true, 'gm:create_room should succeed');
    const roomCode = roomAck.roomCode;

    const playerClients = [];
    let crossTeamLeaks = 0;
    let totalPatchesSent = 0;
    let totalApprovalsSent = 0;

    for (let t = 1; t <= TEAM_COUNT; t++) {
      const teamId = `team-${t}`;
      const teamName = `شركة الاختبار ${t}`;
      for (const role of ROLES) {
        const sock = await connectSocket(baseUrl);
        allSockets.push(sock);

        const client = {
          teamIndex: t,
          teamId,
          role,
          socket: sock,
          latestState: null,
        };

        sock.on('team:state', (payload) => {
          if (payload?.team?.teamId !== teamId) {
            crossTeamLeaks += 1;
          }
          client.latestState = payload;
        });

        const joinAck = await emitAck(sock, 'player:join', {
          roomCode,
          teamId,
          teamName,
          role,
        });
        assert.equal(joinAck.ok, true, `Join failed for ${teamId}:${role}`);
        playerClients.push(client);
      }
    }

    assert.equal(playerClients.length, 40, 'Expected 40 player sockets');
    assert.equal(allSockets.length, 41, 'Expected 41 total sockets (40 players + 1 GM)');
    sampleMemory();

    // 3. Verify strict role isolation over live WebSocket
    const procClient = playerClients.find((c) => c.role === 'procurement');
    const crossRoleAttempt = await emitAck(procClient.socket, 'draft:patch', {
      role: 'finance',
      patch: { enforceStrictCaps: false },
    });
    assert.equal(crossRoleAttempt.ok, false, 'Cross-role patch must be rejected by server');

    // 4. Start game & run all 6 rounds under rapid concurrent updates
    const startAck = await emitAck(gmSocket, 'gm:start_game', { roomCode, pin: '4321' });
    assert.equal(startAck.ok, true, 'gm:start_game should succeed');

    for (let round = 1; round <= TOTAL_ROUNDS; round++) {
      // Rapid burst of 3 patches per socket (120 patches per round across 40 sockets)
      const patchPromises = [];
      for (const client of playerClients) {
        const idx = client.teamIndex;
        for (let step = 0; step < 3; step++) {
          let patch;
          if (client.role === 'finance') {
            patch = {
              procurementBudgetCapSar: 1_100_000 + step * 50_000,
              supplyChainBudgetCapSar: 320_000 + step * 10_000,
              salesMarketingBudgetCapSar: 200_000,
              enforceStrictCaps: true,
              creditLineDrawdownSar: step === 2 && round === 1 ? 200_000 : 0,
              customerCreditPolicy: idx % 2 === 0 ? 'net30' : 'cash',
              hedgingEnabled: idx % 3 === 0,
            };
          } else if (client.role === 'supplyChain') {
            patch = {
              rotationPolicy: idx % 2 === 0 ? 'fefo' : 'standard',
              storageTier: idx % 2 === 0 ? 'climate' : 'economy',
              expressOceanUnits: step * 200,
              emergencyAirUnits: 0,
              customsTier: idx % 3 === 0 ? 'vip' : 'standard',
              enable3plOverflow: true,
              packagingQcEnabled: true,
            };
          } else if (client.role === 'salesMarketing') {
            patch = {
              nominalForecastUnits: 3_200 + idx * 100 + step * 50,
              sellingPriceSar: 375 + idx * 4,
              promoDiscountPct: 0.03,
              b2bSharePct: 0.4,
              performanceAdsSar: 40_000 + step * 5_000,
              brandBuildingSar: 20_000,
              emergencyClearance: false,
            };
          } else {
            patch = {
              economyUnits: 1_000,
              standardUnits: 1_500 + step * 100,
              nearshoreUnits: 800,
              paymentTerms: round % 2 === 0 ? 'net60' : 'prepaid',
              contractType: 'spot',
              preShipmentInspection: true,
              incoterms: idx % 2 === 0 ? 'CIF' : 'FOB',
            };
          }
          totalPatchesSent += 1;
          patchPromises.push(
            emitAck(client.socket, 'draft:patch', { role: client.role, patch })
          );
        }
      }

      const patchResults = await Promise.all(patchPromises);
      for (const res of patchResults) {
        assert.equal(res.ok, true, `Patch failed in round ${round}: ${JSON.stringify(res)}`);
      }

      // All 40 sockets approve
      const approvePromises = playerClients.map((client) => {
        totalApprovalsSent += 1;
        return emitAck(client.socket, 'draft:approve', { approved: true });
      });
      const approveResults = await Promise.all(approvePromises);
      for (const res of approveResults) {
        assert.equal(res.ok, true, `Approval failed in round ${round}: ${JSON.stringify(res)}`);
      }

      // GM settles round
      const settleAck = await emitAck(gmSocket, 'gm:settle_round', { roomCode, pin: '4321' });
      assert.equal(settleAck.ok, true, `Settle failed in round ${round}`);
      await sleep(80);
      sampleMemory();

      // Verify every team received round results with finite metrics
      for (const client of playerClients) {
        assert.ok(client.latestState, `Missing team:state for ${client.teamId}:${client.role}`);
        const history = client.latestState.team.history;
        assert.equal(history.length, round, `Expected ${round} settled rounds in history`);
        const latest = history[history.length - 1];
        assert.ok(Number.isFinite(latest.metrics.actualProfitMarginPct));
        assert.ok(Number.isFinite(latest.metrics.wastePct));
        assert.ok(Number.isFinite(latest.metrics.spoilagePct));
        assert.ok(Number.isFinite(latest.financials.endingCashSar));
      }

      // GM advances to next round (or FINAL_DEBRIEF after round 6)
      const nextAck = await emitAck(gmSocket, 'gm:next_round', { roomCode, pin: '4321' });
      assert.equal(nextAck.ok, true, `Next round failed after round ${round}`);
      await sleep(60);
    }

    // 5. Verify FINAL_DEBRIEF, Leaderboard, Awards, and Atomic Snapshot on disk
    await sleep(150);
    assert.ok(latestGmState, 'GM should have received gm:state');
    assert.equal(latestGmState.phase, 'FINAL_DEBRIEF', 'Game should reach FINAL_DEBRIEF after Round 6');
    assert.equal(latestGmState.leaderboard.length, TEAM_COUNT, 'Leaderboard should rank all 10 teams');
    assert.equal(latestGmState.departmentAwards.length, 4, 'Should compute all 4 department awards');
    assert.equal(crossTeamLeaks, 0, 'Cross-team state leaks must be 0');

    await server.storage.flushNow();
    const rawSnap = await fs.readFile(snapshotPath, 'utf8');
    const parsedSnap = JSON.parse(rawSnap);
    assert.equal(parsedSnap.version, 1);
    assert.equal(parsedSnap.sessions.length, 1);

    const elapsedMs = Date.now() - startedAt;
    console.log(
      JSON.stringify(
        {
          status: 'PASS',
          elapsedMs,
          concurrentSockets: allSockets.length,
          teams: TEAM_COUNT,
          roundsCompleted: TOTAL_ROUNDS,
          totalPatchesSent,
          totalApprovalsSent,
          gmBroadcastsReceived: gmStateCount,
          crossTeamLeaks,
          peakHeapMb: Number(peakHeapMb.toFixed(1)),
          peakRssMb: Number(peakRssMb.toFixed(1)),
          topTeam: latestGmState.leaderboard[0]?.teamName,
          topScore: latestGmState.leaderboard[0]?.score,
        },
        null,
        2
      )
    );
  } finally {
    for (const sock of allSockets) {
      sock.disconnect();
    }
    await server.close();
    await fs.rm(tempDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('[STRESS] FAILED:', err);
  process.exit(1);
});
