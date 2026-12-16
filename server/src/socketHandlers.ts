import {
  CreateRoomPayloadSchema,
  DEPARTMENT_ORDER,
  DepartmentPatchPayloadSchema,
  GmAuthPayloadSchema,
  GmRoomActionPayloadSchema,
  GmSpawnSoloTestPayloadSchema,
  GmUpdateAiUrlPayloadSchema,
  JoinRoomPayloadSchema,
  ToggleApprovalPayloadSchema,
} from '@iradi/shared';
import type { DepartmentRole } from '@iradi/shared';
import type { Server, Socket } from 'socket.io';
import { SocketRateLimiter } from './rateLimiter.js';
import type { SessionManager } from './sessionManager.js';

interface SocketAuthContext {
  kind: 'player' | 'gm';
  roomCode: string;
  teamId?: string;
  role?: DepartmentRole;
}

type AckCallback = (res: Record<string, unknown>) => void;

function safeAck(cb: unknown, payload: Record<string, unknown>): void {
  if (typeof cb === 'function') {
    (cb as AckCallback)(payload);
  }
}

export function registerSocketHandlers(
  io: Server,
  sessionManager: SessionManager,
  rateLimiter = new SocketRateLimiter(15)
): void {
  const socketContexts = new Map<string, SocketAuthContext>();

  // Throttle GM room broadcasts to max 1 update/second per room
  const gmThrottleState = new Map<
    string,
    { lastEmitAt: number; timer: NodeJS.Timeout | null }
  >();

  const emitGmNow = (roomCode: string): void => {
    const session = sessionManager.getSession(roomCode);
    if (!session) return;
    const payload = sessionManager.buildGmPayload(session, io.engine.clientsCount);
    io.to(`gm:${roomCode}`).emit('gm:state', payload);
  };

  const scheduleGmBroadcast = (roomCode: string, immediate = false): void => {
    let entry = gmThrottleState.get(roomCode);
    if (!entry) {
      entry = { lastEmitAt: 0, timer: null };
      gmThrottleState.set(roomCode, entry);
    }

    const now = Date.now();
    const elapsed = now - entry.lastEmitAt;

    if (immediate || elapsed >= 1_000) {
      if (entry.timer) {
        clearTimeout(entry.timer);
        entry.timer = null;
      }
      entry.lastEmitAt = now;
      emitGmNow(roomCode);
      return;
    }

    if (!entry.timer) {
      const waitMs = 1_000 - elapsed;
      entry.timer = setTimeout(() => {
        const current = gmThrottleState.get(roomCode);
        if (current) {
          current.timer = null;
          current.lastEmitAt = Date.now();
        }
        emitGmNow(roomCode);
      }, waitMs);
      entry.timer.unref();
    }
  };

  const emitTeamState = (roomCode: string, teamId: string): void => {
    const session = sessionManager.getSession(roomCode);
    if (!session) return;
    const payload = sessionManager.buildTeamPayload(session, teamId);
    if (!payload) return;
    io.to(`team:${roomCode}:${teamId}`).emit('team:state', payload);
  };

  const emitAllTeamsInRoom = (roomCode: string): void => {
    const session = sessionManager.getSession(roomCode);
    if (!session) return;
    for (const teamId of Object.keys(session.teams)) {
      emitTeamState(roomCode, teamId);
    }
  };

  const guardRate = (socket: Socket): boolean => {
    return rateLimiter.allow(socket.id);
  };

  io.on('connection', (socket: Socket) => {
    socket.on('gm:create_room', (rawPayload: unknown, cb?: unknown) => {
      if (!guardRate(socket)) return;
      const parsed = CreateRoomPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        safeAck(cb, { ok: false, errorAr: 'بيانات إنشاء الغرفة غير صالحة.' });
        return;
      }
      try {
        const session = sessionManager.createRoom(parsed.data.pin, parsed.data.roomCode);
        void socket.join(`gm:${session.roomCode}`);
        socketContexts.set(socket.id, { kind: 'gm', roomCode: session.roomCode });
        const gmState = sessionManager.buildGmPayload(session, io.engine.clientsCount);
        safeAck(cb, { ok: true, roomCode: session.roomCode, gmState });
        scheduleGmBroadcast(session.roomCode, true);
      } catch (err) {
        safeAck(cb, { ok: false, errorAr: (err as Error).message });
      }
    });

    socket.on('gm:auth', (rawPayload: unknown, cb?: unknown) => {
      if (!guardRate(socket)) return;
      const parsed = GmAuthPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        safeAck(cb, { ok: false, errorAr: 'رمز الغرفة أو الرقم السري غير صالح.' });
        return;
      }
      const session = sessionManager.verifyGmPin(parsed.data.roomCode, parsed.data.pin);
      if (!session) {
        safeAck(cb, { ok: false, errorAr: 'رمز الغرفة أو الرقم السري غير صحيح.' });
        return;
      }
      void socket.join(`gm:${session.roomCode}`);
      socketContexts.set(socket.id, { kind: 'gm', roomCode: session.roomCode });
      const gmState = sessionManager.buildGmPayload(session, io.engine.clientsCount);
      safeAck(cb, { ok: true, gmState });
    });

    socket.on('gm:update_ai_url', (rawPayload: unknown, cb?: unknown) => {
      if (!guardRate(socket)) return;
      const parsed = GmUpdateAiUrlPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        safeAck(cb, { ok: false, errorAr: 'المدخلات غير صالحة.' });
        return;
      }
      const session = sessionManager.verifyGmPin(parsed.data.roomCode, parsed.data.pin);
      if (!session) {
        safeAck(cb, { ok: false, errorAr: 'غير مصرح.' });
        return;
      }
      sessionManager.updateAiDirectorUrl(session.roomCode, parsed.data.aiDirectorUrl);
      const gmState = sessionManager.buildGmPayload(session, io.engine.clientsCount);
      safeAck(cb, { ok: true, gmState });
      scheduleGmBroadcast(session.roomCode, true);
    });

    socket.on('gm:test_ai_connection', async (rawPayload: unknown, cb?: unknown) => {
      if (!guardRate(socket)) return;
      const parsed = GmRoomActionPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        safeAck(cb, { ok: false, errorAr: 'المدخلات غير صالحة.' });
        return;
      }
      const session = sessionManager.verifyGmPin(parsed.data.roomCode, parsed.data.pin);
      if (!session) {
        safeAck(cb, { ok: false, errorAr: 'غير مصرح.' });
        return;
      }
      const result = await sessionManager.checkAiConnection(session.roomCode);
      const gmState = sessionManager.buildGmPayload(session, io.engine.clientsCount);
      safeAck(cb, { ok: true, result, gmState });
      scheduleGmBroadcast(session.roomCode, true);
    });

    socket.on('gm:spawn_solo_test', (rawPayload: unknown, cb?: unknown) => {
      if (!guardRate(socket)) return;
      const parsed = GmSpawnSoloTestPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        safeAck(cb, { ok: false, errorAr: 'بيانات الاختبار غير صالحة.' });
        return;
      }
      const session = sessionManager.verifyGmPin(parsed.data.roomCode, parsed.data.pin);
      if (!session) {
        safeAck(cb, { ok: false, errorAr: 'غير مصرح.' });
        return;
      }
      const spawned = sessionManager.spawnSoloTestTeam(session.roomCode, parsed.data.teamName);
      safeAck(cb, {
        ok: true,
        roomCode: session.roomCode,
        teamId: spawned.teamId,
        teamName: spawned.teamName,
        roleTokens: spawned.roleTokens,
      });
      scheduleGmBroadcast(session.roomCode, true);
    });

    socket.on('gm:start_game', (rawPayload: unknown, cb?: unknown) => {
      if (!guardRate(socket)) return;
      const parsed = GmRoomActionPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        safeAck(cb, { ok: false, errorAr: 'المدخلات غير صالحة.' });
        return;
      }
      const session = sessionManager.verifyGmPin(parsed.data.roomCode, parsed.data.pin);
      if (!session) {
        safeAck(cb, { ok: false, errorAr: 'غير مصرح.' });
        return;
      }
      sessionManager.startGame(session.roomCode);
      emitAllTeamsInRoom(session.roomCode);
      scheduleGmBroadcast(session.roomCode, true);
      safeAck(cb, { ok: true });
    });

    socket.on('gm:settle_round', async (rawPayload: unknown, cb?: unknown) => {
      if (!guardRate(socket)) return;
      const parsed = GmRoomActionPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        safeAck(cb, { ok: false, errorAr: 'المدخلات غير صالحة.' });
        return;
      }
      const session = sessionManager.verifyGmPin(parsed.data.roomCode, parsed.data.pin);
      if (!session) {
        safeAck(cb, { ok: false, errorAr: 'غير مصرح.' });
        return;
      }
      await sessionManager.settleCurrentRound(session.roomCode, () => {
        emitAllTeamsInRoom(session.roomCode);
        scheduleGmBroadcast(session.roomCode, true);
      });
      emitAllTeamsInRoom(session.roomCode);
      scheduleGmBroadcast(session.roomCode, true);
      safeAck(cb, { ok: true });
    });

    socket.on('gm:next_round', (rawPayload: unknown, cb?: unknown) => {
      if (!guardRate(socket)) return;
      const parsed = GmRoomActionPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        safeAck(cb, { ok: false, errorAr: 'المدخلات غير صالحة.' });
        return;
      }
      const session = sessionManager.verifyGmPin(parsed.data.roomCode, parsed.data.pin);
      if (!session) {
        safeAck(cb, { ok: false, errorAr: 'غير مصرح.' });
        return;
      }
      sessionManager.advanceFromResults(session.roomCode);
      emitAllTeamsInRoom(session.roomCode);
      scheduleGmBroadcast(session.roomCode, true);
      safeAck(cb, { ok: true });
    });

    socket.on('player:join', (rawPayload: unknown, cb?: unknown) => {
      if (!guardRate(socket)) return;
      const parsed = JoinRoomPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        safeAck(cb, { ok: false, errorAr: 'بيانات الانضمام غير مكتملة أو غير صالحة.' });
        return;
      }

      const joined = sessionManager.joinTeam({
        roomCode: parsed.data.roomCode,
        teamId: parsed.data.teamId,
        teamName: parsed.data.teamName,
        role: parsed.data.role,
        playerToken: parsed.data.playerToken,
        socketId: socket.id,
      });

      if (!joined.ok) {
        safeAck(cb, { ok: false, errorAr: joined.errorAr });
        return;
      }

      // Leave previous team rooms if re-joining on same socket
      for (const existingRoom of socket.rooms) {
        if (existingRoom.startsWith('team:')) {
          void socket.leave(existingRoom);
        }
      }

      const roomKey = `team:${joined.session.roomCode}:${joined.team.state.teamId}`;
      void socket.join(roomKey);

      socketContexts.set(socket.id, {
        kind: 'player',
        roomCode: joined.session.roomCode,
        teamId: joined.team.state.teamId,
        role: joined.seat.role,
      });

      const teamPayload = sessionManager.buildTeamPayload(
        joined.session,
        joined.team.state.teamId
      );

      safeAck(cb, {
        ok: true,
        roomCode: joined.session.roomCode,
        teamId: joined.team.state.teamId,
        role: joined.seat.role,
        playerToken: joined.seat.playerToken,
        teamState: teamPayload,
      });

      emitTeamState(joined.session.roomCode, joined.team.state.teamId);
      scheduleGmBroadcast(joined.session.roomCode);
    });

    socket.on('solo:switch_role', (rawPayload: unknown, cb?: unknown) => {
      if (!guardRate(socket)) return;
      const ctx = socketContexts.get(socket.id);
      if (!ctx || ctx.kind !== 'player' || !ctx.teamId) {
        safeAck(cb, { ok: false, errorAr: 'جلسة غير صالحة.' });
        return;
      }
      const roleCandidate = (rawPayload as { role?: unknown })?.role;
      if (
        typeof roleCandidate !== 'string' ||
        !DEPARTMENT_ORDER.includes(roleCandidate as DepartmentRole)
      ) {
        safeAck(cb, { ok: false, errorAr: 'القسم غير صالح.' });
        return;
      }
      const res = sessionManager.switchSoloRole(
        ctx.roomCode,
        ctx.teamId,
        socket.id,
        roleCandidate as DepartmentRole
      );
      if (!res.ok) {
        safeAck(cb, { ok: false, errorAr: res.errorAr });
        return;
      }
      ctx.role = res.seat.role;
      safeAck(cb, { ok: true, role: res.seat.role, playerToken: res.seat.playerToken });
      emitTeamState(ctx.roomCode, ctx.teamId);
      scheduleGmBroadcast(ctx.roomCode);
    });

    socket.on('draft:patch', (rawPayload: unknown, cb?: unknown) => {
      if (!guardRate(socket)) return;
      const ctx = socketContexts.get(socket.id);
      if (!ctx || ctx.kind !== 'player' || !ctx.teamId || !ctx.role) {
        safeAck(cb, { ok: false, errorAr: 'يجب الانضمام إلى فريق أولاً.' });
        return;
      }

      const parsed = DepartmentPatchPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        safeAck(cb, { ok: false, errorAr: 'قيم المدخلات غير صالحة.' });
        return;
      }

      // Strict Role Isolation: reject patches attempting to target another department
      if (parsed.data.role !== ctx.role) {
        safeAck(cb, {
          ok: false,
          errorAr: 'غير مصرح بتعديل قرارات قسم آخر.',
        });
        return;
      }

      const res = sessionManager.applyDepartmentPatch(
        ctx.roomCode,
        ctx.teamId,
        ctx.role,
        parsed.data.patch as Record<string, unknown>
      );

      if (!res.ok) {
        safeAck(cb, { ok: false, errorAr: res.errorAr });
        return;
      }

      safeAck(cb, { ok: true, changed: res.changed });
      if (res.changed) {
        emitTeamState(ctx.roomCode, ctx.teamId);
        scheduleGmBroadcast(ctx.roomCode);
      }
    });

    socket.on('draft:approve', (rawPayload: unknown, cb?: unknown) => {
      if (!guardRate(socket)) return;
      const ctx = socketContexts.get(socket.id);
      if (!ctx || ctx.kind !== 'player' || !ctx.teamId || !ctx.role) {
        safeAck(cb, { ok: false, errorAr: 'يجب الانضمام إلى فريق أولاً.' });
        return;
      }

      const parsed = ToggleApprovalPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        safeAck(cb, { ok: false, errorAr: 'طلب الاعتماد غير صالح.' });
        return;
      }

      const res = sessionManager.setApproval(
        ctx.roomCode,
        ctx.teamId,
        ctx.role,
        parsed.data.approved
      );
      if (!res.ok) {
        safeAck(cb, {
          ok: false,
          errorAr: res.errorAr,
          blockingErrors: res.blockingErrors ?? [],
        });
        return;
      }

      safeAck(cb, { ok: true });
      emitTeamState(ctx.roomCode, ctx.teamId);
      scheduleGmBroadcast(ctx.roomCode);
    });

    socket.on('disconnect', () => {
      rateLimiter.remove(socket.id);
      socketContexts.delete(socket.id);
      const affected = sessionManager.disconnectSocket(socket.id);
      for (const item of affected) {
        emitTeamState(item.roomCode, item.teamId);
        scheduleGmBroadcast(item.roomCode);
      }
    });
  });
}
