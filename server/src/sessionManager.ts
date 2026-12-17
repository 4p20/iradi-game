import crypto from 'node:crypto';
import {
  DEFAULT_COMPANY_NAMES_AR,
  DEPARTMENT_LABELS_AR,
  DEPARTMENT_ORDER,
  DIFFICULTY_CASH_MAP,
  clampAiModifiers,
  computeDepartmentAwards,
  computeLeaderboard,
  computeSmartBotDraft,
  computeTeamScore,
  createEmptyApprovals,
  createInitialTeamState,
  evaluateDraftPreview,
  pickOpeningScenario,
  resetOneShotDraftLeversForNewRound,
  sanitizeDraftForTimeoutSettlement,
  settleRound,
} from '@iradi/shared';
import type {
  BlockingError,
  CompanyLobbySnapshot,
  DepartmentRole,
  LobbyChatMessage,
  LobbySeatSnapshot,
  PublicRoomListing,
  RoomNoticeEvent,
  RoomPlayerInfo,
  RoomSettings,
  RoomStatePayload,
  TeamDraft,
} from '@iradi/shared';
import { evaluateTeamEconomy } from './aiDirector.js';
import type { SnapshotStore } from './storage.js';
import type { PlayerRecord, RoomSession, TeamRecord } from './types.js';

export interface SessionTimingOptions {
  lobbyDisconnectGraceMs?: number;
  gameDisconnectGraceMs?: number;
  resultsDurationMs?: number;
  botThinkDelayMs?: number;
}

export interface SessionLifecycleHooks {
  onRoomChanged?: (roomCode: string) => void;
  onPublicListChanged?: () => void;
  onRoomNotice?: (roomCode: string, notice: RoomNoticeEvent) => void;
  onPlayerKicked?: (socketId: string, roomCode: string, reasonAr: string) => void;
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'IR';
  for (let i = 0; i < 4; i++) {
    out += chars[crypto.randomInt(0, chars.length)];
  }
  return out;
}

function makeNotice(
  kind: RoomNoticeEvent['kind'],
  messageAr: string
): RoomNoticeEvent {
  return {
    id: `notice-${Date.now()}-${crypto.randomInt(100, 999)}`,
    kind,
    messageAr,
    timestamp: Date.now(),
  };
}

function getAffectedDepartments(role: DepartmentRole): DepartmentRole[] {
  switch (role) {
    case 'finance':
      return ['procurement', 'supplyChain', 'salesMarketing'];
    case 'supplyChain':
      return ['finance', 'salesMarketing'];
    case 'salesMarketing':
      return ['finance', 'procurement', 'supplyChain'];
    case 'procurement':
      return ['finance', 'supplyChain'];
  }
}

function normalizeSettings(raw: RoomSettings): RoomSettings {
  const companyCount =
    raw.gameMode === 'single_table' ? 1 : Math.min(4, Math.max(2, Math.round(raw.companyCount)));
  return {
    roomName: raw.roomName.trim() || 'مجلس إدارة إيرادي',
    visibility: raw.visibility,
    gameMode: raw.gameMode,
    companyCount,
    fillWithBots: Boolean(raw.fillWithBots),
    roundDurationMinutes: raw.roundDurationMinutes,
    totalRounds: raw.totalRounds,
    difficulty: raw.difficulty,
    eventIntensity: raw.eventIntensity ?? 'normal',
  };
}

interface FeaturedSlotSpec {
  slotId: string;
  preferredCode: string;
  settings: RoomSettings;
  welcomeAr: string;
}

const FEATURED_SLOTS: FeaturedSlotSpec[] = [
  {
    slotId: 'classic-board',
    preferredCode: 'IRPUB1',
    settings: {
      roomName: 'طاولة إيرادي الكلاسيكية',
      visibility: 'public',
      gameMode: 'single_table',
      companyCount: 1,
      fillWithBots: true,
      roundDurationMinutes: 4,
      totalRounds: 6,
      difficulty: 'balanced',
      eventIntensity: 'normal',
    },
    welcomeAr: 'طاولة عامة مفتوحة — أول من ينضم يصبح صاحب الجلسة ويمكنه بدء اللعب فوراً.',
  },
  {
    slotId: 'corporate-clash',
    preferredCode: 'IRPUB2',
    settings: {
      roomName: 'تحدي الشركات الكبرى',
      visibility: 'public',
      gameMode: 'multi_company',
      companyCount: 2,
      fillWithBots: true,
      roundDurationMinutes: 4,
      totalRounds: 6,
      difficulty: 'balanced',
      eventIntensity: 'normal',
    },
    welcomeAr: 'منافسة شركتين في سوق واحد — انضم واختر شركتك ومقعدك الإداري!',
  },
  {
    slotId: 'blitz-chaos',
    preferredCode: 'IRPUB3',
    settings: {
      roomName: 'جولة البرق والفوضى',
      visibility: 'public',
      gameMode: 'single_table',
      companyCount: 1,
      fillWithBots: true,
      roundDurationMinutes: 2,
      totalRounds: 3,
      difficulty: 'challenge',
      eventIntensity: 'chaotic',
    },
    welcomeAr: 'سرعة عالية وتقلبات سوقية حادة (3 جولات × دقيقتين)!',
  },
];

function createEmptyHumanSeats(): Record<DepartmentRole, string | null> {
  return {
    finance: null,
    supplyChain: null,
    salesMarketing: null,
    procurement: null,
  };
}

function createTeamRecord(
  companyIndex: number,
  difficulty: RoomSettings['difficulty']
): TeamRecord {
  const teamId = `company-${companyIndex + 1}`;
  const teamName = DEFAULT_COMPANY_NAMES_AR[companyIndex] ?? `الشركة ${companyIndex + 1}`;
  const state = createInitialTeamState(teamId, teamName);
  state.cashSar = DIFFICULTY_CASH_MAP[difficulty];
  return {
    state,
    humanSeats: createEmptyHumanSeats(),
    botRoles: new Set<DepartmentRole>(),
  };
}

export class SessionManager {
  private readonly sessions = new Map<string, RoomSession>();
  private readonly storage: SnapshotStore;
  private readonly aiDirectorUrl: string;
  private readonly timing: Required<SessionTimingOptions>;
  private hooks: SessionLifecycleHooks = {};

  private readonly phaseTimers = new Map<string, NodeJS.Timeout>();
  private readonly botTimers = new Map<string, NodeJS.Timeout>();
  private readonly disconnectTimers = new Map<string, NodeJS.Timeout>();
  private featuredEnabled = false;

  constructor(
    storage: SnapshotStore,
    aiDirectorUrl = '',
    timing: SessionTimingOptions = {}
  ) {
    this.storage = storage;
    this.aiDirectorUrl = aiDirectorUrl;
    this.timing = {
      lobbyDisconnectGraceMs: timing.lobbyDisconnectGraceMs ?? 4_000,
      gameDisconnectGraceMs: timing.gameDisconnectGraceMs ?? 30_000,
      resultsDurationMs: timing.resultsDurationMs ?? 35_000,
      botThinkDelayMs: timing.botThinkDelayMs ?? 300,
    };
    this.storage.attachProvider(() => this.sessions);
  }

