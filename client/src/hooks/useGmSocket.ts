import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ApprovalState,
  DepartmentAward,
  DepartmentRole,
  GamePhase,
  LeaderboardEntry,
} from '@iradi/shared';
import { io, type Socket } from 'socket.io-client';

export interface AiStatusState {
  configured: boolean;
  connected: boolean;
  lastCheckedAt: number | null;
  lastLatencyMs: number | null;
  lastSource: 'ollama' | 'fallback' | 'none';
  messageAr: string;
}

export interface GmTeamSummary {
  teamId: string;
  teamName: string;
  isSoloTest: boolean;
  round: number;
  cashSar: number;
  debtBalanceSar: number;
  reputation: number;
  approvals: ApprovalState;
  connectedRoles: Record<DepartmentRole, boolean>;
  canApprove: boolean;
  blockingErrorCount: number;
  blockingErrorCodes: string[];
  lastActualMarginPct: number | null;
  score: number;
}

export interface GmRoomPayload {
  roomCode: string;
  phase: GamePhase;
  round: number;
  totalRounds: number;
  aiDirectorUrl: string;
  aiStatus: AiStatusState;
  breakingNews: string[];
  teams: GmTeamSummary[];
  leaderboard: LeaderboardEntry[];
  departmentAwards: DepartmentAward[];
  serverStats: {
    activeSockets: number;
    heapUsedMb: number;
  };
}

export interface AiConnectionTestResult {
  connected: boolean;
  latencyMs: number | null;
  models: string[];
  hasIradiModel: boolean;
  messageAr: string;
}

export interface SpawnedSoloInfo {
  roomCode: string;
  teamId: string;
  teamName: string;
  roleTokens: Record<DepartmentRole, string>;
}

interface StoredGmAuth {
  roomCode: string;
  pin: string;
}

const GM_STORAGE_KEY = 'iradi_gm_session_v1';

