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
const COMPANY_COUNT = 4; // 4 companies * 4 roles = 16 concurrent players across 4 competing companies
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
    aiDirectorUrl: '',
    flushIntervalMs: 15_000,
    timing: {
      lobbyDisconnectGraceMs: 250,
      gameDisconnectGraceMs: 250,
      resultsDurationMs: 20_000,
      botThinkDelayMs: 0,
    },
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
    const rootRes = await fetch(`${baseUrl}/`);
    assert.equal(rootRes.status, 200);
    const rootHtml = await rootRes.text();
    assert.ok(rootHtml.includes('IRADI'));

    const gmRes = await fetch(`${baseUrl}/gm`, { redirect: 'manual' });
    assert.equal(gmRes.status, 302, 'GET /gm should redirect to /');

    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);

    // Host creates 4-company public room
    const hostSock = await connectSocket(baseUrl);
    allSockets.push(hostSock);

    const createAck = await emitAck(hostSock, 'room:create', {
      playerId: 'stress-host-1',
      nickname: 'المضيف',
      settings: {
        roomName: 'بطولة الضغط',
        visibility: 'public',
        gameMode: 'multi_company',
        companyCount: COMPANY_COUNT,
        fillWithBots: false,
        roundDurationMinutes: 4,
        totalRounds: TOTAL_ROUNDS,
        difficulty: 'balanced',
      },
    });
    assert.equal(createAck.ok, true);
    const roomCode = createAck.roomCode;

    const players = [
      {
        teamIndex: 1,
        teamId: 'company-1',
        role: 'finance',
        playerId: 'stress-host-1',
        socket: hostSock,
        latestState: createAck.roomState,
      },
    ];

    hostSock.on('room:state', (payload) => {
      players[0].latestState = payload;
    });

    for (let t = 1; t <= COMPANY_COUNT; t++) {
      const teamId = `company-${t}`;
      for (const role of ROLES) {
        if (t === 1 && role === 'finance') continue;
        const sock = await connectSocket(baseUrl);
        allSockets.push(sock);
        const playerId = `stress-p-${t}-${role}`;
        const client = {
          teamIndex: t,
          teamId,
          role,
          playerId,
          socket: sock,
          latestState: null,
        };
        sock.on('room:state', (payload) => {
          if (payload?.myTeamId) {
            assert.equal(payload.myTeamId, teamId);
          }
          client.latestState = payload;
        });

        const joinAck = await emitAck(sock, 'room:join', {
          roomCode,
          playerId,
          nickname: `عضو_${t}_${role.slice(0, 3)}`,
        });
        assert.equal(joinAck.ok, true);
        const seatAck = await emitAck(sock, 'room:claim_seat', { teamId, role });
        assert.equal(seatAck.ok, true);
        players.push(client);
      }
    }

    assert.equal(players.length, 16);
    sampleMemory();

    const startAck = await emitAck(hostSock, 'room:start', {});
    assert.equal(startAck.ok, true);

    for (let round = 1; round <= TOTAL_ROUNDS; round++) {
      const patchPromises = players.map((client) => {
        const idx = client.teamIndex;
        let patch;
        if (client.role === 'finance') {
          patch = {
            procurementBudgetCapSar: 1_200_000,
            supplyChainBudgetCapSar: 340_000,
            salesMarketingBudgetCapSar: 200_000,
            enforceStrictCaps: true,
            creditLineDrawdownSar: round === 1 ? 200_000 : 0,
            customerCreditPolicy: idx % 2 === 0 ? 'net30' : 'cash',
          };
        } else if (client.role === 'supplyChain') {
          patch = {
            rotationPolicy: 'fefo',
            storageTier: 'climate',
            expressOceanUnits: 200,
            emergencyAirUnits: 0,
          };
        } else if (client.role === 'salesMarketing') {
          patch = {
            nominalForecastUnits: 3_400 + idx * 100,
            sellingPriceSar: 385 + idx * 3,
            performanceAdsSar: 45_000,
          };
        } else {
          patch = {
            economyUnits: 1_000,
            standardUnits: 1_500,
            nearshoreUnits: 800,
            paymentTerms: 'prepaid',
          };
        }
        return emitAck(client.socket, 'draft:patch', { role: client.role, patch });
      });

      const patchResults = await Promise.all(patchPromises);
      for (const r of patchResults) {
        assert.equal(r.ok, true);
      }

      // All 16 players approve -> server settles early automatically
      const approveResults = await Promise.all(
        players.map((client) => emitAck(client.socket, 'draft:approve', { approved: true }))
      );
      for (const r of approveResults) {
        assert.equal(r.ok, true);
      }

      await sleep(120);
      sampleMemory();

      for (const client of players) {
        assert.equal(client.latestState?.phase, 'ROUND_RESULTS');
        assert.equal(client.latestState?.team?.history?.length, round);
      }

      // All 16 players vote ready -> advances immediately
      await Promise.all(
        players.map((client) => emitAck(client.socket, 'room:toggle_ready', { ready: true }))
      );
      await sleep(80);
    }

    assert.equal(players[0].latestState?.phase, 'FINAL_DEBRIEF');
    const elapsedMs = Date.now() - startedAt;
    console.log(
      JSON.stringify(
        {
          status: 'PASS',
          elapsedMs,
          concurrentPlayers: players.length,
          companies: COMPANY_COUNT,
          roundsCompleted: TOTAL_ROUNDS,
          peakHeapMb: Number(peakHeapMb.toFixed(1)),
          peakRssMb: Number(peakRssMb.toFixed(1)),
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