  setLifecycleHooks(hooks: SessionLifecycleHooks): void {
    this.hooks = hooks;
  }

  async init(): Promise<void> {
    const loaded = await this.storage.load();
    this.sessions.clear();
    for (const [code, session] of loaded.entries()) {
      this.sessions.set(code, session);
    }
  }

  seedFeaturedLobbies(): void {
    this.featuredEnabled = true;
    this.ensureFeaturedLobbies();
  }

  private ensureFeaturedLobbies(): void {
    if (!this.featuredEnabled) return;
    let changed = false;

    for (const spec of FEATURED_SLOTS) {
      const existing = Array.from(this.sessions.values()).find(
        (s) => s.featuredSlot === spec.slotId && s.phase === 'LOBBY'
      );
      if (existing) continue;

      let code = spec.preferredCode;
      while (this.sessions.has(code)) {
        code = generateRoomCode();
      }

      const now = Date.now();
      const settings = normalizeSettings(spec.settings);
      const teams = new Map<string, TeamRecord>();
      for (let i = 0; i < settings.companyCount; i++) {
        const rec = createTeamRecord(i, settings.difficulty);
        teams.set(rec.state.teamId, rec);
      }

      const featuredSession: RoomSession = {
        roomCode: code,
        settings,
        phase: 'LOBBY',
        round: 1,
        phaseEndsAt: null,
        hostPlayerId: '',
        scenarioSeed: crypto.randomBytes(6).toString('hex'),
        featuredSlot: spec.slotId,
        createdAt: now,
        updatedAt: now,
        breakingNews: [spec.welcomeAr],
        chatMessages: [],
        players: new Map(),
        teams,
        settling: false,
      };
      this.sessions.set(code, featuredSession);
      changed = true;
    }

    if (changed) {
      this.storage.markDirty();
      this.hooks.onPublicListChanged?.();
    }
  }

  getSessionsMap(): Map<string, RoomSession> {
    return this.sessions;
  }

  getSession(roomCode: string): RoomSession | undefined {
    return this.sessions.get(roomCode.trim().toUpperCase());
  }

  disposeAllTimers(): void {
    for (const t of this.phaseTimers.values()) clearTimeout(t);
    this.phaseTimers.clear();
    for (const t of this.botTimers.values()) clearTimeout(t);
    this.botTimers.clear();
    for (const t of this.disconnectTimers.values()) clearTimeout(t);
    this.disconnectTimers.clear();
  }

  private clearPhaseTimer(roomCode: string): void {
    const t = this.phaseTimers.get(roomCode);
    if (t) {
      clearTimeout(t);
      this.phaseTimers.delete(roomCode);
    }
  }

  private clearBotTimer(roomCode: string): void {
    const t = this.botTimers.get(roomCode);
    if (t) {
      clearTimeout(t);
      this.botTimers.delete(roomCode);
    }
  }

  private disconnectKey(roomCode: string, playerId: string): string {
    return `${roomCode}:${playerId}`;
  }

  private clearDisconnectTimer(roomCode: string, playerId: string): void {
    const key = this.disconnectKey(roomCode, playerId);
    const t = this.disconnectTimers.get(key);
    if (t) {
      clearTimeout(t);
      this.disconnectTimers.delete(key);
    }
  }

  private clearAllRoomTimers(session: RoomSession): void {
    this.clearPhaseTimer(session.roomCode);
    this.clearBotTimer(session.roomCode);
    for (const playerId of session.players.keys()) {
      this.clearDisconnectTimer(session.roomCode, playerId);
    }
  }

  private findFirstOpenSeat(
    session: RoomSession
  ): { teamId: string; role: DepartmentRole } | null {
    for (const team of session.teams.values()) {
      for (const role of DEPARTMENT_ORDER) {
        if (!team.humanSeats[role]) {
          return { teamId: team.state.teamId, role };
        }
      }
    }
    return null;
  }

  private releasePlayerSeat(session: RoomSession, player: PlayerRecord): void {
    if (player.teamId && player.role) {
      const prevTeam = session.teams.get(player.teamId);
      if (prevTeam && prevTeam.humanSeats[player.role] === player.playerId) {
        prevTeam.humanSeats[player.role] = null;
      }
    }
    player.teamId = null;
    player.role = null;
  }

  private migrateHostIfNeeded(session: RoomSession, departingPlayerId: string): void {
    if (session.hostPlayerId !== departingPlayerId) return;

    const candidates = Array.from(session.players.values())
      .filter((p) => p.playerId !== departingPlayerId && p.socketId !== null)
      .sort((a, b) => a.joinedAt - b.joinedAt);

    const fallbackCandidates =
      candidates.length > 0
        ? candidates
        : Array.from(session.players.values())
            .filter((p) => p.playerId !== departingPlayerId)
            .sort((a, b) => a.joinedAt - b.joinedAt);

    const nextHost = fallbackCandidates[0];
    if (!nextHost) return;

    session.hostPlayerId = nextHost.playerId;
    nextHost.ready = true;
    this.hooks.onRoomNotice?.(
      session.roomCode,
      makeNotice('host_migrated', `أصبح ${nextHost.nickname} صاحب الجلسة`)
    );
  }

  private deleteRoomIfEmpty(session: RoomSession): boolean {
    const hasConnectedHuman = Array.from(session.players.values()).some((p) => p.socketId !== null);
    if (session.players.size === 0 || !hasConnectedHuman) {
      if (session.players.size === 0) {
        this.clearAllRoomTimers(session);
        this.sessions.delete(session.roomCode);
        this.storage.markDirty();
        this.hooks.onPublicListChanged?.();
        return true;
      }
    }
    return false;
  }

  private forceDeleteRoom(roomCode: string): void {
    const session = this.sessions.get(roomCode);
    if (!session) return;
    const wasFeatured = session.featuredSlot !== null;
    this.clearAllRoomTimers(session);
    this.sessions.delete(roomCode);
    this.storage.markDirty();
    if (wasFeatured) {
      this.ensureFeaturedLobbies();
    }
    this.hooks.onPublicListChanged?.();
  }

  createRoom(params: {
    playerId: string;
    nickname: string;
    settings: RoomSettings;
    socketId: string;
  }): { session: RoomSession; player: PlayerRecord } {
    const settings = normalizeSettings(params.settings);
    let code = generateRoomCode();
    while (this.sessions.has(code)) {
      code = generateRoomCode();
    }

    const now = Date.now();
    const teams = new Map<string, TeamRecord>();
    for (let i = 0; i < settings.companyCount; i++) {
      const rec = createTeamRecord(i, settings.difficulty);
      teams.set(rec.state.teamId, rec);
    }

    const firstTeam = teams.get('company-1')!;
    const hostPlayer: PlayerRecord = {
      playerId: params.playerId,
      nickname: params.nickname.trim(),
      socketId: params.socketId,
      joinedAt: now,
      lastSeenAt: now,
      ready: true,
      teamId: firstTeam.state.teamId,
      role: 'finance',
    };
    firstTeam.humanSeats.finance = hostPlayer.playerId;

    const players = new Map<string, PlayerRecord>();
    players.set(hostPlayer.playerId, hostPlayer);

    const session: RoomSession = {
      roomCode: code,
      settings,
      phase: 'LOBBY',
      round: 1,
      phaseEndsAt: null,
      hostPlayerId: hostPlayer.playerId,
      scenarioSeed: crypto.randomBytes(6).toString('hex'),
      featuredSlot: null,
      createdAt: now,
      updatedAt: now,
      breakingNews: [
        `تم افتتاح جلسة «${settings.roomName}» — بانتظار جلوس الأعضاء حول الطاولة.`,
      ],
      chatMessages: [],
      players,
      teams,
      settling: false,
    };

    this.sessions.set(code, session);
    this.storage.markDirty();
    this.hooks.onPublicListChanged?.();
    return { session, player: hostPlayer };
  }