function loadGmAuth(): StoredGmAuth | null {
  try {
    const raw = sessionStorage.getItem(GM_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredGmAuth>;
    if (parsed.roomCode && parsed.pin) {
      return parsed as StoredGmAuth;
    }
    return null;
  } catch {
    return null;
  }
}

function saveGmAuth(auth: StoredGmAuth): void {
  try {
    sessionStorage.setItem(GM_STORAGE_KEY, JSON.stringify(auth));
  } catch {
    // ignore
  }
}

function clearGmAuth(): void {
  try {
    sessionStorage.removeItem(GM_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function useGmSocket() {
  const socketRef = useRef<Socket | null>(null);
  const authRef = useRef<StoredGmAuth | null>(loadGmAuth());

  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorAr, setErrorAr] = useState<string | null>(null);
  const [gmAuth, setGmAuth] = useState<StoredGmAuth | null>(authRef.current);
  const [gmState, setGmState] = useState<GmRoomPayload | null>(null);
  const [lastAiTest, setLastAiTest] = useState<AiConnectionTestResult | null>(null);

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
      const stored = authRef.current ?? loadGmAuth();
      if (stored) {
        socket.emit('gm:auth', stored, (ack: Record<string, unknown>) => {
          if (ack?.ok && ack.gmState) {
            setGmState(ack.gmState as GmRoomPayload);
            setErrorAr(null);
          } else {
            clearGmAuth();
            authRef.current = null;
            setGmAuth(null);
          }
        });
      }
    };

    const handleDisconnect = () => {
      setConnected(false);
    };

    const handleGmState = (payload: GmRoomPayload) => {
      setGmState(payload);
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('gm:state', handleGmState);

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('gm:state', handleGmState);
      socket.disconnect();
    };
  }, []);

  const createRoom = useCallback((pin: string, roomCode?: string) => {
    const socket = socketRef.current;
    if (!socket) return;
    setBusy(true);
    setErrorAr(null);
    socket.emit(
      'gm:create_room',
      { pin, ...(roomCode?.trim() ? { roomCode: roomCode.trim().toUpperCase() } : {}) },
      (ack: Record<string, unknown>) => {
        setBusy(false);
        if (!ack?.ok) {
          setErrorAr(String(ack?.errorAr ?? 'تعذر إنشاء الغرفة.'));
          return;
        }
        const nextAuth: StoredGmAuth = { roomCode: String(ack.roomCode), pin };
        saveGmAuth(nextAuth);
        authRef.current = nextAuth;
        setGmAuth(nextAuth);
        if (ack.gmState) {
          setGmState(ack.gmState as GmRoomPayload);
        }
      }
    );
  }, []);

  const authenticate = useCallback((roomCode: string, pin: string) => {
    const socket = socketRef.current;
    if (!socket) return;
    setBusy(true);
    setErrorAr(null);
    const payload = { roomCode: roomCode.trim().toUpperCase(), pin: pin.trim() };
    socket.emit('gm:auth', payload, (ack: Record<string, unknown>) => {
      setBusy(false);
      if (!ack?.ok) {
        setErrorAr(String(ack?.errorAr ?? 'رمز الغرفة أو الرقم السري غير صحيح.'));
        return;
      }
      saveGmAuth(payload);
      authRef.current = payload;
      setGmAuth(payload);
      if (ack.gmState) {
        setGmState(ack.gmState as GmRoomPayload);
      }
    });
  }, []);

  const emitRoomAction = useCallback((event: string) => {
    const socket = socketRef.current;
    const auth = authRef.current;
    if (!socket || !auth) return;
    setBusy(true);
    setErrorAr(null);
    socket.emit(event, auth, (ack: Record<string, unknown>) => {
      setBusy(false);
      if (!ack?.ok) {
        setErrorAr(String(ack?.errorAr ?? 'تعذر تنفيذ الإجراء.'));
      }
    });
  }, []);

  const startGame = useCallback(() => emitRoomAction('gm:start_game'), [emitRoomAction]);
  const settleRound = useCallback(() => emitRoomAction('gm:settle_round'), [emitRoomAction]);
  const nextRound = useCallback(() => emitRoomAction('gm:next_round'), [emitRoomAction]);

  const updateAiUrl = useCallback((aiDirectorUrl: string) => {
    const socket = socketRef.current;
    const auth = authRef.current;
    if (!socket || !auth) return;
    setBusy(true);
    socket.emit(
      'gm:update_ai_url',
      { ...auth, aiDirectorUrl },
      (ack: Record<string, unknown>) => {
        setBusy(false);
        if (ack?.ok && ack.gmState) {
          setGmState(ack.gmState as GmRoomPayload);
        }
      }
    );
  }, []);

  const testAiConnection = useCallback(() => {
    const socket = socketRef.current;
    const auth = authRef.current;
    if (!socket || !auth) return;
    setBusy(true);
    socket.emit('gm:test_ai_connection', auth, (ack: Record<string, unknown>) => {
      setBusy(false);
      if (ack?.ok) {
        if (ack.result) setLastAiTest(ack.result as AiConnectionTestResult);
        if (ack.gmState) setGmState(ack.gmState as GmRoomPayload);
      }
    });
  }, []);

  const spawnSoloTest = useCallback(
    (teamName?: string): Promise<SpawnedSoloInfo | null> => {
      return new Promise((resolve) => {
        const socket = socketRef.current;
        const auth = authRef.current;
        if (!socket || !auth) {
          resolve(null);
          return;
        }
        setBusy(true);
        socket.emit(
          'gm:spawn_solo_test',
          { ...auth, ...(teamName ? { teamName } : {}) },
          (ack: Record<string, unknown>) => {
            setBusy(false);
            if (!ack?.ok) {
              setErrorAr(String(ack?.errorAr ?? 'تعذر إطلاق وضع الاختبار الفردي.'));
              resolve(null);
              return;
            }
            resolve({
              roomCode: String(ack.roomCode),
              teamId: String(ack.teamId),
              teamName: String(ack.teamName),
              roleTokens: ack.roleTokens as Record<DepartmentRole, string>,
            });
          }
        );
      });
    },
    []
  );

  const logout = useCallback(() => {
    clearGmAuth();
    authRef.current = null;
    setGmAuth(null);
    setGmState(null);
    setLastAiTest(null);
    setErrorAr(null);
  }, []);

  return {
    connected,
    busy,
    errorAr,
    gmAuth,
    gmState,
    lastAiTest,
    createRoom,
    authenticate,
    startGame,
    settleRound,
    nextRound,
    updateAiUrl,
    testAiConnection,
    spawnSoloTest,
    logout,
  };
}
