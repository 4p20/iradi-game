import type {
  ApprovalState,
  DepartmentAward,
  DepartmentRole,
  DraftPreviewResult,
  GamePhase,
  LeaderboardEntry,
  TeamState,
} from '@iradi/shared';

export interface PlayerSeat {
  playerToken: string;
  roomCode: string;
  teamId: string;
  role: DepartmentRole;
  socketId: string | null;
  lastSeenAt: number;
}

export interface TeamRecord {
  state: TeamState;
  isSoloTest: boolean;
  seats: Partial<Record<DepartmentRole, PlayerSeat>>;
}

export interface AiStatusState {
  configured: boolean;
  connected: boolean;
  lastCheckedAt: number | null;
  lastLatencyMs: number | null;
  lastSource: 'ollama' | 'fallback' | 'none';
  messageAr: string;
}

export interface GameSession {
  roomCode: string;
  pin: string;
  phase: GamePhase;
  round: number;
  createdAt: number;
  updatedAt: number;
  aiDirectorUrl: string;
  aiStatus: AiStatusState;
  breakingNews: string[];
  teams: Record<string, TeamRecord>;
}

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