  quickPlay(params: {
    playerId: string;
    nickname: string;
    socketId: string;
  }): { session: RoomSession; player: PlayerRecord; createdNew: boolean } {
    const publicRooms = this.getPublicRooms();
    // Prefer an active lobby with humans waiting and open seats, else open featured room
    const activeOpen = publicRooms.find((r) => r.humanCount > 0 && r.humanCount < r.maxPlayers);
    const featuredOpen = publicRooms.find((r) => r.humanCount < r.maxPlayers);
    const chosen = activeOpen ?? featuredOpen;

    if (chosen) {
      const joined = this.joinRoom({
        roomCode: chosen.roomCode,
        playerId: params.playerId,
        nickname: params.nickname,
        socketId: params.socketId,
      });
      if (joined.ok) {
        return { session: joined.session, player: joined.player, createdNew: false };
      }
    }

    const created = this.createRoom({
      playerId: params.playerId,
      nickname: params.nickname,
      socketId: params.socketId,
      settings: {
        roomName: `طاولة ${params.nickname.trim()}`,
        visibility: 'public',
        gameMode: 'single_table',
        companyCount: 1,
        fillWithBots: true,
        roundDurationMinutes: 4,
        totalRounds: 6,
        difficulty: 'balanced',
        eventIntensity: 'normal',
      },
    });
    return { session: created.session, player: created.player, createdNew: true };
  }

  joinRoom(params: {
    roomCode: string;
    playerId: string;
    nickname: string;
    socketId: string;
  }):
    | { ok: true; session: RoomSession; player: PlayerRecord; reconnected: boolean }
    | { ok: false; errorAr: string } {
    const session = this.getSession(params.roomCode);
    if (!session) {
      return { ok: false, errorAr: 'لم يتم العثور على الجلسة. تأكد من صحة الرمز.' };
    }

    const now = Date.now();
    const cleanNick = params.nickname.trim();
    const existing = session.players.get(params.playerId);

    if (existing) {
      this.clearDisconnectTimer(session.roomCode, existing.playerId);
      existing.socketId = params.socketId;
      existing.lastSeenAt = now;
      if (cleanNick.length >= 2) {
        existing.nickname = cleanNick;
      }
      session.updatedAt = now;
      this.storage.markDirty();
      this.hooks.onRoomChanged?.(session.roomCode);
      if (session.phase === 'LOBBY') {
        this.hooks.onPublicListChanged?.();
      }
      return { ok: true, session, player: existing, reconnected: true };
    }

    if (session.phase !== 'LOBBY') {
      return { ok: false, errorAr: 'الجلسة بدأت بالفعل ولا يمكن الانضمام حالياً.' };
    }

    const openSeat = this.findFirstOpenSeat(session);
    if (!openSeat) {
      return { ok: false, errorAr: 'اكتمل عدد اللاعبين في هذه الجلسة.' };
    }

    const targetTeam = session.teams.get(openSeat.teamId);
    if (!targetTeam) {
      return { ok: false, errorAr: 'تعذر تخصيص مقعد متاح.' };
    }

    const becameHost = !session.hostPlayerId || !session.players.has(session.hostPlayerId);
    const player: PlayerRecord = {
      playerId: params.playerId,
      nickname: cleanNick,
      socketId: params.socketId,
      joinedAt: now,
      lastSeenAt: now,
      ready: becameHost,
      teamId: openSeat.teamId,
      role: openSeat.role,
    };

    targetTeam.humanSeats[openSeat.role] = player.playerId;
    session.players.set(player.playerId, player);
    if (becameHost) {
      session.hostPlayerId = player.playerId;
    }
    session.updatedAt = now;
    this.storage.markDirty();

    this.hooks.onRoomNotice?.(
      session.roomCode,
      makeNotice(
        becameHost ? 'host_migrated' : 'player_joined',
        becameHost
          ? `تولى ${player.nickname} قيادة الجلسة المفتوحة`
          : `انضم ${player.nickname} إلى الطاولة`
      )
    );
    this.hooks.onRoomChanged?.(session.roomCode);
    this.hooks.onPublicListChanged?.();
    return { ok: true, session, player, reconnected: false };
  }

  /**
   * Synchronous atomic seat lock during LOBBY.
   */
  claimSeat(
    roomCode: string,
    playerId: string,
    teamId: string,
    role: DepartmentRole
  ): { ok: true; session: RoomSession; player: PlayerRecord } | { ok: false; errorAr: string } {
    const session = this.getSession(roomCode);
    if (!session) {
      return { ok: false, errorAr: 'الجلسة غير موجودة.' };
    }
    if (session.phase !== 'LOBBY') {
      return { ok: false, errorAr: 'لا يمكن تغيير المقعد بعد بدء اللعب.' };
    }

    const player = session.players.get(playerId);
    if (!player) {
      return { ok: false, errorAr: 'اللاعب غير مسجل في هذه الجلسة.' };
    }

    const targetTeam = session.teams.get(teamId);
    if (!targetTeam) {
      return { ok: false, errorAr: 'الشركة المطلوبة غير موجودة.' };
    }

    const occupantId = targetTeam.humanSeats[role];
    if (occupantId && occupantId !== playerId) {
      const occupant = session.players.get(occupantId);
      const occupantLabel = occupant ? occupant.nickname : 'لاعب آخر';
      return {
        ok: false,
        errorAr: `مقعد ${DEPARTMENT_LABELS_AR[role]} محجوز حالياً للاعب ${occupantLabel}.`,
      };
    }

    this.releasePlayerSeat(session, player);
    targetTeam.humanSeats[role] = player.playerId;
    player.teamId = teamId;
    player.role = role;
    session.updatedAt = Date.now();
    this.storage.markDirty();
    this.hooks.onRoomChanged?.(session.roomCode);
    return { ok: true, session, player };
  }

