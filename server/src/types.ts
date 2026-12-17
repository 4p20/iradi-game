import type {
  DepartmentRole,
  GamePhase,
  LobbyChatMessage,
  RoomSettings,
  TeamState,
} from '@iradi/shared';

export interface PlayerRecord {
  playerId: string;
  nickname: string;
  socketId: string | null;
  joinedAt: number;
  lastSeenAt: number;
  ready: boolean;
  teamId: string | null;
  role: DepartmentRole | null;
}

export interface TeamRecord {
  state: TeamState;
  humanSeats: Record<DepartmentRole, string | null>;
  botRoles: Set<DepartmentRole>;
}

export interface RoomSession {
  roomCode: string;
  settings: RoomSettings;
  phase: GamePhase;
  round: number;
  phaseEndsAt: number | null;
  hostPlayerId: string;
  scenarioSeed: string;
  featuredSlot: string | null;
  createdAt: number;
  updatedAt: number;
  breakingNews: string[];
  chatMessages: LobbyChatMessage[];
  players: Map<string, PlayerRecord>;
  teams: Map<string, TeamRecord>;
  settling: boolean;
}

export interface SerializedTeamRecord {
  state: TeamState;
  humanSeats: Record<DepartmentRole, string | null>;
  botRoles: DepartmentRole[];
}

export interface SerializedRoomSession {
  roomCode: string;
  settings: RoomSettings;
  phase: GamePhase;
  round: number;
  phaseEndsAt: number | null;
  hostPlayerId: string;
  scenarioSeed?: string;
  featuredSlot?: string | null;
  createdAt: number;
  updatedAt: number;
  breakingNews: string[];
  chatMessages?: LobbyChatMessage[];
  players: PlayerRecord[];
  teams: Record<string, SerializedTeamRecord>;
}
