import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  type DepartmentRole,
  type DraftPreviewResult,
  type PublicRoomListing,
  type RoomNoticeEvent,
  type RoomSettings,
  type RoomStatePayload,
  type TableEmoteEvent,
  type TableEmoteKind,
  type TeamDraft,
  evaluateDraftPreview,
} from '@iradi/shared';
import { io, type Socket } from 'socket.io-client';
import {
  clearTabRoomCode,
  getOrCreateTabPlayerId,
  loadTabNickname,
  loadTabRoomCode,
  saveTabNickname,
  saveTabRoomCode,
} from '../lib/tabSession';

export function useIradiSocket() {
  const socketRef = useRef<Socket | null>(null);
  const playerIdRef = useRef<string>(getOrCreateTabPlayerId());
  const patchTimerRef = useRef<number | null>(null);
  const pendingPatchRef = useRef<Record<string, unknown>>({});
  const lastSeenToastIdRef = useRef<string | null>(null);
  const pulseTimerRef = useRef<number | null>(null);
  const writingTimerRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const activeRoomCodeRef = useRef<string | null>(loadTabRoomCode());
  const nicknameRef = useRef<string>(loadTabNickname());

  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorAr, setErrorAr] = useState<string | null>(null);
  const [approvalErrorAr, setApprovalErrorAr] = useState<string | null>(null);
  const [publicRooms, setPublicRooms] = useState<PublicRoomListing[]>([]);
  const [roomState, setRoomState] = useState<RoomStatePayload | null>(null);
  const [optimisticDraft, setOptimisticDraft] = useState<TeamDraft | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [pulsingMetrics, setPulsingMetrics] = useState<Set<string>>(new Set());
  const [lastEmote, setLastEmote] = useState<TableEmoteEvent | null>(null);
  const [writingRole, setWritingRole] = useState<{ role: DepartmentRole; id: string } | null>(null);
  const [notice, setNotice] = useState<RoomNoticeEvent | null>(null);

  const showNotice = useCallback((evt: RoomNoticeEvent) => {
    setNotice(evt);
    if (noticeTimerRef.current) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice((curr) => (curr?.id === evt.id ? null : curr));
    }, 4200);
  }, []);

  const applyIncomingRoomState = useCallback((payload: RoomStatePayload) => {
    activeRoomCodeRef.current = payload.roomCode;
    saveTabRoomCode(payload.roomCode);
    setClockOffsetMs(payload.serverNow - Date.now());
    setRoomState(payload);
    setErrorAr(null);

    if (payload.team) {
      const serverDraft = payload.team.draft;
      const myRole = payload.myRole;
      setOptimisticDraft((prev) => {
        if (!prev) return serverDraft;
        const hasPending = Object.keys(pendingPatchRef.current).length > 0;
        if (hasPending && myRole) {
          return {
            ...serverDraft,
            [myRole]: {
              ...serverDraft[myRole],
              ...pendingPatchRef.current,
            },
          };
        }
        return serverDraft;
      });

      const toast = payload.team.lastChangeToast;
      if (toast && toast.id !== lastSeenToastIdRef.current) {
        lastSeenToastIdRef.current = toast.id;
        setWritingRole({ role: toast.department, id: toast.id });
        if (writingTimerRef.current) {
          window.clearTimeout(writingTimerRef.current);
        }
        writingTimerRef.current = window.setTimeout(() => {
          setWritingRole((curr) => (curr?.id === toast.id ? null : curr));
        }, 2400);

        if (toast.department !== myRole) {
          const nextPulse = new Set<string>(['liquidity', 'profit', 'deptCost']);
          for (const d of toast.affectedDepartments) {
            nextPulse.add(`dept:${d}`);
          }
          setPulsingMetrics(nextPulse);
          if (pulseTimerRef.current) {
            window.clearTimeout(pulseTimerRef.current);
          }
          pulseTimerRef.current = window.setTimeout(() => {
            setPulsingMetrics(new Set());
          }, 520);
        }
      }
    } else {
      setOptimisticDraft(null);
    }
  }, []);

  useEffect(() => {
    const socket = io({
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 500,
      reconnectionDelayMax: 3500,
    });
    socketRef.current = socket;

    const handleConnect = () => {
      setConnected(true);
      const savedCode = activeRoomCodeRef.current ?? loadTabRoomCode();
      const savedNick = nicknameRef.current || loadTabNickname();

      if (savedCode && savedNick.trim().length >= 2) {
        socket.emit(
          'room:join',
          {
            roomCode: savedCode,
            playerId: playerIdRef.current,
            nickname: savedNick.trim(),
          },
          (ack: Record<string, unknown>) => {
            if (ack?.ok && ack.roomState) {
              applyIncomingRoomState(ack.roomState as RoomStatePayload);
            } else {
              // Room expired or unavailable: clean up and fall back to public browser
              clearTabRoomCode();
              activeRoomCodeRef.current = null;
              setRoomState(null);
              socket.emit('rooms:subscribe_public');
            }
          }
        );
      } else {
        socket.emit('rooms:subscribe_public');
      }
    };

    const handleDisconnect = () => {
      setConnected(false);
    };

    const handlePublicList = (rooms: PublicRoomListing[]) => {
      if (Array.isArray(rooms)) {
        setPublicRooms(rooms);
      }
    };

    const handleRoomState = (payload: RoomStatePayload) => {
      applyIncomingRoomState(payload);
    };

    const handleRoomNotice = (evt: RoomNoticeEvent) => {
      if (evt && evt.messageAr) {
        showNotice(evt);
      }
    };

    const handleRoomKicked = (payload: { roomCode?: string; reasonAr?: string }) => {
      clearTabRoomCode();
      activeRoomCodeRef.current = null;
      pendingPatchRef.current = {};
      setRoomState(null);
      setOptimisticDraft(null);
      setLastEmote(null);
      setWritingRole(null);
      setPulsingMetrics(new Set());
      setErrorAr(payload?.reasonAr ?? 'تمت إزالتك من الجلسة.');
      socket.emit('rooms:subscribe_public');
    };

    const handleTeamEmote = (emote: TableEmoteEvent) => {
      if (emote && emote.role && emote.kind) {
        setLastEmote(emote);
      }
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('rooms:public_list', handlePublicList);
    socket.on('room:state', handleRoomState);
    socket.on('room:notice', handleRoomNotice);
    socket.on('room:kicked', handleRoomKicked);
    socket.on('team:emote', handleTeamEmote);

    return () => {
      if (patchTimerRef.current) window.clearTimeout(patchTimerRef.current);
      if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
      if (writingTimerRef.current) window.clearTimeout(writingTimerRef.current);
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);

      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('rooms:public_list', handlePublicList);
      socket.off('room:state', handleRoomState);
      socket.off('room:notice', handleRoomNotice);
      socket.off('room:kicked', handleRoomKicked);
      socket.off('team:emote', handleTeamEmote);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [applyIncomingRoomState, showNotice]);

  const createRoom = useCallback(
    (nickname: string, settings: RoomSettings): Promise<boolean> => {
      return new Promise((resolve) => {
        const socket = socketRef.current;
        if (!socket || !socket.connected) {
          setErrorAr('جاري الاتصال بالخادم... حاول مرة أخرى خلال لحظة.');
          resolve(false);
          return;
        }
        const cleanNick = nickname.trim();
        nicknameRef.current = cleanNick;
        saveTabNickname(cleanNick);
        setBusy(true);
        setErrorAr(null);

        let settled = false;
        const timeout = window.setTimeout(() => {
          if (settled) return;
          settled = true;
          setBusy(false);
          setErrorAr('انتهت مهلة الرد من الخادم. تأكد من الاتصال وحاول مجدداً.');
          resolve(false);
        }, 6_000);

        socket.emit(
          'room:create',
          {
            playerId: playerIdRef.current,
            nickname: cleanNick,
            settings,
          },
          (ack: Record<string, unknown>) => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timeout);
            setBusy(false);
            if (!ack?.ok || !ack.roomState) {
              setErrorAr(String(ack?.errorAr ?? 'تعذر إنشاء الجلسة.'));
              resolve(false);
              return;
            }
            applyIncomingRoomState(ack.roomState as RoomStatePayload);
            resolve(true);
          }
        );
      });
    },
    [applyIncomingRoomState]
  );

  const joinRoom = useCallback(
    (roomCode: string, nickname: string): Promise<boolean> => {
      return new Promise((resolve) => {
        const socket = socketRef.current;
        if (!socket || !socket.connected) {
          setErrorAr('جاري الاتصال بالخادم... حاول مرة أخرى خلال لحظة.');
          resolve(false);
          return;
        }
        const cleanCode = roomCode.trim().toUpperCase();
        const cleanNick = nickname.trim();
        nicknameRef.current = cleanNick;
        saveTabNickname(cleanNick);
        setBusy(true);
        setErrorAr(null);

        let settled = false;
        const timeout = window.setTimeout(() => {
          if (settled) return;
          settled = true;
          setBusy(false);
          setErrorAr('انتهت مهلة الدخول للجلسة. تأكد من الاتصال وحاول مجدداً.');
          resolve(false);
        }, 6_000);

        socket.emit(
          'room:join',
          {
            roomCode: cleanCode,
            playerId: playerIdRef.current,
            nickname: cleanNick,
          },
          (ack: Record<string, unknown>) => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timeout);
            setBusy(false);
            if (!ack?.ok || !ack.roomState) {
              setErrorAr(String(ack?.errorAr ?? 'تعذر الدخول إلى الجلسة.'));
              resolve(false);
              return;
            }
            applyIncomingRoomState(ack.roomState as RoomStatePayload);
            resolve(true);
          }
        );
      });
    },
    [applyIncomingRoomState]
  );

  const quickPlay = useCallback(
    (nickname: string): Promise<boolean> => {
      return new Promise((resolve) => {
        const socket = socketRef.current;
        if (!socket || !socket.connected) {
          setErrorAr('جاري الاتصال بالخادم... حاول مرة أخرى خلال لحظة.');
          resolve(false);
          return;
        }
        const cleanNick = nickname.trim();
        nicknameRef.current = cleanNick;
        saveTabNickname(cleanNick);
        setBusy(true);
        setErrorAr(null);

        let settled = false;
        const timeout = window.setTimeout(() => {
          if (settled) return;
          settled = true;
          setBusy(false);
          setErrorAr('انتهت مهلة اللعب السريع. حاول مرة أخرى.');
          resolve(false);
        }, 6_000);

        socket.emit(
          'room:quick_play',
          {
            playerId: playerIdRef.current,
            nickname: cleanNick,
          },
          (ack: Record<string, unknown>) => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timeout);
            setBusy(false);
            if (!ack?.ok || !ack.roomState) {
              setErrorAr(String(ack?.errorAr ?? 'تعذر الدخول للعب السريع.'));
              resolve(false);
              return;
            }
            applyIncomingRoomState(ack.roomState as RoomStatePayload);
            resolve(true);
          }
        );
      });
    },
    [applyIncomingRoomState]
  );

  const claimSeat = useCallback((teamId: string, role: DepartmentRole) => {
    const socket = socketRef.current;
    if (!socket) return;
    setErrorAr(null);
    socket.emit('room:claim_seat', { teamId, role }, (ack: Record<string, unknown>) => {
      if (!ack?.ok) {
        setErrorAr(String(ack?.errorAr ?? 'تعذر حجز هذا المقعد.'));
      }
    });
  }, []);

  const updateSettings = useCallback((settings: Partial<RoomSettings>) => {
    const socket = socketRef.current;
    if (!socket) return;
    setErrorAr(null);
    socket.emit('room:update_settings', { settings }, (ack: Record<string, unknown>) => {
      if (!ack?.ok) {
        setErrorAr(String(ack?.errorAr ?? 'تعذر تحديث إعدادات الجلسة.'));
      }
    });
  }, []);

  const toggleReady = useCallback((ready: boolean) => {
    const socket = socketRef.current;
    if (!socket) return;
    socket.emit('room:toggle_ready', { ready }, (ack: Record<string, unknown>) => {
      if (!ack?.ok) {
        setErrorAr(String(ack?.errorAr ?? 'تعذر تحديث حالة الجاهزية.'));
      }
    });
  }, []);

  const kickPlayer = useCallback((targetPlayerId: string) => {
    const socket = socketRef.current;
    if (!socket) return;
    socket.emit('room:kick', { targetPlayerId }, (ack: Record<string, unknown>) => {
      if (!ack?.ok) {
        setErrorAr(String(ack?.errorAr ?? 'تعذر طرد اللاعب.'));
      }
    });
  }, []);

  const shuffleSeats = useCallback(() => {
    const socket = socketRef.current;
    if (!socket) return;
    setErrorAr(null);
    socket.emit('room:shuffle_seats', {}, (ack: Record<string, unknown>) => {
      if (!ack?.ok) {
        setErrorAr(String(ack?.errorAr ?? 'تعذر توزيع المقاعد.'));
      }
    });
  }, []);

  const transferHost = useCallback((targetPlayerId: string) => {
    const socket = socketRef.current;
    if (!socket) return;
    setErrorAr(null);
    socket.emit('room:transfer_host', { targetPlayerId }, (ack: Record<string, unknown>) => {
      if (!ack?.ok) {
        setErrorAr(String(ack?.errorAr ?? 'تعذر نقل إدارة الجلسة.'));
      }
    });
  }, []);

  const sendChatMessage = useCallback((text: string) => {
    const socket = socketRef.current;
    const trimmed = text.trim();
    if (!socket || !trimmed) return;
    socket.emit('room:chat', { text: trimmed }, (ack: Record<string, unknown>) => {
      if (!ack?.ok) {
        setErrorAr(String(ack?.errorAr ?? 'تعذر إرسال الرسالة.'));
      }
    });
  }, []);

  const startGame = useCallback(() => {
    const socket = socketRef.current;
    if (!socket) return;
    setErrorAr(null);
    socket.emit('room:start', {}, (ack: Record<string, unknown>) => {
      if (!ack?.ok) {
        setErrorAr(String(ack?.errorAr ?? 'تعذر بدء اللعبة.'));
      }
    });
  }, []);

  const playAgain = useCallback(() => {
    const socket = socketRef.current;
    if (!socket) return;
    setErrorAr(null);
    socket.emit('room:play_again', {}, (ack: Record<string, unknown>) => {
      if (!ack?.ok) {
        setErrorAr(String(ack?.errorAr ?? 'تعذر إعادة تهيئة الجلسة.'));
      }
    });
  }, []);

  const leaveRoom = useCallback(() => {
    const socket = socketRef.current;
    if (patchTimerRef.current) {
      window.clearTimeout(patchTimerRef.current);
      patchTimerRef.current = null;
    }
    pendingPatchRef.current = {};
    clearTabRoomCode();
    activeRoomCodeRef.current = null;
    setRoomState(null);
    setOptimisticDraft(null);
    setApprovalErrorAr(null);
    setErrorAr(null);
    setLastEmote(null);
    setWritingRole(null);

    if (socket) {
      socket.emit('room:leave', {}, () => {
        socket.emit('rooms:subscribe_public');
      });
    }
  }, []);

  const flushPatchNow = useCallback((roleToFlush: DepartmentRole) => {
    const socket = socketRef.current;
    const patch = pendingPatchRef.current;
    if (!socket || Object.keys(patch).length === 0) return;
    pendingPatchRef.current = {};
    socket.emit('draft:patch', { role: roleToFlush, patch }, () => {
      // acknowledged
    });
  }, []);

  const updateDepartmentDraft = useCallback(
    <R extends DepartmentRole>(role: R, patch: Partial<TeamDraft[R]>) => {
      setApprovalErrorAr(null);
      setOptimisticDraft((prev) => {
        const base = prev ?? roomState?.team?.draft;
        if (!base) return prev;
        return {
          ...base,
          [role]: {
            ...base[role],
            ...patch,
          },
        };
      });

      pendingPatchRef.current = {
        ...pendingPatchRef.current,
        ...patch,
      };

      if (patchTimerRef.current) {
        window.clearTimeout(patchTimerRef.current);
      }
      patchTimerRef.current = window.setTimeout(() => {
        flushPatchNow(role);
      }, 220);
    },
    [flushPatchNow, roomState?.team?.draft]
  );

  const toggleApproval = useCallback(
    (approved: boolean) => {
      const socket = socketRef.current;
      const myRole = roomState?.myRole;
      if (!socket || !myRole) return;
      if (patchTimerRef.current) {
        window.clearTimeout(patchTimerRef.current);
        flushPatchNow(myRole);
      }
      setApprovalErrorAr(null);
      socket.emit('draft:approve', { approved }, (ack: Record<string, unknown>) => {
        if (!ack?.ok) {
          setApprovalErrorAr(String(ack?.errorAr ?? 'تعذر ختم الخطة.'));
        }
      });
    },
    [flushPatchNow, roomState?.myRole]
  );

  const sendEmote = useCallback((kind: TableEmoteKind, textAr?: string) => {
    const socket = socketRef.current;
    if (!socket) return;
    socket.emit('team:emote', { kind, textAr });
  }, []);

  const livePreview: DraftPreviewResult | null = useMemo(() => {
    if (!roomState?.team) return null;
    const draftToEval = optimisticDraft ?? roomState.team.draft;
    return evaluateDraftPreview(roomState.team, draftToEval);
  }, [optimisticDraft, roomState?.team]);

  return {
    connected,
    busy,
    errorAr,
    approvalErrorAr,
    playerId: playerIdRef.current,
    publicRooms,
    roomState,
    draft: optimisticDraft ?? roomState?.team?.draft ?? null,
    preview: livePreview,
    clockOffsetMs,
    pulsingMetrics,
    lastEmote,
    writingRole,
    notice,
    clearError: () => setErrorAr(null),
    clearNotice: () => setNotice(null),
    createRoom,
    joinRoom,
    quickPlay,
    claimSeat,
    updateSettings,
    toggleReady,
    kickPlayer,
    shuffleSeats,
    transferHost,
    sendChatMessage,
    startGame,
    playAgain,
    leaveRoom,
    updateDepartmentDraft,
    toggleApproval,
    sendEmote,
  };
}