  updateSettings(
    roomCode: string,
    hostPlayerId: string,
    partial: Partial<RoomSettings>
  ): { ok: true; session: RoomSession } | { ok: false; errorAr: string } {
    const session = this.getSession(roomCode);
    if (!session) {
      return { ok: false, errorAr: 'الجلسة غير موجودة.' };
    }
    if (session.hostPlayerId !== hostPlayerId) {
      return { ok: false, errorAr: 'صاحب الجلسة فقط يمكنه تعديل الإعدادات.' };
    }
    if (session.phase !== 'LOBBY') {
      return { ok: false, errorAr: 'لا يمكن تعديل الإعدادات أثناء اللعب.' };
    }

    const merged = normalizeSettings({
      ...session.settings,
      ...partial,
      ...(partial.gameMode === 'single_table' ? { companyCount: 1 } : {}),
      ...(partial.gameMode === 'multi_company' &&
      (partial.companyCount === undefined || partial.companyCount < 2) &&
      session.settings.companyCount < 2
        ? { companyCount: 2 }
        : {}),
    });

    session.settings = merged;

    // Reconcile company count
    const desiredIds = new Set<string>();
    for (let i = 0; i < merged.companyCount; i++) {
      const tid = `company-${i + 1}`;
      desiredIds.add(tid);
      if (!session.teams.has(tid)) {
        session.teams.set(tid, createTeamRecord(i, merged.difficulty));
      }
    }

    // Relocate players from removed companies
    for (const [tid, team] of Array.from(session.teams.entries())) {
      if (!desiredIds.has(tid)) {
        for (const role of DEPARTMENT_ORDER) {
          const pid = team.humanSeats[role];
          if (pid) {
            const p = session.players.get(pid);
            if (p) {
              p.teamId = null;
              p.role = null;
            }
          }
        }
        session.teams.delete(tid);
      }
    }

    // Reassign any unseated human players to open seats
    for (const player of session.players.values()) {
      if (!player.teamId || !player.role || !session.teams.has(player.teamId)) {
        const open = this.findFirstOpenSeat(session);
        if (open) {
          const t = session.teams.get(open.teamId)!;
          t.humanSeats[open.role] = player.playerId;
          player.teamId = open.teamId;
          player.role = open.role;
        }
      }
    }

    // Sync lobby starting cash to selected difficulty
    const targetCash = DIFFICULTY_CASH_MAP[merged.difficulty];
    for (const team of session.teams.values()) {
      team.state.cashSar = targetCash;
    }

    session.updatedAt = Date.now();
    this.storage.markDirty();
    this.hooks.onRoomChanged?.(session.roomCode);
    this.hooks.onPublicListChanged?.();
    return { ok: true, session };
  }

  setReady(
    roomCode: string,
    playerId: string,
    ready: boolean
  ): { ok: true; session: RoomSession } | { ok: false; errorAr: string } {
    const session = this.getSession(roomCode);
    if (!session) {
      return { ok: false, errorAr: 'الجلسة غير موجودة.' };
    }
    const player = session.players.get(playerId);
    if (!player) {
      return { ok: false, errorAr: 'اللاعب غير موجود في الجلسة.' };
    }

    if (session.phase === 'LOBBY') {
      player.ready = player.playerId === session.hostPlayerId ? true : ready;
      session.updatedAt = Date.now();
      this.storage.markDirty();
      this.hooks.onRoomChanged?.(session.roomCode);
      return { ok: true, session };
    }

    if (session.phase === 'ROUND_RESULTS') {
      player.ready = ready;
      session.updatedAt = Date.now();
      this.storage.markDirty();

      const connectedHumans = Array.from(session.players.values()).filter(
        (p) => p.socketId !== null
      );
      if (connectedHumans.length > 0 && connectedHumans.every((p) => p.ready)) {
        this.advanceFromResults(session.roomCode);
      } else {
        this.hooks.onRoomChanged?.(session.roomCode);
      }
      return { ok: true, session };
    }

    return { ok: false, errorAr: 'تبديل الجاهزية غير متاح في هذه المرحلة.' };
  }

  kickPlayer(
    roomCode: string,
    hostPlayerId: string,
    targetPlayerId: string
  ): { ok: true; session: RoomSession } | { ok: false; errorAr: string } {
    const session = this.getSession(roomCode);
    if (!session) {
      return { ok: false, errorAr: 'الجلسة غير موجودة.' };
    }
    if (session.hostPlayerId !== hostPlayerId) {
      return { ok: false, errorAr: 'صاحب الجلسة فقط يمكنه طرد اللاعبين.' };
    }
    if (targetPlayerId === hostPlayerId) {
      return { ok: false, errorAr: 'لا يمكنك طرد نفسك.' };
    }

    const target = session.players.get(targetPlayerId);
    if (!target) {
      return { ok: false, errorAr: 'اللاعب غير موجود.' };
    }

    this.clearDisconnectTimer(session.roomCode, targetPlayerId);
    const kickedSocketId = target.socketId;
    const kickedName = target.nickname;

    this.releasePlayerSeat(session, target);
    session.players.delete(targetPlayerId);
    session.updatedAt = Date.now();
    this.storage.markDirty();

    if (kickedSocketId) {
      this.hooks.onPlayerKicked?.(
        kickedSocketId,
        session.roomCode,
        'تم إبعادك من الجلسة بواسطة صاحب الغرفة.'
      );
    }

    this.hooks.onRoomNotice?.(
      session.roomCode,
      makeNotice('kicked', `غادر ${kickedName} الجلسة`)
    );
    this.hooks.onRoomChanged?.(session.roomCode);
    if (session.phase === 'LOBBY') {
      this.hooks.onPublicListChanged?.();
    }
    return { ok: true, session };
  }

  shuffleSeats(
    roomCode: string,
    hostPlayerId: string
  ): { ok: true; session: RoomSession } | { ok: false; errorAr: string } {
    const session = this.getSession(roomCode);
    if (!session) {
      return { ok: false, errorAr: 'الجلسة غير موجودة.' };
    }
    if (session.hostPlayerId !== hostPlayerId) {
      return { ok: false, errorAr: 'صاحب الجلسة فقط يمكنه توزيع المقاعد عشوائياً.' };
    }
    if (session.phase !== 'LOBBY') {
      return { ok: false, errorAr: 'التوزيع العشوائي متاح في ردهة الانتظار فقط.' };
    }

    const activePlayers = Array.from(session.players.values());
    if (activePlayers.length === 0) {
      return { ok: false, errorAr: 'لا يوجد لاعبون لتوزيعهم.' };
    }

    const allSlots: Array<{ teamId: string; role: DepartmentRole }> = [];
    for (const team of session.teams.values()) {
      team.humanSeats = createEmptyHumanSeats();
      for (const role of DEPARTMENT_ORDER) {
        allSlots.push({ teamId: team.state.teamId, role });
      }
    }

    for (let i = allSlots.length - 1; i > 0; i--) {
      const j = crypto.randomInt(0, i + 1);
      const tmp = allSlots[i]!;
      allSlots[i] = allSlots[j]!;
      allSlots[j] = tmp;
    }

    activePlayers.forEach((player, idx) => {
      const slot = allSlots[idx];
      if (!slot) {
        player.teamId = null;
        player.role = null;
        return;
      }
      const team = session.teams.get(slot.teamId);
      if (team) {
        team.humanSeats[slot.role] = player.playerId;
        player.teamId = slot.teamId;
        player.role = slot.role;
      }
    });

    session.updatedAt = Date.now();
    this.storage.markDirty();
    this.hooks.onRoomNotice?.(
      session.roomCode,
      makeNotice('info', 'تم توزيع المقاعد والإدارات عشوائياً بين اللاعبين')
    );
    this.hooks.onRoomChanged?.(session.roomCode);
    return { ok: true, session };
  }

