import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  type ApprovalState,
  type BlockingError,
  type DepartmentRole,
  type DraftPreviewResult,
  type GamePhase,
  type TeamDraft,
  type TeamState,
  evaluateDraftPreview,
} from '@iradi/shared';
import { io, type Socket } from 'socket.io-client';

export interface TeamRoomPayload {
  roomCode: string;
  phase: GamePhase;
  round: number;
  totalRounds: number;
  team: TeamState;
  preview: DraftPreviewResult;
  isSoloTest: boolean;
  breakingHeadlineAr: string;
  connectedRoles: Record<DepartmentRole, boolean>;
}

export interface StoredPlayerSession {
  roomCode: string;
  teamId: string;
  teamName?: string;
  role: DepartmentRole;
  playerToken: string;
}

const SESSION_STORAGE_KEY = 'iradi_session_v1';

export function loadStoredPlayerSession(): StoredPlayerSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredPlayerSession>;
    if (parsed.roomCode && parsed.teamId && parsed.role && parsed.playerToken) {
      return parsed as StoredPlayerSession;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveStoredPlayerSession(session: StoredPlayerSession): void {
  try {
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // ignore storage errors
  }
}

export function clearStoredPlayerSession(): void {
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export interface UseIradiSocketOptions {
  initialSessionOverride?: StoredPlayerSession | null;
  ephemeral?: boolean;
}

export function useIradiSocket(options: UseIradiSocketOptions = {}) {
  const isEphemeral = Boolean(options.ephemeral);
  const socketRef = useRef<Socket | null>(null);
  const patchTimerRef = useRef<number | null>(null);
  const pendingPatchRef = useRef<Record<string, unknown>>({});
  const lastSeenToastIdRef = useRef<string | null>(null);
  const pulseTimerRef = useRef<number | null>(null);

  const [connected, setConnected] = useState(false);
  const [joining, setJoining] = useState(false);
  const [joinErrorAr, setJoinErrorAr] = useState<string | null>(null);
  const [approvalErrorAr, setApprovalErrorAr] = useState<string | null>(null);

  const [sessionInfo, setSessionInfo] = useState<StoredPlayerSession | null>(() => {
    if (options.initialSessionOverride) return options.initialSessionOverride;
    return isEphemeral ? null : loadStoredPlayerSession();
  });

  const sessionRef = useRef<StoredPlayerSession | null>(sessionInfo);
  useEffect(() => {
    sessionRef.current = sessionInfo;
  }, [sessionInfo]);

  const [roomState, setRoomState] = useState<TeamRoomPayload | null>(null);
  const [optimisticDraft, setOptimisticDraft] = useState<TeamDraft | null>(null);
  const [pulsingMetrics, setPulsingMetrics] = useState<Set<string>>(new Set());

  const activeRole = sessionInfo?.role ?? null;

  useEffect(() => {
    const socket = io({
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 600,
      reconnectionDelayMax: 4000,
    });
    socketRef.current = socket;

    const handleConnect = () => {
      setConnected(true);
      const current = sessionRef.current ?? (isEphemeral ? null : loadStoredPlayerSession());
      if (current) {
        socket.emit('player:join', current, (ack: Record<string, unknown>) => {
          if (ack?.ok && ack.teamState) {
            const payload = ack.teamState as TeamRoomPayload;
            setRoomState(payload);
            setOptimisticDraft(payload.team.draft);
            setJoinErrorAr(null);
          } else if (ack && ack.ok === false) {
            setJoinErrorAr(String(ack.errorAr ?? 'تعذر استعادة الجلسة.'));
          }
        });
      }
    };

    const handleDisconnect = () => {
      setConnected(false);
    };

    const handleTeamState = (payload: TeamRoomPayload) => {
      setRoomState(payload);
      const currentRole = sessionRef.current?.role;
      setOptimisticDraft((prev) => {
        if (!prev) return payload.team.draft;
        const hasPending = Object.keys(pendingPatchRef.current).length > 0;
        if (hasPending && currentRole) {
          return {
            ...payload.team.draft,
            [currentRole]: {
              ...payload.team.draft[currentRole],
              ...pendingPatchRef.current,
            },
          };
        }
        return payload.team.draft;
      });

      const toast = payload.team.lastChangeToast;
      if (toast && toast.id !== lastSeenToastIdRef.current) {
        lastSeenToastIdRef.current = toast.id;
        if (toast.department !== currentRole) {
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
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('team:state', handleTeamState);

    return () => {
      if (patchTimerRef.current) window.clearTimeout(patchTimerRef.current);
      if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('team:state', handleTeamState);
      socket.disconnect();
    };
  }, [isEphemeral]);

  const joinRoom = useCallback(
    (params: {
      roomCode: string;
      teamId: string;
      teamName?: string;
      role: DepartmentRole;
      playerToken?: string;
    }) => {
      const socket = socketRef.current;
      if (!socket) return;
      setJoining(true);
      setJoinErrorAr(null);

      socket.emit('player:join', params, (ack: Record<string, unknown>) => {
        setJoining(false);
        if (!ack?.ok) {
          setJoinErrorAr(String(ack?.errorAr ?? 'فشل الانضمام إلى الغرفة.'));
          return;
        }
        const stored: StoredPlayerSession = {
          roomCode: String(ack.roomCode),
          teamId: String(ack.teamId),
          teamName: params.teamName,
          role: ack.role as DepartmentRole,
          playerToken: String(ack.playerToken),
        };
        if (!isEphemeral) {
          saveStoredPlayerSession(stored);
        }
        sessionRef.current = stored;
        setSessionInfo(stored);
        if (ack.teamState) {
          const payload = ack.teamState as TeamRoomPayload;
          setRoomState(payload);
          setOptimisticDraft(payload.team.draft);
        }
      });
    },
    [isEphemeral]
  );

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
        const base = prev ?? roomState?.team.draft;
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
      }, 250);
    },
    [flushPatchNow, roomState?.team.draft]
  );

  const toggleApproval = useCallback(
    (approved: boolean) => {
      const socket = socketRef.current;
      if (!socket || !activeRole) return;
      if (patchTimerRef.current) {
        window.clearTimeout(patchTimerRef.current);
        flushPatchNow(activeRole);
      }
      setApprovalErrorAr(null);
      socket.emit('draft:approve', { approved }, (ack: Record<string, unknown>) => {
        if (!ack?.ok) {
          setApprovalErrorAr(String(ack?.errorAr ?? 'تعذر اعتماد الخطة.'));
        }
      });
    },
    [activeRole, flushPatchNow]
  );

  const switchSoloRole = useCallback(
    (newRole: DepartmentRole) => {
      const socket = socketRef.current;
      if (!socket || !sessionInfo) return;
      if (patchTimerRef.current) {
        window.clearTimeout(patchTimerRef.current);
        if (activeRole) flushPatchNow(activeRole);
      }
      socket.emit('solo:switch_role', { role: newRole }, (ack: Record<string, unknown>) => {
        if (ack?.ok) {
          const updated: StoredPlayerSession = {
            ...sessionInfo,
            role: ack.role as DepartmentRole,
            playerToken: String(ack.playerToken ?? sessionInfo.playerToken),
          };
          if (!isEphemeral) {
            saveStoredPlayerSession(updated);
          }
          sessionRef.current = updated;
          setSessionInfo(updated);
        }
      });
    },
    [activeRole, flushPatchNow, isEphemeral, sessionInfo]
  );

  const leaveSession = useCallback(() => {
    if (!isEphemeral) {
      clearStoredPlayerSession();
    }
    sessionRef.current = null;
    setSessionInfo(null);
    setRoomState(null);
    setOptimisticDraft(null);
    setJoinErrorAr(null);
    setApprovalErrorAr(null);
  }, [isEphemeral]);

  const livePreview: DraftPreviewResult | null = useMemo(() => {
    if (!roomState) return null;
    const draftToEval = optimisticDraft ?? roomState.team.draft;
    return evaluateDraftPreview(roomState.team, draftToEval);
  }, [optimisticDraft, roomState]);

  const effectiveApprovals: ApprovalState | null = roomState?.team.approvals ?? null;
  const effectiveBlockingErrors: BlockingError[] = livePreview?.blockingErrors ?? [];

  return {
    connected,
    joining,
    joinErrorAr,
    approvalErrorAr,
    sessionInfo,
    roomState,
    draft: optimisticDraft ?? roomState?.team.draft ?? null,
    preview: livePreview,
    approvals: effectiveApprovals,
    blockingErrors: effectiveBlockingErrors,
    pulsingMetrics,
    joinRoom,
    updateDepartmentDraft,
    toggleApproval,
    switchSoloRole,
    leaveSession,
  };
}
