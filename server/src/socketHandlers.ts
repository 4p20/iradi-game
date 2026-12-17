import {
  ClaimSeatPayloadSchema,
  CreatePublicRoomPayloadSchema,
  DepartmentPatchPayloadSchema,
  JoinPublicRoomPayloadSchema,
  KickPlayerPayloadSchema,
  LobbyChatPayloadSchema,
  QuickPlayPayloadSchema,
  TeamEmotePayloadSchema,
  ToggleApprovalPayloadSchema,
  ToggleReadyPayloadSchema,
  TransferHostPayloadSchema,
  UpdateRoomSettingsPayloadSchema,
} from '@iradi/shared';
import type { Server, Socket } from 'socket.io';
import { SocketRateLimiter } from './rateLimiter.js';
import type { SessionManager } from './sessionManager.js';

interface SocketPlayerContext {
  roomCode: string;
  playerId: string;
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
  rateLimiter = new SocketRateLimiter(20)
): void {
  const socketContexts = new Map<string, SocketPlayerContext>();

  const syncSocketChannels = (
    socket: Socket,
    roomCode: string,
    teamId: string | null
  ): void => {
    for (const room of socket.rooms) {
      if (room.startsWith('room:') || room.startsWith('team:')) {
        void socket.leave(room);
      }
    }
    void socket.leave('lobby:browser');
    void socket.join(`room:${roomCode}`);
    if (teamId) {
      void socket.join(`team:${roomCode}:${teamId}`);
    }
  };

  const leaveAllGameChannels = (socket: Socket): void => {
    for (const room of socket.rooms) {
      if (room.startsWith('room:') || room.startsWith('team:')) {
        void socket.leave(room);
      }
    }
  };

  const broadcastRoomState = (roomCode: string): void => {
    const session = sessionManager.getSession(roomCode);
    if (!session) return;
    for (const player of session.players.values()) {
      if (!player.socketId) continue;
      const sock = io.sockets.sockets.get(player.socketId);
      if (!sock) continue;
      const expectedTeamRoom = player.teamId ? `team:${roomCode}:${player.teamId}` : null;
      for (const joined of sock.rooms) {
        if (joined.startsWith('team:') && joined !== expectedTeamRoom) {
          void sock.leave(joined);
        }
      }
      if (expectedTeamRoom && !sock.rooms.has(expectedTeamRoom)) {
        void sock.join(expectedTeamRoom);
      }
      const payload = sessionManager.buildRoomStateForPlayer(session, player.playerId);
      sock.emit('room:state', payload);
    }
  };

  const broadcastPublicList = (): void => {
    io.to('lobby:browser').emit('rooms:public_list', sessionManager.getPublicRooms());
  };

  sessionManager.setLifecycleHooks({
    onRoomChanged: (roomCode) => {
      broadcastRoomState(roomCode);
    },
    onPublicListChanged: () => {
      broadcastPublicList();
    },
    onRoomNotice: (roomCode, notice) => {
      io.to(`room:${roomCode}`).emit('room:notice', notice);
    },
    onPlayerKicked: (socketId, roomCode, reasonAr) => {
      const sock = io.sockets.sockets.get(socketId);
      if (sock) {
        socketContexts.delete(socketId);
        leaveAllGameChannels(sock);
        sock.emit('room:kicked', { roomCode, reasonAr });
      }
    },
  });

  const guardRate = (socket: Socket): boolean => rateLimiter.allow(socket.id);

  io.on('connection', (socket: Socket) => {
    socket.on('rooms:subscribe_public', (_payload?: unknown, cb?: unknown) => {
      if (!guardRate(socket)) return;
      void socket.join('lobby:browser');
      const rooms = sessionManager.getPublicRooms();
      socket.emit('rooms:public_list', rooms);
      safeAck(cb, { ok: true, rooms });
    });

    socket.on('rooms:unsubscribe_public', () => {
      void socket.leave('lobby:browser');
    });

    socket.on('room:create', (rawPayload: unknown, cb?: unknown) => {
      if (!guardRate(socket)) return;
      const parsed = CreatePublicRoomPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        safeAck(cb, { ok: false, errorAr: 'يرجى كتابة اسم اللاعب وإعدادات الجلسة بشكل صحيح.' });
        return;
      }

      const prevCtx = socketContexts.get(socket.id);
      if (prevCtx) {
        sessionManager.leaveRoom(prevCtx.roomCode, prevCtx.playerId);
        socketContexts.delete(socket.id);
      }

      const created = sessionManager.createRoom({
        playerId: parsed.data.playerId,
        nickname: parsed.data.nickname,
        settings: parsed.data.settings,
        socketId: socket.id,
      });

      socketContexts.set(socket.id, {
        roomCode: created.session.roomCode,
        playerId: created.player.playerId,
      });
      syncSocketChannels(socket, created.session.roomCode, created.player.teamId);

      const roomState = sessionManager.buildRoomStateForPlayer(
        created.session,
        created.player.playerId
      );
      safeAck(cb, { ok: true, roomCode: created.session.roomCode, roomState });
    });

    socket.on('room:join', (rawPayload: unknown, cb?: unknown) => {
      if (!guardRate(socket)) return;
      const parsed = JoinPublicRoomPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        safeAck(cb, { ok: false, errorAr: 'بيانات الدخول أو اسم اللاعب غير صالحة.' });
        return;
      }

      const prevCtx = socketContexts.get(socket.id);
      if (
        prevCtx &&
        (prevCtx.roomCode !== parsed.data.roomCode.toUpperCase() ||
          prevCtx.playerId !== parsed.data.playerId)
      ) {
        sessionManager.leaveRoom(prevCtx.roomCode, prevCtx.playerId);
        socketContexts.delete(socket.id);
      }

      const joined = sessionManager.joinRoom({
        roomCode: parsed.data.roomCode,
        playerId: parsed.data.playerId,
        nickname: parsed.data.nickname,
        socketId: socket.id,
      });

      if (!joined.ok) {
        safeAck(cb, { ok: false, errorAr: joined.errorAr });
        return;
      }

      socketContexts.set(socket.id, {
        roomCode: joined.session.roomCode,
        playerId: joined.player.playerId,
      });
      syncSocketChannels(socket, joined.session.roomCode, joined.player.teamId);

      const roomState = sessionManager.buildRoomStateForPlayer(
        joined.session,
        joined.player.playerId
      );
      safeAck(cb, { ok: true, roomCode: joined.session.roomCode, roomState });
    });

    socket.on('room:quick_play', (rawPayload: unknown, cb?: unknown) => {
      if (!guardRate(socket)) return;
      const parsed = QuickPlayPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        safeAck(cb, { ok: false, errorAr: 'يرجى كتابة اسم لاعب صحيح (حرفان على الأقل).' });
        return;
      }

      const prevCtx = socketContexts.get(socket.id);
      if (prevCtx) {
        sessionManager.leaveRoom(prevCtx.roomCode, prevCtx.playerId);
        socketContexts.delete(socket.id);
      }

      const res = sessionManager.quickPlay({
        playerId: parsed.data.playerId,
        nickname: parsed.data.nickname,
        socketId: socket.id,
      });

      socketContexts.set(socket.id, {
        roomCode: res.session.roomCode,
        playerId: res.player.playerId,
      });
      syncSocketChannels(socket, res.session.roomCode, res.player.teamId);

      const roomState = sessionManager.buildRoomStateForPlayer(
        res.session,
        res.player.playerId
      );
      safeAck(cb, { ok: true, roomCode: res.session.roomCode, roomState });
    });

    socket.on('room:claim_seat', (rawPayload: unknown, cb?: unknown) => {
      if (!guardRate(socket)) return;
      const ctx = socketContexts.get(socket.id);
      if (!ctx) {
        safeAck(cb, { ok: false, errorAr: 'يجب الانضمام إلى جلسة أولاً.' });
        return;
      }
      const parsed = ClaimSeatPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        safeAck(cb, { ok: false, errorAr: 'المقعد المطلوب غير صالح.' });
        return;
      }

      const res = sessionManager.claimSeat(
        ctx.roomCode,
        ctx.playerId,
        parsed.data.teamId,
        parsed.data.role
      );
      if (!res.ok) {
        safeAck(cb, { ok: false, errorAr: res.errorAr });
        return;
      }

      syncSocketChannels(socket, res.session.roomCode, res.player.teamId);
      safeAck(cb, { ok: true });
    });

    socket.on('room:update_settings', (rawPayload: unknown, cb?: unknown) => {
      if (!guardRate(socket)) return;
      const ctx = socketContexts.get(socket.id);
      if (!ctx) {
        safeAck(cb, { ok: false, errorAr: 'جلسة غير صالحة.' });
        return;
      }
      const parsed = UpdateRoomSettingsPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        safeAck(cb, { ok: false, errorAr: 'إعدادات الجلسة غير صالحة.' });
        return;
      }
      const res = sessionManager.updateSettings(
        ctx.roomCode,
        ctx.playerId,
        parsed.data.settings
      );
      if (!res.ok) {
        safeAck(cb, { ok: false, errorAr: res.errorAr });
        return;
      }
      safeAck(cb, { ok: true });
    });

    socket.on('room:toggle_ready', (rawPayload: unknown, cb?: unknown) => {
      if (!guardRate(socket)) return;
      const ctx = socketContexts.get(socket.id);
      if (!ctx) {
        safeAck(cb, { ok: false, errorAr: 'جلسة غير صالحة.' });
        return;
      }
      const parsed = ToggleReadyPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        safeAck(cb, { ok: false, errorAr: 'طلب الجاهزية غير صالح.' });
        return;
      }
      const res = sessionManager.setReady(ctx.roomCode, ctx.playerId, parsed.data.ready);
      if (!res.ok) {
        safeAck(cb, { ok: false, errorAr: res.errorAr });
        return;
      }
      safeAck(cb, { ok: true });
    });

    socket.on('room:kick', (rawPayload: unknown, cb?: unknown) => {
      if (!guardRate(socket)) return;
      const ctx = socketContexts.get(socket.id);
      if (!ctx) {
        safeAck(cb, { ok: false, errorAr: 'جلسة غير صالحة.' });
        return;
      }
      const parsed = KickPlayerPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        safeAck(cb, { ok: false, errorAr: 'معرّف اللاعب غير صالح.' });
        return;
      }
      const res = sessionManager.kickPlayer(
        ctx.roomCode,
        ctx.playerId,
        parsed.data.targetPlayerId
      );
      if (!res.ok) {
        safeAck(cb, { ok: false, errorAr: res.errorAr });
        return;
      }
      safeAck(cb, { ok: true });
    });

    socket.on('room:shuffle_seats', (_rawPayload?: unknown, cb?: unknown) => {
      if (!guardRate(socket)) return;
      const ctx = socketContexts.get(socket.id);
      if (!ctx) {
        safeAck(cb, { ok: false, errorAr: 'جلسة غير صالحة.' });
        return;
      }
      const res = sessionManager.shuffleSeats(ctx.roomCode, ctx.playerId);
      if (!res.ok) {
        safeAck(cb, { ok: false, errorAr: res.errorAr });
        return;
      }
      safeAck(cb, { ok: true });
    });

    socket.on('room:transfer_host', (rawPayload: unknown, cb?: unknown) => {
      if (!guardRate(socket)) return;
      const ctx = socketContexts.get(socket.id);
      if (!ctx) {
        safeAck(cb, { ok: false, errorAr: 'جلسة غير صالحة.' });
        return;
      }
      const parsed = TransferHostPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        safeAck(cb, { ok: false, errorAr: 'معرّف اللاعب المستهدف غير صالح.' });
        return;
      }
      const res = sessionManager.transferHost(
        ctx.roomCode,
        ctx.playerId,
        parsed.data.targetPlayerId
      );
      if (!res.ok) {
        safeAck(cb, { ok: false, errorAr: res.errorAr });
        return;
      }
      safeAck(cb, { ok: true });
    });

    socket.on('room:chat', (rawPayload: unknown, cb?: unknown) => {
      if (!guardRate(socket)) return;
      const ctx = socketContexts.get(socket.id);
      if (!ctx) {
        safeAck(cb, { ok: false, errorAr: 'يجب الانضمام إلى جلسة أولاً.' });
        return;
      }
      const parsed = LobbyChatPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        safeAck(cb, { ok: false, errorAr: 'الرسالة قصيرة جداً أو تتجاوز الحد المسموح.' });
        return;
      }
      const res = sessionManager.addChatMessage(ctx.roomCode, ctx.playerId, parsed.data.text);
      if (!res.ok) {
        safeAck(cb, { ok: false, errorAr: res.errorAr });
        return;
      }
      safeAck(cb, { ok: true });
    });

    socket.on('room:start', (_rawPayload?: unknown, cb?: unknown) => {
      if (!guardRate(socket)) return;
      const ctx = socketContexts.get(socket.id);
      if (!ctx) {
        safeAck(cb, { ok: false, errorAr: 'جلسة غير صالحة.' });
        return;
      }
      const res = sessionManager.startGame(ctx.roomCode, ctx.playerId);
      if (!res.ok) {
        safeAck(cb, { ok: false, errorAr: res.errorAr });
        return;
      }
      safeAck(cb, { ok: true });
    });

    socket.on('room:play_again', (_rawPayload?: unknown, cb?: unknown) => {
      if (!guardRate(socket)) return;
      const ctx = socketContexts.get(socket.id);
      if (!ctx) {
        safeAck(cb, { ok: false, errorAr: 'جلسة غير صالحة.' });
        return;
      }
      const res = sessionManager.playAgain(ctx.roomCode, ctx.playerId);
      if (!res.ok) {
        safeAck(cb, { ok: false, errorAr: res.errorAr });
        return;
      }
      safeAck(cb, { ok: true });
    });

    socket.on('room:leave', (_rawPayload?: unknown, cb?: unknown) => {
      const ctx = socketContexts.get(socket.id);
      if (ctx) {
        socketContexts.delete(socket.id);
        leaveAllGameChannels(socket);
        sessionManager.leaveRoom(ctx.roomCode, ctx.playerId);
      }
      safeAck(cb, { ok: true });
    });

    socket.on('draft:patch', (rawPayload: unknown, cb?: unknown) => {
      if (!guardRate(socket)) return;
      const ctx = socketContexts.get(socket.id);
      if (!ctx) {
        safeAck(cb, { ok: false, errorAr: 'يجب الانضمام إلى جلسة أولاً.' });
        return;
      }

      const parsed = DepartmentPatchPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        safeAck(cb, { ok: false, errorAr: 'قيم المدخلات غير صالحة.' });
        return;
      }

      const res = sessionManager.applyDepartmentPatch(
        ctx.roomCode,
        ctx.playerId,
        parsed.data.role,
        parsed.data.patch as Record<string, unknown>
      );
      if (!res.ok) {
        safeAck(cb, { ok: false, errorAr: res.errorAr });
        return;
      }
      safeAck(cb, { ok: true, changed: res.changed });
    });

    socket.on('draft:approve', (rawPayload: unknown, cb?: unknown) => {
      if (!guardRate(socket)) return;
      const ctx = socketContexts.get(socket.id);
      if (!ctx) {
        safeAck(cb, { ok: false, errorAr: 'يجب الانضمام إلى جلسة أولاً.' });
        return;
      }

      const parsed = ToggleApprovalPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        safeAck(cb, { ok: false, errorAr: 'طلب الختم غير صالح.' });
        return;
      }

      const res = sessionManager.setApproval(ctx.roomCode, ctx.playerId, parsed.data.approved);
      if (!res.ok) {
        safeAck(cb, {
          ok: false,
          errorAr: res.errorAr,
          blockingErrors: res.blockingErrors ?? [],
        });
        return;
      }
      safeAck(cb, { ok: true });
    });

    socket.on('team:emote', (rawPayload: unknown) => {
      if (!guardRate(socket)) return;
      const ctx = socketContexts.get(socket.id);
      if (!ctx) return;
      const session = sessionManager.getSession(ctx.roomCode);
      const player = session?.players.get(ctx.playerId);
      if (!session || !player || !player.teamId || !player.role) return;

      const parsed = TeamEmotePayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return;

      io.to(`team:${session.roomCode}:${player.teamId}`).emit('team:emote', {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        role: player.role,
        nickname: player.nickname,
        kind: parsed.data.kind,
        textAr: parsed.data.textAr?.trim() ?? '',
        timestamp: Date.now(),
      });
    });

    socket.on('disconnect', () => {
      rateLimiter.remove(socket.id);
      socketContexts.delete(socket.id);
      sessionManager.handleDisconnect(socket.id);
    });
  });
}