  transferHost(
    roomCode: string,
    hostPlayerId: string,
    targetPlayerId: string
  ): { ok: true; session: RoomSession } | { ok: false; errorAr: string } {
    const session = this.getSession(roomCode);
    if (!session) {
      return { ok: false, errorAr: 'الجلسة غير موجودة.' };
    }
    if (session.hostPlayerId !== hostPlayerId) {
      return { ok: false, errorAr: 'صاحب الجلسة فقط يمكنه نقل الإدارة.' };
    }
    if (targetPlayerId === hostPlayerId) {
      return { ok: false, errorAr: 'أنت تدير الجلسة بالفعل.' };
    }
    const target = session.players.get(targetPlayerId);
    if (!target || target.socketId === null) {
      return { ok: false, errorAr: 'اللاعب المستهدف غير متصل حالياً.' };
    }

    session.hostPlayerId = target.playerId;
    target.ready = true;
    session.updatedAt = Date.now();
    this.storage.markDirty();
    this.hooks.onRoomNotice?.(
      session.roomCode,
      makeNotice('host_migrated', `نقل المضيف إدارة الجلسة إلى ${target.nickname}`)
    );
    this.hooks.onRoomChanged?.(session.roomCode);
    if (session.phase === 'LOBBY') {
      this.hooks.onPublicListChanged?.();
    }
    return { ok: true, session };
  }

  addChatMessage(
    roomCode: string,
    playerId: string,
    rawText: string
  ): { ok: true; message: LobbyChatMessage } | { ok: false; errorAr: string } {
    const session = this.getSession(roomCode);
    if (!session) {
      return { ok: false, errorAr: 'الجلسة غير موجودة.' };
    }
    const player = session.players.get(playerId);
    if (!player) {
      return { ok: false, errorAr: 'يجب الانضمام إلى الجلسة لإرسال الرسائل.' };
    }
    const text = rawText.trim().slice(0, 180);
    if (!text) {
      return { ok: false, errorAr: 'الرسالة فارغة.' };
    }

    const message: LobbyChatMessage = {
      id: `chat-${Date.now()}-${crypto.randomInt(100, 999)}`,
      playerId: player.playerId,
      nickname: player.nickname,
      text,
      createdAt: Date.now(),
    };
    session.chatMessages.push(message);
    if (session.chatMessages.length > 40) {
      session.chatMessages = session.chatMessages.slice(-40);
    }
    session.updatedAt = Date.now();
    this.storage.markDirty();
    this.hooks.onRoomChanged?.(session.roomCode);
    return { ok: true, message };
  }

  leaveRoom(roomCode: string, playerId: string): void {
    const session = this.getSession(roomCode);
    if (!session) return;

    const player = session.players.get(playerId);
    if (!player) return;

    this.clearDisconnectTimer(session.roomCode, playerId);
    const departedName = player.nickname;
    const departedRole = player.role;
    const departedTeamId = player.teamId;

    this.releasePlayerSeat(session, player);
    session.players.delete(playerId);

    // If game is running and fillWithBots is ON, assign the vacated seat to Smart Bot
    if (session.phase !== 'LOBBY' && session.settings.fillWithBots && departedTeamId && departedRole) {
      const team = session.teams.get(departedTeamId);
      if (team) {
        team.botRoles.add(departedRole);
      }
    }

    if (session.players.size === 0) {
      this.forceDeleteRoom(session.roomCode);
      return;
    }

    // Check if any connected humans remain
    const anyConnected = Array.from(session.players.values()).some((p) => p.socketId !== null);
    if (!anyConnected && session.phase === 'LOBBY') {
      this.forceDeleteRoom(session.roomCode);
      return;
    }

    this.migrateHostIfNeeded(session, playerId);
    session.updatedAt = Date.now();
    this.storage.markDirty();

    this.hooks.onRoomNotice?.(
      session.roomCode,
      makeNotice('player_left', `غادر ${departedName} الطاولة`)
    );

    if (session.phase === 'PLANNING') {
      this.scheduleBotAutopilot(session.roomCode);
      this.checkEarlyRoundCompletion(session);
    } else if (session.phase === 'ROUND_RESULTS') {
      const connectedHumans = Array.from(session.players.values()).filter(
        (p) => p.socketId !== null
      );
      if (connectedHumans.length > 0 && connectedHumans.every((p) => p.ready)) {
        this.advanceFromResults(session.roomCode);
        return;
      }
    }

    this.hooks.onRoomChanged?.(session.roomCode);
    if (session.phase === 'LOBBY') {
      this.hooks.onPublicListChanged?.();
    }
  }

  handleDisconnect(socketId: string): void {
    for (const session of Array.from(this.sessions.values())) {
      for (const player of Array.from(session.players.values())) {
        if (player.socketId !== socketId) continue;

        player.socketId = null;
        player.lastSeenAt = Date.now();
        session.updatedAt = Date.now();
        this.storage.markDirty();

        const key = this.disconnectKey(session.roomCode, player.playerId);
        this.clearDisconnectTimer(session.roomCode, player.playerId);

        const graceMs =
          session.phase === 'LOBBY'
            ? this.timing.lobbyDisconnectGraceMs
            : this.timing.gameDisconnectGraceMs;

        const timer = setTimeout(() => {
          this.disconnectTimers.delete(key);
          this.finalizePlayerDisconnect(session.roomCode, player.playerId);
        }, graceMs);
        timer.unref();
        this.disconnectTimers.set(key, timer);

        this.hooks.onRoomChanged?.(session.roomCode);
      }
    }
  }

  private finalizePlayerDisconnect(roomCode: string, playerId: string): void {
    const session = this.getSession(roomCode);
    if (!session) return;
    const player = session.players.get(playerId);
    if (!player || player.socketId !== null) return;

    if (session.phase === 'LOBBY') {
      this.leaveRoom(roomCode, playerId);
      return;
    }

    // During active game: check if any connected human remains at all
    const remainingConnected = Array.from(session.players.values()).filter(
      (p) => p.socketId !== null
    );
    if (remainingConnected.length === 0) {
      this.forceDeleteRoom(roomCode);
      return;
    }

    // Migrate host if disconnected host did not return in time
    this.migrateHostIfNeeded(session, playerId);

    // Let Smart Bot take over disconnected seat during PLANNING if fillWithBots or disconnected
    if (player.teamId && player.role) {
      const team = session.teams.get(player.teamId);
      if (team) {
        team.botRoles.add(player.role);
      }
    }

    if (session.phase === 'PLANNING') {
      this.applyBotsToSession(session);
      this.checkEarlyRoundCompletion(session);
    } else if (session.phase === 'ROUND_RESULTS') {
      if (remainingConnected.every((p) => p.ready)) {
        this.advanceFromResults(session.roomCode);
        return;
      }
    }

    this.hooks.onRoomChanged?.(session.roomCode);
  }

