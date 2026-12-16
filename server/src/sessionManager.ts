import crypto from 'node:crypto';
import {
  DEFAULT_AI_MODIFIERS,
  DEPARTMENT_LABELS_AR,
  DEPARTMENT_ORDER,
  TOTAL_ROUNDS,
  clampAiModifiers,
  computeDepartmentAwards,
  computeLeaderboard,
  computeTeamScore,
  createEmptyApprovals,
  createInitialTeamState,
  evaluateDraftPreview,
  settleRound,
} from '@iradi/shared';
import type {
  BlockingError,
  DepartmentRole,
  TeamDraft,
  TeamState,
} from '@iradi/shared';
import { evaluateTeamEconomy, testAiConnection } from './aiDirector.js';
import type { SnapshotStore } from './storage.js';
import type {
  AiConnectionTestResult,
  GameSession,
  GmRoomPayload,
  GmTeamSummary,
  PlayerSeat,
  TeamRecord,
  TeamRoomPayload,
} from './types.js';

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'IR';
  for (let i = 0; i < 4; i++) {
    out += chars[crypto.randomInt(0, chars.length)];
  }
  return out;
}

function generateToken(): string {
  return crypto.randomBytes(16).toString('hex');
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

export class SessionManager {
  private readonly sessions = new Map<string, GameSession>();
  private readonly storage: SnapshotStore;
  private readonly defaultAiDirectorUrl: string;

  constructor(storage: SnapshotStore, defaultAiDirectorUrl = '') {
    this.storage = storage;
    this.defaultAiDirectorUrl = defaultAiDirectorUrl;
    this.storage.attachProvider(() => this.sessions);
  }

  async init(): Promise<void> {
    const loaded = await this.storage.load();
    this.sessions.clear();
    for (const [code, session] of loaded.entries()) {
      this.sessions.set(code, session);
    }
  }

  getSessionsMap(): Map<string, GameSession> {
    return this.sessions;
  }

  getSession(roomCode: string): GameSession | undefined {
    return this.sessions.get(roomCode.trim().toUpperCase());
  }

  createRoom(pin: string, requestedCode?: string): GameSession {
    let code = requestedCode?.trim().toUpperCase() || generateRoomCode();
    if (!requestedCode) {
      while (this.sessions.has(code)) {
        code = generateRoomCode();
      }
    }
    const existing = this.sessions.get(code);
    if (existing) {
      if (existing.pin !== pin.trim()) {
        throw new Error('رمز الغرفة مستخدم مسبقاً برمز PIN مختلف.');
      }
      return existing;
    }

    const now = Date.now();
    const session: GameSession = {
      roomCode: code,
      pin: pin.trim(),
      phase: 'LOBBY',
      round: 1,
      createdAt: now,
      updatedAt: now,
      aiDirectorUrl: this.defaultAiDirectorUrl,
      aiStatus: {
        configured: Boolean(this.defaultAiDirectorUrl.trim()),
        connected: false,
        lastCheckedAt: null,
        lastLatencyMs: null,
        lastSource: 'none',
        messageAr: this.defaultAiDirectorUrl.trim()
          ? 'تم ضبط رابط AI Director؛ اضغط فحص الاتصال للتحقق.'
          : 'يعمل بالموجه الاقتصادي التلقائي (Fallback) حتى ربط رابط Colab Ollama.',
      },
      breakingNews: [
        'إيرادي مباشر: افتتاح غرفة المحاكاة — بانتظار انضمام الفرق والأقسام الأربعة.',
      ],
      teams: {},
    };

    this.sessions.set(code, session);
    this.storage.markDirty();
    void this.storage.flushNow();
    return session;
  }

  verifyGmPin(roomCode: string, pin: string): GameSession | null {
    const session = this.getSession(roomCode);
    if (!session) return null;
    if (session.pin !== pin.trim()) return null;
    return session;
  }

  joinTeam(params: {
    roomCode: string;
    teamId: string;
    teamName?: string;
    role: DepartmentRole;
    playerToken?: string;
    socketId: string;
  }):
    | { ok: true; session: GameSession; team: TeamRecord; seat: PlayerSeat }
    | { ok: false; errorAr: string } {
    const session = this.getSession(params.roomCode);
    if (!session) {
      return { ok: false, errorAr: 'الغرفة غير موجودة. تأكد من رمز الغرفة الصحيح.' };
    }

    const cleanTeamId = params.teamId.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-');
    if (!cleanTeamId) {
      return { ok: false, errorAr: 'معرّف الفريق غير صالح.' };
    }

    let team = session.teams[cleanTeamId];
    if (!team) {
      if (session.phase === 'FINAL_DEBRIEF') {
        return { ok: false, errorAr: 'انتهت المحاكاة في هذه الغرفة.' };
      }
      const displayName = params.teamName?.trim() || `فريق ${cleanTeamId}`;
      team = {
        state: createInitialTeamState(cleanTeamId, displayName),
        isSoloTest: false,
        seats: {},
      };
      // Align new late-joining team to current session round if joined during round 1
      team.state.round = session.round;
      session.teams[cleanTeamId] = team;
    } else if (params.teamName?.trim() && !team.isSoloTest) {
      // Allow setting display name if team only has default placeholder name
      if (team.state.teamName.startsWith('فريق ')) {
        team.state.teamName = params.teamName.trim();
      }
    }

    const existingSeat = team.seats[params.role];
    if (existingSeat) {
      const sameToken = Boolean(params.playerToken && existingSeat.playerToken === params.playerToken);
      const seatIsOffline = existingSeat.socketId === null || existingSeat.socketId === params.socketId;
      if (!sameToken && !seatIsOffline && !team.isSoloTest) {
        return {
          ok: false,
          errorAr: `مقعد ${DEPARTMENT_LABELS_AR[params.role]} مشغول حالياً من لاعب آخر متصل.`,
        };
      }
      existingSeat.socketId = params.socketId;
      existingSeat.lastSeenAt = Date.now();
      session.updatedAt = Date.now();
      this.storage.markDirty();
      void this.storage.flushNow();
      return { ok: true, session, team, seat: existingSeat };
    }

    const newSeat: PlayerSeat = {
      playerToken: params.playerToken || generateToken(),
      roomCode: session.roomCode,
      teamId: cleanTeamId,
      role: params.role,
      socketId: params.socketId,
      lastSeenAt: Date.now(),
    };
    team.seats[params.role] = newSeat;
    session.updatedAt = Date.now();
    this.storage.markDirty();
    void this.storage.flushNow();
    return { ok: true, session, team, seat: newSeat };
  }

  spawnSoloTestTeam(
    roomCode: string,
    teamName = 'فريق الاختبار الفردي'
  ): {
    session: GameSession;
    teamId: string;
    teamName: string;
    roleTokens: Record<DepartmentRole, string>;
  } {
    const session = this.getSession(roomCode);
    if (!session) {
      throw new Error('الغرفة غير موجودة.');
    }
    const suffix = crypto.randomInt(100, 999);
    const teamId = `solo-${suffix}`;
    const state = createInitialTeamState(teamId, teamName.trim() || 'فريق الاختبار الفردي');
    state.round = session.round;

    const roleTokens = {} as Record<DepartmentRole, string>;
    const seats: TeamRecord['seats'] = {};
    for (const role of DEPARTMENT_ORDER) {
      const token = generateToken();
      roleTokens[role] = token;
      seats[role] = {
        playerToken: token,
        roomCode: session.roomCode,
        teamId,
        role,
        socketId: null,
        lastSeenAt: Date.now(),
      };
    }

    session.teams[teamId] = {
      state,
      isSoloTest: true,
      seats,
    };
    session.updatedAt = Date.now();
    this.storage.markDirty();
    void this.storage.flushNow();

    return {
      session,
      teamId,
      teamName: state.teamName,
      roleTokens,
    };
  }

  switchSoloRole(
    roomCode: string,
    teamId: string,
    socketId: string,
    newRole: DepartmentRole
  ): { ok: true; seat: PlayerSeat; team: TeamRecord } | { ok: false; errorAr: string } {
    const session = this.getSession(roomCode);
    const team = session?.teams[teamId];
    if (!session || !team) {
      return { ok: false, errorAr: 'الفريق غير موجود.' };
    }
    if (!team.isSoloTest) {
      return { ok: false, errorAr: 'تبديل الأقسام متاح فقط في وضع الاختبار الفردي.' };
    }

    for (const role of DEPARTMENT_ORDER) {
      const s = team.seats[role];
      if (s && s.socketId === socketId) {
        s.socketId = null;
      }
    }

    let targetSeat = team.seats[newRole];
    if (!targetSeat) {
      targetSeat = {
        playerToken: generateToken(),
        roomCode: session.roomCode,
        teamId,
        role: newRole,
        socketId,
        lastSeenAt: Date.now(),
      };
      team.seats[newRole] = targetSeat;
    } else {
      targetSeat.socketId = socketId;
      targetSeat.lastSeenAt = Date.now();
    }

    return { ok: true, seat: targetSeat, team };
  }

  disconnectSocket(socketId: string): Array<{ roomCode: string; teamId: string }> {
    const affected: Array<{ roomCode: string; teamId: string }> = [];
    for (const session of this.sessions.values()) {
      for (const [teamId, team] of Object.entries(session.teams)) {
        let changed = false;
        for (const role of DEPARTMENT_ORDER) {
          const seat = team.seats[role];
          if (seat && seat.socketId === socketId) {
            seat.socketId = null;
            seat.lastSeenAt = Date.now();
            changed = true;
          }
        }
        if (changed) {
          affected.push({ roomCode: session.roomCode, teamId });
        }
      }
    }
    return affected;
  }

  /**
   * Strict Role Isolation: ONLY mutates `draft[authenticatedRole]`.
   * Any effective modification automatically unlocks all 4 approvals (Auto-Unlock).
   */
  applyDepartmentPatch<R extends DepartmentRole>(
    roomCode: string,
    teamId: string,
    authenticatedRole: R,
    patch: Partial<TeamDraft[R]>
  ): { ok: true; changed: boolean; session: GameSession; team: TeamRecord } | { ok: false; errorAr: string } {
    const session = this.getSession(roomCode);
    const team = session?.teams[teamId];
    if (!session || !team) {
      return { ok: false, errorAr: 'الغرفة أو الفريق غير موجود.' };
    }
    if (session.phase !== 'PLANNING' && session.phase !== 'LOBBY') {
      return { ok: false, errorAr: 'لا يمكن تعديل القرارات أثناء تسوية الجولة أو بعد انتهائها.' };
    }

    const currentSlice = team.state.draft[authenticatedRole];
    const nextSlice = {
      ...currentSlice,
      ...patch,
    } as TeamDraft[R];

    const changed = JSON.stringify(currentSlice) !== JSON.stringify(nextSlice);
    if (!changed) {
      return { ok: true, changed: false, session, team };
    }

    team.state.draft = {
      ...team.state.draft,
      [authenticatedRole]: nextSlice,
    };

    const hadApprovals = DEPARTMENT_ORDER.some((r) => team.state.approvals[r]);
    team.state.approvals = createEmptyApprovals();
    team.state.lastChangeToast = {
      id: `toast-${Date.now()}-${crypto.randomInt(100, 999)}`,
      department: authenticatedRole,
      summaryAr: hadApprovals
        ? `عدّل قسم ${DEPARTMENT_LABELS_AR[authenticatedRole]} القرارات — تم فتح الاعتمادات لإعادة المراجعة`
        : `تحديث مباشر من قسم ${DEPARTMENT_LABELS_AR[authenticatedRole]}`,
      affectedDepartments: getAffectedDepartments(authenticatedRole),
      timestamp: Date.now(),
    };

    session.updatedAt = Date.now();
    this.storage.markDirty();
    return { ok: true, changed: true, session, team };
  }

  setApproval(
    roomCode: string,
    teamId: string,
    role: DepartmentRole,
    approved: boolean
  ):
    | { ok: true; session: GameSession; team: TeamRecord }
    | { ok: false; errorAr: string; blockingErrors?: BlockingError[] } {
    const session = this.getSession(roomCode);
    const team = session?.teams[teamId];
    if (!session || !team) {
      return { ok: false, errorAr: 'الغرفة أو الفريق غير موجود.' };
    }
    if (session.phase !== 'PLANNING') {
      return { ok: false, errorAr: 'الاعتماد متاح فقط خلال مرحلة التخطيط (PLANNING).' };
    }

    if (approved) {
      const preview = evaluateDraftPreview(team.state, team.state.draft);
      if (!preview.canApprove) {
        return {
          ok: false,
          errorAr: preview.blockingErrors[0]?.messageAr ?? 'توجد قيود مالية تمنع اعتماد الخطة.',
          blockingErrors: preview.blockingErrors,
        };
      }
    }

    team.state.approvals[role] = approved;
    session.updatedAt = Date.now();
    this.storage.markDirty();
    return { ok: true, session, team };
  }

  updateAiDirectorUrl(roomCode: string, aiDirectorUrl: string): GameSession {
    const session = this.getSession(roomCode);
    if (!session) throw new Error('الغرفة غير موجودة.');
    const trimmed = aiDirectorUrl.trim();
    session.aiDirectorUrl = trimmed;
    session.aiStatus = {
      ...session.aiStatus,
      configured: Boolean(trimmed),
      connected: false,
      messageAr: trimmed
        ? 'تم تحديث رابط AI Director. اضغط فحص الاتصال للتحقق من الجاهزية.'
        : 'تم مسح الرابط — سيعمل النظام بالموجه الاقتصادي البديل تلقائياً.',
    };
    session.updatedAt = Date.now();
    this.storage.markDirty();
    void this.storage.flushNow();
    return session;
  }

  async checkAiConnection(roomCode: string): Promise<AiConnectionTestResult> {
    const session = this.getSession(roomCode);
    if (!session) throw new Error('الغرفة غير موجودة.');

    const res = await testAiConnection(session.aiDirectorUrl);
    session.aiStatus = {
      configured: Boolean(session.aiDirectorUrl.trim()),
      connected: res.connected && res.hasIradiModel,
      lastCheckedAt: Date.now(),
      lastLatencyMs: res.latencyMs,
      lastSource: res.connected && res.hasIradiModel ? 'ollama' : 'fallback',
      messageAr: res.messageAr,
    };
    session.updatedAt = Date.now();
    this.storage.markDirty();
    return res;
  }

  startGame(roomCode: string): GameSession {
    const session = this.getSession(roomCode);
    if (!session) throw new Error('الغرفة غير موجودة.');
    session.phase = 'PLANNING';
    session.round = 1;
    session.breakingNews.unshift(
      'انطلاق الجولة الأولى: جميع الإدارات مطالبة بالتنسيق واعتماد الخطة قبل الإغلاق.'
    );
    session.breakingNews = session.breakingNews.slice(0, 12);
    session.updatedAt = Date.now();
    this.storage.markDirty();
    void this.storage.flushNow();
    return session;
  }

  async settleCurrentRound(
    roomCode: string,
    onProcessingStart?: (session: GameSession) => void
  ): Promise<GameSession> {
    const session = this.getSession(roomCode);
    if (!session) throw new Error('الغرفة غير موجودة.');
    if (session.phase !== 'PLANNING') {
      return session;
    }

    session.phase = 'AI_PROCESSING';
    session.updatedAt = Date.now();
    if (onProcessingStart) {
      onProcessingStart(session);
    }

    const teamEntries = Object.values(session.teams);
    let ollamaUsed = false;

    await Promise.all(
      teamEntries.map(async (teamRecord) => {
        const settled = settleRound(teamRecord.state, teamRecord.state.draft, session.roomCode);
        const aiResult = await evaluateTeamEconomy(
          session.aiDirectorUrl,
          settled.nextState,
          settled.report,
          session.roomCode
        );

        if (aiResult.source === 'ollama') {
          ollamaUsed = true;
        }

        teamRecord.state = {
          ...settled.nextState,
          activeModifiers: clampAiModifiers(aiResult.modifiers),
          activeNarrativeAr: aiResult.storySummaryAr,
          activeBreakingHeadlineAr: aiResult.breakingHeadlineAr,
          activePrivateChallenge: aiResult.privateChallenge,
          lastChangeToast: null,
        };

        if (aiResult.breakingHeadlineAr) {
          session.breakingNews.unshift(`${teamRecord.state.teamName}: ${aiResult.breakingHeadlineAr}`);
        }
      })
    );

    session.breakingNews = session.breakingNews.slice(0, 12);
    session.aiStatus = {
      ...session.aiStatus,
      lastCheckedAt: Date.now(),
      lastSource: ollamaUsed ? 'ollama' : 'fallback',
      connected: ollamaUsed ? true : session.aiStatus.connected,
      messageAr: ollamaUsed
        ? 'تم توليد اقتصاديات الجولة القادمة عبر نموذج Colab AI بنجاح.'
        : 'تمت تسوية الجولة وتوليد المتغيرات عبر الموجه الاقتصادي التلقائي بنجاح.',
    };

    session.phase = 'ROUND_RESULTS';
    session.updatedAt = Date.now();
    this.storage.markDirty();
    await this.storage.flushNow();
    return session;
  }

  advanceFromResults(roomCode: string): GameSession {
    const session = this.getSession(roomCode);
    if (!session) throw new Error('الغرفة غير موجودة.');
    if (session.phase !== 'ROUND_RESULTS') {
      return session;
    }

    if (session.round >= TOTAL_ROUNDS) {
      session.phase = 'FINAL_DEBRIEF';
      session.breakingNews.unshift(
        'اختتام الجولات الست! النتائج النهائية وجوائز أفضل مديري الإدارات متاحة الآن.'
      );
    } else {
      session.round += 1;
      for (const team of Object.values(session.teams)) {
        team.state.round = session.round;
        team.state.approvals = createEmptyApprovals();
      }
      session.phase = 'PLANNING';
      session.breakingNews.unshift(`بدء الجولة ${session.round} من ${TOTAL_ROUNDS}.`);
    }

    session.breakingNews = session.breakingNews.slice(0, 12);
    session.updatedAt = Date.now();
    this.storage.markDirty();
    void this.storage.flushNow();
    return session;
  }

  buildTeamPayload(session: GameSession, teamId: string): TeamRoomPayload | null {
    const team = session.teams[teamId];
    if (!team) return null;

    const connectedRoles = {} as Record<DepartmentRole, boolean>;
    for (const role of DEPARTMENT_ORDER) {
      connectedRoles[role] = Boolean(team.seats[role]?.socketId);
    }

    return {
      roomCode: session.roomCode,
      phase: session.phase,
      round: session.round,
      totalRounds: TOTAL_ROUNDS,
      team: team.state,
      preview: evaluateDraftPreview(team.state, team.state.draft),
      isSoloTest: team.isSoloTest,
      breakingHeadlineAr:
        team.state.activeBreakingHeadlineAr ||
        session.breakingNews[0] ||
        'إيرادي — محاكاة سلاسل الإمداد',
      connectedRoles,
    };
  }

  buildGmPayload(session: GameSession, activeSockets: number): GmRoomPayload {
    const teamList = Object.values(session.teams);
    const states = teamList.map((t) => t.state);

    const teams: GmTeamSummary[] = teamList.map((t) => {
      const preview = evaluateDraftPreview(t.state, t.state.draft);
      const connectedRoles = {} as Record<DepartmentRole, boolean>;
      for (const role of DEPARTMENT_ORDER) {
        connectedRoles[role] = Boolean(t.seats[role]?.socketId);
      }
      const lastReport = t.state.history.at(-1) ?? null;

      return {
        teamId: t.state.teamId,
        teamName: t.state.teamName,
        isSoloTest: t.isSoloTest,
        round: t.state.round,
        cashSar: t.state.cashSar,
        debtBalanceSar: t.state.debtBalanceSar,
        reputation: t.state.reputation,
        approvals: t.state.approvals,
        connectedRoles,
        canApprove: preview.canApprove,
        blockingErrorCount: preview.blockingErrors.length,
        blockingErrorCodes: preview.blockingErrors.map((e) => e.code),
        lastActualMarginPct: lastReport ? lastReport.metrics.actualProfitMarginPct : null,
        score: computeTeamScore(t.state),
      };
    });

    const heapUsedMb = Math.round((process.memoryUsage().heapUsed / (1024 * 1024)) * 10) / 10;

    return {
      roomCode: session.roomCode,
      phase: session.phase,
      round: session.round,
      totalRounds: TOTAL_ROUNDS,
      aiDirectorUrl: session.aiDirectorUrl,
      aiStatus: session.aiStatus,
      breakingNews: session.breakingNews,
      teams,
      leaderboard: computeLeaderboard(states),
      departmentAwards: computeDepartmentAwards(states),
      serverStats: {
        activeSockets,
        heapUsedMb,
      },
    };
  }
}

export { DEFAULT_AI_MODIFIERS };