  startGame(
    roomCode: string,
    hostPlayerId: string
  ): { ok: true; session: RoomSession } | { ok: false; errorAr: string } {
    const session = this.getSession(roomCode);
    if (!session) {
      return { ok: false, errorAr: 'الجلسة غير موجودة.' };
    }
    if (session.hostPlayerId !== hostPlayerId) {
      return { ok: false, errorAr: 'صاحب الجلسة فقط يمكنه بدء اللعبة.' };
    }
    if (session.phase !== 'LOBBY') {
      return { ok: false, errorAr: 'بدأت اللعبة بالفعل.' };
    }

    const connectedHumans = Array.from(session.players.values()).filter(
      (p) => p.socketId !== null && p.teamId && p.role
    );
    if (connectedHumans.length === 0) {
      return { ok: false, errorAr: 'يجب جلوس لاعب واحد على الأقل لبدء اللعبة.' };
    }

    if (!session.settings.fillWithBots) {
      for (const team of session.teams.values()) {
        for (const role of DEPARTMENT_ORDER) {
          const pid = team.humanSeats[role];
          const p = pid ? session.players.get(pid) : undefined;
          if (!p || p.socketId === null) {
            return {
              ok: false,
              errorAr:
                'يجب إشغال جميع المقاعد أو تفعيل خيار ملء المقاعد بالذكاء الاصطناعي قبل البدء.',
            };
          }
        }
      }
    }

    // Generate fresh scenario seed & Round-1 randomized market opening (shared across companies)
    session.scenarioSeed = crypto.randomBytes(6).toString('hex');
    const openingScenario = pickOpeningScenario(
      session.scenarioSeed,
      session.settings.eventIntensity
    );

    // Assign unoccupied seats to Smart AI Bots (when fillWithBots is ON)
    for (const team of session.teams.values()) {
      team.botRoles.clear();
      for (const role of DEPARTMENT_ORDER) {
        const pid = team.humanSeats[role];
        const human = pid ? session.players.get(pid) : undefined;
        if (!human || human.socketId === null) {
          if (session.settings.fillWithBots) {
            team.botRoles.add(role);
          }
        }
      }
      team.state.round = 1;
      team.state.approvals = createEmptyApprovals();
      team.state.activeModifiers = clampAiModifiers(openingScenario.modifiers);
      team.state.activeNarrativeAr = openingScenario.storySummaryAr;
      team.state.activeBreakingHeadlineAr = openingScenario.breakingHeadlineAr;
      team.state.activePrivateChallenge = openingScenario.privateChallenge;
    }

    const wasFeatured = session.featuredSlot !== null;
    session.featuredSlot = null;
    session.round = 1;
    session.phase = 'PLANNING';
    session.phaseEndsAt = Date.now() + session.settings.roundDurationMinutes * 60_000;
    session.breakingNews.unshift(openingScenario.breakingHeadlineAr);
    session.breakingNews = session.breakingNews.slice(0, 12);
    session.updatedAt = Date.now();
    this.storage.markDirty();

    if (wasFeatured) {
      this.ensureFeaturedLobbies();
    }

    this.schedulePlanningTimer(session);
    this.scheduleBotAutopilot(session.roomCode);

    this.hooks.onRoomChanged?.(session.roomCode);
    this.hooks.onPublicListChanged?.();
    return { ok: true, session };
  }

  private schedulePlanningTimer(session: RoomSession): void {
    this.clearPhaseTimer(session.roomCode);
    if (!session.phaseEndsAt) return;
    const delay = Math.max(50, session.phaseEndsAt - Date.now());
    const timer = setTimeout(() => {
      this.phaseTimers.delete(session.roomCode);
      void this.settleCurrentRound(session.roomCode);
    }, delay);
    timer.unref();
    this.phaseTimers.set(session.roomCode, timer);
  }

  private scheduleResultsTimer(session: RoomSession): void {
    this.clearPhaseTimer(session.roomCode);
    if (!session.phaseEndsAt) return;
    const delay = Math.max(50, session.phaseEndsAt - Date.now());
    const timer = setTimeout(() => {
      this.phaseTimers.delete(session.roomCode);
      this.advanceFromResults(session.roomCode);
    }, delay);
    timer.unref();
    this.phaseTimers.set(session.roomCode, timer);
  }

  private scheduleBotAutopilot(roomCode: string): void {
    this.clearBotTimer(roomCode);
    if (this.timing.botThinkDelayMs <= 0) {
      const session = this.getSession(roomCode);
      if (session && session.phase === 'PLANNING') {
        this.applyBotsToSession(session);
        this.hooks.onRoomChanged?.(session.roomCode);
      }
      return;
    }

    const timer = setTimeout(() => {
      this.botTimers.delete(roomCode);
      const session = this.getSession(roomCode);
      if (!session || session.phase !== 'PLANNING') return;
      this.applyBotsToSession(session);
      this.hooks.onRoomChanged?.(session.roomCode);
    }, this.timing.botThinkDelayMs);
    timer.unref();
    this.botTimers.set(roomCode, timer);
  }

  private applyBotsToSession(session: RoomSession): void {
    for (const team of session.teams.values()) {
      if (team.botRoles.size === 0) continue;
      const nextDraft = computeSmartBotDraft(team.state, team.botRoles);
      team.state.draft = nextDraft;

      const preview = evaluateDraftPreview(team.state, team.state.draft);
      for (const botRole of team.botRoles) {
        team.state.approvals[botRole] = preview.canApprove;
      }
    }
  }

  applyDepartmentPatch<R extends DepartmentRole>(
    roomCode: string,
    playerId: string,
    role: R,
    patch: Partial<TeamDraft[R]>
  ): { ok: true; changed: boolean; session: RoomSession } | { ok: false; errorAr: string } {
    const session = this.getSession(roomCode);
    if (!session) {
      return { ok: false, errorAr: 'الجلسة غير موجودة.' };
    }
    if (session.phase !== 'PLANNING') {
      return { ok: false, errorAr: 'تعديل القرارات متاح فقط أثناء مرحلة التخطيط.' };
    }

    const player = session.players.get(playerId);
    if (!player || !player.teamId || player.role !== role) {
      return { ok: false, errorAr: 'غير مصرح بتعديل قرارات قسم آخر.' };
    }

    const team = session.teams.get(player.teamId);
    if (!team) {
      return { ok: false, errorAr: 'الشركة غير موجودة.' };
    }

    const currentSlice = team.state.draft[role];
    const nextSlice = {
      ...currentSlice,
      ...patch,
    } as TeamDraft[R];

    const changed = JSON.stringify(currentSlice) !== JSON.stringify(nextSlice);
    if (!changed) {
      return { ok: true, changed: false, session };
    }

    team.state.draft = {
      ...team.state.draft,
      [role]: nextSlice,
    };

    const hadHumanApprovals = DEPARTMENT_ORDER.some(
      (r) => !team.botRoles.has(r) && team.state.approvals[r]
    );
    team.state.approvals = createEmptyApprovals();
    team.state.lastChangeToast = {
      id: `toast-${Date.now()}-${crypto.randomInt(100, 999)}`,
      department: role,
      summaryAr: hadHumanApprovals
        ? `عدّل ${player.nickname} (${DEPARTMENT_LABELS_AR[role]}) القرارات — أعيد فتح الاعتمادات`
        : `تحديث مباشر من ${player.nickname} (${DEPARTMENT_LABELS_AR[role]})`,
      affectedDepartments: getAffectedDepartments(role),
      timestamp: Date.now(),
    };

    // Recompute smart bot decisions around the human's updated numbers
    if (team.botRoles.size > 0) {
      team.state.draft = computeSmartBotDraft(team.state, team.botRoles);
      const preview = evaluateDraftPreview(team.state, team.state.draft);
      for (const botRole of team.botRoles) {
        team.state.approvals[botRole] = preview.canApprove;
      }
    }

    session.updatedAt = Date.now();
    this.storage.markDirty();
    this.hooks.onRoomChanged?.(session.roomCode);
    return { ok: true, changed: true, session };
  }

  setApproval(
    roomCode: string,
    playerId: string,
    approved: boolean
  ):
    | { ok: true; session: RoomSession }
    | { ok: false; errorAr: string; blockingErrors?: BlockingError[] } {
    const session = this.getSession(roomCode);
    if (!session) {
      return { ok: false, errorAr: 'الجلسة غير موجودة.' };
    }
    if (session.phase !== 'PLANNING') {
      return { ok: false, errorAr: 'الختم والاعتماد متاحان فقط أثناء مرحلة التخطيط.' };
    }

    const player = session.players.get(playerId);
    if (!player || !player.teamId || !player.role) {
      return { ok: false, errorAr: 'اللاعب غير جالس على أي مقعد.' };
    }

    const team = session.teams.get(player.teamId);
    if (!team) {
      return { ok: false, errorAr: 'الشركة غير موجودة.' };
    }

    if (approved) {
      const preview = evaluateDraftPreview(team.state, team.state.draft);
      if (!preview.canApprove) {
        return {
          ok: false,
          errorAr: preview.blockingErrors[0]?.messageAr ?? 'توجد قيود مالية تمنع ختم الخطة.',
          blockingErrors: preview.blockingErrors,
        };
      }
    }

    team.state.approvals[player.role] = approved;
    session.updatedAt = Date.now();
    this.storage.markDirty();

    const settledEarly = this.checkEarlyRoundCompletion(session);
    if (!settledEarly) {
      this.hooks.onRoomChanged?.(session.roomCode);
    }
    return { ok: true, session };
  }

  private checkEarlyRoundCompletion(session: RoomSession): boolean {
    if (session.phase !== 'PLANNING' || session.settling) return false;

    const connectedHumans = Array.from(session.players.values()).filter(
      (p) => p.socketId !== null && p.teamId && p.role
    );
    if (connectedHumans.length === 0) return false;

    // Ensure every connected human has approved their role
    for (const human of connectedHumans) {
      const team = session.teams.get(human.teamId!);
      if (!team || !team.state.approvals[human.role!]) {
        return false;
      }
    }

    // Ensure every company has valid non-blocking draft (and re-apply bots if needed)
    for (const team of session.teams.values()) {
      if (team.botRoles.size > 0) {
        const preview = evaluateDraftPreview(team.state, team.state.draft);
        if (!preview.canApprove) {
          team.state.draft = computeSmartBotDraft(team.state, team.botRoles);
        }
        const postPreview = evaluateDraftPreview(team.state, team.state.draft);
        if (!postPreview.canApprove) return false;
        for (const botRole of team.botRoles) {
          team.state.approvals[botRole] = true;
        }
      } else {
        const preview = evaluateDraftPreview(team.state, team.state.draft);
        if (!preview.canApprove) return false;
      }
    }

    void this.settleCurrentRound(session.roomCode);
    return true;
  }

  async settleCurrentRound(roomCode: string): Promise<RoomSession | undefined> {
    const session = this.getSession(roomCode);
    if (!session || session.phase !== 'PLANNING' || session.settling) {
      return session;
    }

    session.settling = true;
    this.clearPhaseTimer(session.roomCode);
    this.clearBotTimer(session.roomCode);
    session.phase = 'AI_PROCESSING';
    session.phaseEndsAt = null;
    session.updatedAt = Date.now();
    this.hooks.onRoomChanged?.(session.roomCode);

    try {
      const teamEntries = Array.from(session.teams.values());
      const isFinalRound = session.round >= session.settings.totalRounds;

      await Promise.all(
        teamEntries.map(async (teamRecord) => {
          // Allow bot roles & temporarily disconnected human seats to auto-fix blocking errors before settlement
          const autoRoles = new Set<DepartmentRole>(teamRecord.botRoles);
          for (const role of DEPARTMENT_ORDER) {
            const pid = teamRecord.humanSeats[role];
            const human = pid ? session.players.get(pid) : undefined;
            if (!human || human.socketId === null) {
              autoRoles.add(role);
            }
          }
          if (autoRoles.size > 0) {
            teamRecord.state.draft = computeSmartBotDraft(teamRecord.state, autoRoles);
          }

          // Guard settlement on timer expiry: repair any unapproved/invalid or over-limit draft
          const cleanDraft = sanitizeDraftForTimeoutSettlement(
            teamRecord.state,
            teamRecord.state.draft
          );
          teamRecord.state.draft = cleanDraft;

          const settled = settleRound(teamRecord.state, cleanDraft, session.scenarioSeed);
          const aiResult = await evaluateTeamEconomy(
            this.aiDirectorUrl,
            settled.nextState,
            settled.report,
            session.roomCode,
            session.scenarioSeed,
            session.settings.eventIntensity
          );

          teamRecord.state = {
            ...settled.nextState,
            round: session.round,
            isCompleted: isFinalRound,
            activeModifiers: clampAiModifiers(aiResult.modifiers),
            activeNarrativeAr: aiResult.storySummaryAr,
            activeBreakingHeadlineAr: aiResult.breakingHeadlineAr,
            activePrivateChallenge: aiResult.privateChallenge,
            lastChangeToast: null,
          };

          if (aiResult.breakingHeadlineAr) {
            session.breakingNews.unshift(
              `${teamRecord.state.teamName}: ${aiResult.breakingHeadlineAr}`
            );
          }
        })
      );

      for (const player of session.players.values()) {
        player.ready = false;
      }

      session.breakingNews = session.breakingNews.slice(0, 12);
      session.phase = 'ROUND_RESULTS';
      session.phaseEndsAt = Date.now() + this.timing.resultsDurationMs;
      session.updatedAt = Date.now();
      this.storage.markDirty();

      this.scheduleResultsTimer(session);
      this.hooks.onRoomChanged?.(session.roomCode);
      return session;
    } finally {
      session.settling = false;
    }
  }

  advanceFromResults(roomCode: string): RoomSession | undefined {
    const session = this.getSession(roomCode);
    if (!session || session.phase !== 'ROUND_RESULTS') {
      return session;
    }

    this.clearPhaseTimer(session.roomCode);

    if (session.round >= session.settings.totalRounds) {
      session.phase = 'FINAL_DEBRIEF';
      session.phaseEndsAt = null;
      for (const team of session.teams.values()) {
        team.state.isCompleted = true;
      }
      session.breakingNews.unshift(
        `ختام الجولات الـ ${session.settings.totalRounds}! النتائج النهائية وأوسمة التميز جاهزة.`
      );
    } else {
      session.round += 1;
      for (const team of session.teams.values()) {
        team.state.round = session.round;
        team.state.approvals = createEmptyApprovals();
        team.state.draft = resetOneShotDraftLeversForNewRound(team.state);
        team.state.lastChangeToast = null;
      }
      for (const player of session.players.values()) {
        player.ready = false;
      }
      session.phase = 'PLANNING';
      session.phaseEndsAt = Date.now() + session.settings.roundDurationMinutes * 60_000;
      session.breakingNews.unshift(
        `انطلاق الجولة ${session.round} من ${session.settings.totalRounds}.`
      );
      this.schedulePlanningTimer(session);
      this.scheduleBotAutopilot(session.roomCode);
    }

    session.breakingNews = session.breakingNews.slice(0, 12);
    session.updatedAt = Date.now();
    this.storage.markDirty();
    this.hooks.onRoomChanged?.(session.roomCode);
    return session;
  }

  playAgain(
    roomCode: string,
    hostPlayerId: string
  ): { ok: true; session: RoomSession } | { ok: false; errorAr: string } {
    const session = this.getSession(roomCode);
    if (!session) {
      return { ok: false, errorAr: 'الجلسة غير موجودة.' };
    }
    if (session.hostPlayerId !== hostPlayerId) {
      return { ok: false, errorAr: 'صاحب الجلسة فقط يمكنه إعادة اللعب.' };
    }
    if (session.phase !== 'FINAL_DEBRIEF') {
      return { ok: false, errorAr: 'إعادة اللعب متاحة بعد انتهاء الجلسة فقط.' };
    }

    this.clearPhaseTimer(session.roomCode);
    this.clearBotTimer(session.roomCode);

    const startCash = DIFFICULTY_CASH_MAP[session.settings.difficulty];
    let idx = 0;
    for (const team of session.teams.values()) {
      const freshState = createInitialTeamState(team.state.teamId, team.state.teamName);
      freshState.cashSar = startCash;
      team.state = freshState;
      team.botRoles.clear();
      idx += 1;
    }
    void idx;

    for (const player of session.players.values()) {
      player.ready = player.playerId === session.hostPlayerId;
    }

    session.phase = 'LOBBY';
    session.round = 1;
    session.phaseEndsAt = null;
    session.breakingNews = [
      `تمت تهيئة جلسة جديدة في «${session.settings.roomName}» — استعدوا للجولة الأولى!`,
    ];
    session.updatedAt = Date.now();
    this.storage.markDirty();

    this.hooks.onRoomChanged?.(session.roomCode);
    this.hooks.onPublicListChanged?.();
    return { ok: true, session };
  }

  getPublicRooms(): PublicRoomListing[] {
    const list: PublicRoomListing[] = [];
    for (const session of this.sessions.values()) {
      if (session.settings.visibility !== 'public') continue;
      if (session.phase !== 'LOBBY') continue;

      const connectedHumans = Array.from(session.players.values()).filter(
        (p) => p.socketId !== null
      );
      if (connectedHumans.length === 0 && session.featuredSlot === null) continue;

      const host = session.players.get(session.hostPlayerId);
      list.push({
        roomCode: session.roomCode,
        roomName: session.settings.roomName,
        hostNickname:
          host?.nickname ?? connectedHumans[0]?.nickname ?? 'غرفة عامة مفتوحة',
        gameMode: session.settings.gameMode,
        companyCount: session.settings.companyCount,
        humanCount: session.players.size,
        maxPlayers: session.settings.companyCount * 4,
        roundDurationMinutes: session.settings.roundDurationMinutes,
        totalRounds: session.settings.totalRounds,
        difficulty: session.settings.difficulty,
        eventIntensity: session.settings.eventIntensity,
        fillWithBots: session.settings.fillWithBots,
        isFeatured: session.featuredSlot !== null,
        createdAt: session.createdAt,
      });
    }

    return list.sort((a, b) => {
      if ((a.humanCount > 0) !== (b.humanCount > 0)) {
        return a.humanCount > 0 ? -1 : 1;
      }
      if (a.isFeatured !== b.isFeatured) {
        return a.isFeatured ? -1 : 1;
      }
      return b.createdAt - a.createdAt;
    });
  }

  buildRoomStateForPlayer(session: RoomSession, playerId: string): RoomStatePayload {
    const player = session.players.get(playerId) ?? null;
    const teamList = Array.from(session.teams.values());
    const states = teamList.map((t) => t.state);

    const companies: CompanyLobbySnapshot[] = teamList.map((team) => {
      const preview = evaluateDraftPreview(team.state, team.state.draft);
      const seats = {} as Record<DepartmentRole, LobbySeatSnapshot>;

      for (const role of DEPARTMENT_ORDER) {
        const pid = team.humanSeats[role];
        const occupant = pid ? session.players.get(pid) : undefined;
        const isBot =
          team.botRoles.has(role) ||
          (session.phase === 'LOBBY' && !occupant && session.settings.fillWithBots);

        seats[role] = {
          role,
          playerId: occupant ? occupant.playerId : isBot ? `bot:${team.state.teamId}:${role}` : null,
          nickname: occupant ? occupant.nickname : isBot ? 'مساعد ذكي' : null,
          isHost: Boolean(occupant && occupant.playerId === session.hostPlayerId),
          isBot,
          connected: occupant ? occupant.socketId !== null : isBot,
          ready: occupant ? occupant.ready : isBot,
        };
      }

      const lastReport = team.state.history.at(-1) ?? null;
      return {
        teamId: team.state.teamId,
        teamName: team.state.teamName,
        seats,
        allApproved: DEPARTMENT_ORDER.every((r) => team.state.approvals[r]),
        hasBlockingError: !preview.canApprove,
        score: computeTeamScore(team.state),
        cashSar: team.state.cashSar,
        lastActualMarginPct: lastReport ? lastReport.metrics.actualProfitMarginPct : null,
      };
    });

    const players: RoomPlayerInfo[] = Array.from(session.players.values())
      .map((p) => ({
        playerId: p.playerId,
        nickname: p.nickname,
        isHost: p.playerId === session.hostPlayerId,
        isBot: false,
        connected: p.socketId !== null,
        ready: p.ready,
        teamId: p.teamId,
        role: p.role,
        joinedAt: p.joinedAt,
      }))
      .sort((a, b) => a.joinedAt - b.joinedAt);

    const myTeamRecord = player?.teamId ? session.teams.get(player.teamId) ?? null : null;
    const myTeamState = myTeamRecord?.state ?? null;
    const myPreview = myTeamState ? evaluateDraftPreview(myTeamState, myTeamState.draft) : null;

    const connectedHumans = Array.from(session.players.values()).filter((p) => p.socketId !== null);
    const nextRoundReadyCount = connectedHumans.filter((p) => p.ready).length;

    return {
      roomCode: session.roomCode,
      settings: { ...session.settings },
      phase: session.phase,
      round: session.round,
      totalRounds: session.settings.totalRounds,
      phaseEndsAt: session.phaseEndsAt,
      serverNow: Date.now(),
      hostPlayerId: session.hostPlayerId,
      players,
      companies,
      myPlayerId: playerId,
      myTeamId: player?.teamId ?? null,
      myRole: player?.role ?? null,
      team: myTeamState,
      preview: myPreview,
      leaderboard: computeLeaderboard(states),
      departmentAwards: computeDepartmentAwards(states),
      breakingHeadlineAr:
        myTeamState?.activeBreakingHeadlineAr ||
        session.breakingNews[0] ||
        'إيرادي — مجلس الإدارة',
      nextRoundReadyCount,
      nextRoundHumanCount: connectedHumans.length,
      chatMessages: [...session.chatMessages],
    };
  }
}
