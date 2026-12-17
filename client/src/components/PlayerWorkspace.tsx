import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEPARTMENT_ORDER,
  type DepartmentRole,
  type DraftPreviewResult,
  type RoomStatePayload,
  type TableEmoteEvent,
  type TableEmoteKind,
  type TeamDraft,
} from '@iradi/shared';
import confetti from 'canvas-confetti';
import { AlertTriangle, Crown, Hand, Layers, Megaphone, Timer } from 'lucide-react';
import { useTactileSound } from '../hooks/useTactileSound';
import { formatNumeric, formatPct } from '../lib/format';
import { AiProcessingView } from './AiProcessingView';
import { ApprovalDock } from './ApprovalDock';
import { GuardrailBanner } from './GuardrailBanner';
import { PrivateChallengeModal } from './PrivateChallengeModal';
import { TopTelemetryStrip } from './TopTelemetryStrip';
import type { BoardroomCharacterInput, CharacterAnimState } from './boardroom/BoardroomScene3D';
import {
  type BoardroomOneShotTrigger,
  BoardroomViewport,
} from './boardroom/BoardroomViewport';
import { FinancePanel } from './departments/FinancePanel';
import { ProcurementPanel } from './departments/ProcurementPanel';
import { SalesMarketingPanel } from './departments/SalesMarketingPanel';
import { SupplyChainPanel } from './departments/SupplyChainPanel';
import { FinalPodiumView } from './results/FinalPodiumView';
import { RoundResultsView } from './results/RoundResultsView';
import { BottomSheet } from './ui/BottomSheet';
import { RippleToast } from './ui/RippleToast';

interface PlayerWorkspaceProps {
  roomState: RoomStatePayload;
  activeRole: DepartmentRole;
  draft: TeamDraft;
  preview: DraftPreviewResult;
  clockOffsetMs: number;
  approvalErrorAr: string | null;
  pulsingMetrics: Set<string>;
  lastEmote?: TableEmoteEvent | null;
  writingRole?: { role: DepartmentRole; id: string } | null;
  onPatchDepartment: <R extends DepartmentRole>(role: R, patch: Partial<TeamDraft[R]>) => void;
  onToggleApproval: (approved: boolean) => void;
  onToggleReady: (ready: boolean) => void;
  onPlayAgain: () => void;
  onSendEmote?: (kind: TableEmoteKind, textAr?: string) => void;
  onLeave: () => void;
}

const EMOTE_BUBBLES: Record<TableEmoteKind, { textAr: string; tone: 'angry' | 'normal' }> = {
  slam: { textAr: 'وقف! الميزانية!', tone: 'angry' },
  objection: { textAr: 'اعترض! راجعوا الرقم', tone: 'angry' },
  hurry: { textAr: 'استعجلوا نبي نختم!', tone: 'normal' },
};

export function PlayerWorkspace({
  roomState,
  activeRole,
  draft,
  preview,
  clockOffsetMs,
  approvalErrorAr,
  pulsingMetrics,
  lastEmote = null,
  writingRole = null,
  onPatchDepartment,
  onToggleApproval,
  onToggleReady,
  onPlayAgain,
  onSendEmote,
  onLeave,
}: PlayerWorkspaceProps) {
  const {
    muted,
    toggleMute,
    playTick,
    playConsensusChime,
    playPaperRustle,
    playTableSlam,
    playObjectionPop,
    playHurryTap,
    playRubberStamp,
    playGavel,
  } = useTactileSound();

  const team = roomState.team!;
  const { phase, round, totalRounds, roomCode } = roomState;
  const isHost = roomState.myPlayerId === roomState.hostPlayerId;
  const myPlayer = roomState.players.find((p) => p.playerId === roomState.myPlayerId) ?? null;
  const myCompany = roomState.companies.find((c) => c.teamId === roomState.myTeamId) ?? null;

  const [detailsOpen, setDetailsOpen] = useState(false);
  const [standingsOpen, setStandingsOpen] = useState(false);
  const [challengeOpen, setChallengeOpen] = useState(false);
  const [oneShotTrigger, setOneShotTrigger] = useState<BoardroomOneShotTrigger | null>(null);
  const [activeSpeech, setActiveSpeech] = useState<
    Partial<Record<DepartmentRole, { text: string; tone: 'normal' | 'angry' | 'approved' | 'panic' }>>
  >({});

  const prevApprovalsRef = useRef(team.approvals);
  const prevBlockingCountRef = useRef(preview.blockingErrors.length);
  const prevEmoteIdRef = useRef<string | null>(null);
  const prevRoundRef = useRef<number>(round);
  const speechTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (phase === 'PLANNING' && round !== prevRoundRef.current) {
      prevRoundRef.current = round;
      playGavel();
    }
  }, [phase, round, playGavel]);

  useEffect(() => {
    const prev = prevApprovalsRef.current;
    for (const r of DEPARTMENT_ORDER) {
      if (team.approvals[r] && !prev[r]) {
        playRubberStamp();
        setOneShotTrigger({
          id: `stamp-${r}-${Date.now()}`,
          role: r,
          anim: 'STAMP_APPROVE',
          durationMs: 950,
        });
        setActiveSpeech((curr) => ({
          ...curr,
          [r]: { text: 'معتمد!', tone: 'approved' },
        }));
      }
    }
    prevApprovalsRef.current = team.approvals;
  }, [team.approvals, playRubberStamp]);

  useEffect(() => {
    const prevCount = prevBlockingCountRef.current;
    const currCount = preview.blockingErrors.length;
    if (currCount > prevCount && prevCount === 0) {
      const firstErr = preview.blockingErrors[0];
      if (firstErr) {
        playTableSlam();
        const slammer: DepartmentRole =
          firstErr.department === activeRole ? 'finance' : firstErr.department;
        setOneShotTrigger({
          id: `err-slam-${Date.now()}`,
          role: slammer,
          anim: 'TABLE_SLAM',
          shake: true,
          durationMs: 1150,
        });
        setActiveSpeech((curr) => ({
          ...curr,
          [slammer]: { text: 'خفّف الصرف!', tone: 'angry' },
        }));
      }
    }
    prevBlockingCountRef.current = currCount;
  }, [preview.blockingErrors, activeRole, playTableSlam]);

  useEffect(() => {
    if (!lastEmote || lastEmote.id === prevEmoteIdRef.current) return;
    prevEmoteIdRef.current = lastEmote.id;

    const cfg = EMOTE_BUBBLES[lastEmote.kind];
    const text = lastEmote.textAr || cfg.textAr;

    if (lastEmote.kind === 'slam') {
      playTableSlam();
      setOneShotTrigger({
        id: `emote-${lastEmote.id}`,
        role: lastEmote.role,
        anim: 'TABLE_SLAM',
        shake: true,
        durationMs: 1150,
      });
    } else if (lastEmote.kind === 'objection') {
      playObjectionPop();
      setOneShotTrigger({
        id: `emote-${lastEmote.id}`,
        role: lastEmote.role,
        anim: 'TABLE_SLAM',
        shake: false,
        durationMs: 950,
      });
    } else {
      playHurryTap();
      setOneShotTrigger({
        id: `emote-${lastEmote.id}`,
        role: lastEmote.role,
        anim: 'WRITING',
        shake: false,
        durationMs: 1000,
      });
    }

    setActiveSpeech((curr) => ({
      ...curr,
      [lastEmote.role]: { text, tone: cfg.tone },
    }));

    if (speechTimerRef.current) {
      window.clearTimeout(speechTimerRef.current);
    }
    speechTimerRef.current = window.setTimeout(() => {
      setActiveSpeech({});
    }, 2600);
  }, [lastEmote, playTableSlam, playObjectionPop, playHurryTap]);

  useEffect(() => {
    return () => {
      if (speechTimerRef.current) {
        window.clearTimeout(speechTimerRef.current);
      }
    };
  }, []);

  const culpritRoles = useMemo<DepartmentRole[]>(() => {
    const set = new Set<DepartmentRole>();
    for (const err of preview.blockingErrors) {
      set.add(err.department);
    }
    if (preview.liquidityHeadroomSar < 0 || team.cashSar < 250_000) {
      set.add('finance');
    }
    return Array.from(set);
  }, [preview.blockingErrors, preview.liquidityHeadroomSar, team.cashSar]);

  const allApproved = DEPARTMENT_ORDER.every((r) => team.approvals[r]);

  const boardroomCharacters = useMemo<BoardroomCharacterInput[]>(() => {
    return DEPARTMENT_ORDER.map((role) => {
      const seat = myCompany?.seats[role];
      const isBot = Boolean(seat?.isBot);
      const isOccupied = Boolean(seat?.playerId);
      const isDisconnected = Boolean(isOccupied && !isBot && !seat?.connected);
      const approved = team.approvals[role];
      const isCulprit = culpritRoles.includes(role);
      const isWriting = writingRole?.role === role;
      const speech = activeSpeech[role];

      let state: CharacterAnimState = 'IDLE';
      if (!isOccupied && !isBot) {
        state = 'EMPTY_SEAT';
      } else if (phase === 'ROUND_RESULTS' || phase === 'FINAL_DEBRIEF' || allApproved) {
        const lastNet = team.history.at(-1)?.financials.netProfitSar ?? 1;
        state = phase === 'ROUND_RESULTS' && lastNet < 0 ? 'PANIC_SWEAT' : 'CELEBRATE';
      } else if (isCulprit) {
        state = 'PANIC_SWEAT';
      } else if (isWriting) {
        state = 'WRITING';
      } else if (approved) {
        state = 'IDLE';
      }

      return {
        role,
        connected: isOccupied || isBot,
        approved,
        occupantName: seat?.nickname ?? null,
        isBot,
        disconnected: isDisconnected,
        state,
        speechText: speech?.text ?? (isCulprit ? 'السيولة!' : null),
        speechTone: speech?.tone ?? (isCulprit ? 'panic' : 'normal'),
      };
    });
  }, [
    myCompany,
    team.approvals,
    team.history,
    culpritRoles,
    writingRole,
    activeSpeech,
    phase,
    allApproved,
  ]);

  if (phase === 'AI_PROCESSING') {
    return <AiProcessingView round={round} teamName={team.teamName} />;
  }

  const lastReport = team.history.at(-1) ?? null;

  const handleLocalEmote = (kind: TableEmoteKind) => {
    const cfg = EMOTE_BUBBLES[kind];
    if (kind === 'slam') {
      playTableSlam();
      setOneShotTrigger({
        id: `local-${Date.now()}`,
        role: activeRole,
        anim: 'TABLE_SLAM',
        shake: true,
        durationMs: 1100,
      });
    } else if (kind === 'objection') {
      playObjectionPop();
    } else {
      playHurryTap();
    }
    onSendEmote?.(kind, cfg.textAr);
  };

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[#ECE4D5]">
      <RippleToast toast={team.lastChangeToast} />

      {/* Top 42%: Live 3D Boardroom */}
      <div className="relative h-[40dvh] min-h-[250px] max-h-[380px] w-full shrink-0">
        <BoardroomViewport
          mode={phase === 'FINAL_DEBRIEF' ? 'gm' : 'player'}
          myRole={activeRole}
          characters={boardroomCharacters}
          culpritRoles={culpritRoles}
          crisisMode={preview.blockingErrors.length > 0 || preview.liquidityHeadroomSar < 0}
          oneShotTrigger={oneShotTrigger}
          className="h-full w-full"
        >
          <div className="flex h-full flex-col justify-between">
            <TopTelemetryStrip
              roomCode={roomCode}
              round={round}
              totalRounds={totalRounds}
              phaseEndsAt={roomState.phaseEndsAt}
              clockOffsetMs={clockOffsetMs}
              showStandingsButton={roomState.companies.length > 1}
              team={team}
              preview={preview}
              activeRole={activeRole}
              pulsingMetrics={pulsingMetrics}
              muted={muted}
              onToggleMute={toggleMute}
              onOpenDetails={() => {
                playPaperRustle();
                setDetailsOpen(true);
              }}
              onOpenStandings={() => {
                playPaperRustle();
                setStandingsOpen(true);
              }}
              onOpenChallenge={() => {
                playPaperRustle();
                setChallengeOpen(true);
              }}
              onLeave={onLeave}
            />

            {phase === 'PLANNING' ? (
              <div className="pointer-events-auto mx-auto mb-2.5 flex items-center gap-2 px-3">
                <button
                  type="button"
                  onClick={() => handleLocalEmote('slam')}
                  className="stamp-press inline-flex items-center gap-1.5 rounded-xl border-2 border-[#1C1917] bg-[#FEE2E2] px-3 py-1.5 font-display text-xs font-bold tracking-normal text-[#991B1B] shadow-[2px_2px_0px_#1C1917]"
                >
                  <Hand size={14} strokeWidth={2.4} />
                  <span>هبِد الطاولة</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleLocalEmote('objection')}
                  className="stamp-press inline-flex items-center gap-1.5 rounded-xl border-2 border-[#1C1917] bg-[#FEF08A] px-3 py-1.5 font-display text-xs font-bold tracking-normal text-[#1C1917] shadow-[2px_2px_0px_#1C1917]"
                >
                  <Megaphone size={14} strokeWidth={2.4} />
                  <span>اعترض!</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleLocalEmote('hurry')}
                  className="stamp-press inline-flex items-center gap-1.5 rounded-xl border-2 border-[#1C1917] bg-[#FFFDF7] px-3 py-1.5 font-display text-xs font-bold tracking-normal text-[#1C1917] shadow-[2px_2px_0px_#1C1917]"
                >
                  <Timer size={14} strokeWidth={2.4} />
                  <span>استعجلوا</span>
                </button>
              </div>
            ) : null}
          </div>
        </BoardroomViewport>
      </div>

      {/* Physical Oak Lip */}
      <div className="oak-lip h-3.5 w-full shrink-0" />

      {/* Bottom 58%: Physical Office Desk Blotter */}
      <main className="desk-blotter mx-auto w-full max-w-2xl flex-1 space-y-4 px-3.5 py-4 sm:px-5">
        {phase === 'FINAL_DEBRIEF' ? (
          <FinalPodiumView
            team={team}
            lastReport={lastReport}
            totalRounds={totalRounds}
            leaderboard={roomState.leaderboard}
            awards={roomState.departmentAwards}
            isHost={isHost}
            onPlayAgain={onPlayAgain}
            onLeave={onLeave}
          />
        ) : phase === 'ROUND_RESULTS' ? (
          lastReport ? (
            <RoundResultsView
              team={team}
              report={lastReport}
              totalRounds={totalRounds}
              phaseEndsAt={roomState.phaseEndsAt}
              clockOffsetMs={clockOffsetMs}
              isReadyForNext={Boolean(myPlayer?.ready)}
              readyCount={roomState.nextRoundReadyCount}
              humanCount={roomState.nextRoundHumanCount}
              onToggleReady={onToggleReady}
            />
          ) : (
            <div className="paper-card rounded-2xl p-6 text-center font-sans text-xs font-bold tracking-normal text-[#57534E]">
              لا توجد نتائج جولة مسجلة بعد لهذا الفريق.
            </div>
          )
        ) : (
          <>
            <div className="paper-card flex items-center justify-between gap-3 rounded-xl px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="font-sans text-[10px] font-bold tracking-normal text-[#B9382C]">
                  نشرة السوق العاجلة
                </div>
                <p className="mt-0.5 truncate font-sans text-xs font-bold tracking-normal text-[#1C1917]">
                  {team.activeBreakingHeadlineAr}
                </p>
              </div>
              {team.activePrivateChallenge &&
              team.activePrivateChallenge.targetDepartment === activeRole ? (
                <button
                  type="button"
                  onClick={() => {
                    playPaperRustle();
                    setChallengeOpen(true);
                  }}
                  className="stamp-press inline-flex shrink-0 items-center gap-1.5 rounded-xl border-2 border-[#1C1917] bg-[#FEE2E2] px-3 py-2 font-sans text-[11px] font-bold tracking-normal text-[#991B1B] shadow-[2px_2px_0px_#1C1917]"
                >
                  <AlertTriangle size={14} strokeWidth={2.3} />
                  <span>مذكرة سرية</span>
                </button>
              ) : null}
            </div>

            <GuardrailBanner errors={preview.blockingErrors} />

            {activeRole === 'finance' ? (
              <FinancePanel
                team={team}
                draft={draft.finance}
                preview={preview}
                pulsingMetrics={pulsingMetrics}
                onPatch={(patch) => onPatchDepartment('finance', patch)}
                onTick={playTick}
              />
            ) : null}

            {activeRole === 'supplyChain' ? (
              <SupplyChainPanel
                team={team}
                draft={draft.supplyChain}
                procurementDraft={draft.procurement}
                preview={preview}
                pulsingMetrics={pulsingMetrics}
                onPatch={(patch) => onPatchDepartment('supplyChain', patch)}
                onTick={playTick}
              />
            ) : null}

            {activeRole === 'salesMarketing' ? (
              <SalesMarketingPanel
                team={team}
                draft={draft.salesMarketing}
                preview={preview}
                pulsingMetrics={pulsingMetrics}
                onPatch={(patch) => onPatchDepartment('salesMarketing', patch)}
                onTick={playTick}
              />
            ) : null}

            {activeRole === 'procurement' ? (
              <ProcurementPanel
                team={team}
                draft={draft.procurement}
                preview={preview}
                pulsingMetrics={pulsingMetrics}
                onPatch={(patch) => onPatchDepartment('procurement', patch)}
                onTick={playTick}
              />
            ) : null}
          </>
        )}
      </main>

      {phase === 'PLANNING' ? (
        <ApprovalDock
          activeRole={activeRole}
          approvals={team.approvals}
          preview={preview}
          approvalErrorAr={approvalErrorAr}
          onToggleApprove={onToggleApproval}
          onConsensusReached={() => {
            playConsensusChime();
            confetti({
              particleCount: 55,
              spread: 60,
              origin: { y: 0.78 },
              colors: ['#1B5E3A', '#B8860B', '#FEF08A'],
            });
          }}
        />
      ) : null}

      {/* Liquidity & Carryover Folder Drawer */}
      <BottomSheet
        open={detailsOpen}
        onClose={() => setDetailsOpen(false)}
        title="بيان السيولة والالتزامات المرحلة"
        subtitle={`${team.teamName} — الجولة ${round}/${totalRounds}`}
      >
        <div className="space-y-4 text-xs">
          <div className="paper-card divide-y-2 divide-dashed divide-[#1C1917]/15 rounded-xl px-3.5">
            <div className="flex justify-between py-2.5">
              <span className="font-sans font-bold tracking-normal text-[#57534E]">
                النقدية الحالية بالخزينة
              </span>
              <span className="inline-flex items-baseline gap-1 font-bold text-[#1C1917]">
                <span dir="ltr" className="font-mono tabular-nums">
                  {formatNumeric(team.cashSar)}
                </span>
                <span className="font-sans tracking-normal">ر.س</span>
              </span>
            </div>
            <div className="flex justify-between py-2.5">
              <span className="font-sans font-bold tracking-normal text-[#57534E]">
                السيولة المتاحة بعد الثوابت
              </span>
              <span className="inline-flex items-baseline gap-1 font-bold text-[#1C1917]">
                <span dir="ltr" className="font-mono tabular-nums">
                  {formatNumeric(preview.startingLiquiditySar)}
                </span>
                <span className="font-sans tracking-normal">ر.س</span>
              </span>
            </div>
            <div className="flex justify-between py-2.5">
              <span className="font-sans font-bold tracking-normal text-[#57534E]">
                التزامات الخطة الفورية
              </span>
              <span className="inline-flex items-baseline gap-1 font-bold text-[#B45309]">
                <span dir="ltr" className="font-mono tabular-nums">
                  {formatNumeric(preview.upfrontDraftCommitmentsSar)}
                </span>
                <span className="font-sans tracking-normal">ر.س</span>
              </span>
            </div>
            <div className="flex justify-between py-2.5 font-bold">
              <span className="font-sans tracking-normal text-[#1C1917]">فائض السيولة الفوري</span>
              <span
                className={`inline-flex items-baseline gap-1 ${
                  preview.liquidityHeadroomSar < 0 ? 'text-[#B91C1C]' : 'text-[#15803D]'
                }`}
              >
                <span dir="ltr" className="font-mono tabular-nums">
                  {formatNumeric(preview.liquidityHeadroomSar)}
                </span>
                <span className="font-sans tracking-normal">ر.س</span>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="paper-card rounded-xl p-3">
              <div className="flex items-center gap-1.5 font-sans text-[11px] font-bold tracking-normal text-[#57534E]">
                <Layers size={14} strokeWidth={2.2} className="text-[#1D4ED8]" />
                <span>المخزون الحالي</span>
              </div>
              <div className="mt-1 inline-flex items-baseline gap-1 font-bold text-[#1C1917]">
                <span dir="ltr" className="font-mono text-sm tabular-nums">
                  {formatNumeric(team.inventoryBatches.reduce((s, b) => s + b.units, 0))}
                </span>
                <span className="font-sans text-xs tracking-normal">وحدة</span>
              </div>
            </div>
            <div className="paper-card rounded-xl p-3">
              <div className="font-sans text-[11px] font-bold tracking-normal text-[#57534E]">
                شحنات بالطريق
              </div>
              <div className="mt-1 inline-flex items-baseline gap-1 font-bold text-[#1D4ED8]">
                <span dir="ltr" className="font-mono text-sm tabular-nums">
                  {formatNumeric(team.inTransitQueue.reduce((s, q) => s + q.units, 0))}
                </span>
                <span className="font-sans text-xs tracking-normal">وحدة</span>
              </div>
            </div>
          </div>

          <div className="paper-card-soft rounded-xl p-3 font-sans text-[11px] font-semibold leading-relaxed tracking-normal text-[#1C1917]">
            {team.activeNarrativeAr}
          </div>
        </div>
      </BottomSheet>

      {/* Multi-Company Standings Drawer */}
      <BottomSheet
        open={standingsOpen}
        onClose={() => setStandingsOpen(false)}
        title="ترتيب الشركات المتنافسة"
        subtitle={`الجولة ${round}/${totalRounds}`}
      >
        <div className="space-y-2.5">
          {roomState.leaderboard.map((entry) => (
            <div
              key={entry.teamId}
              className={`paper-card flex items-center justify-between rounded-xl px-3.5 py-2.5 ${
                entry.teamId === team.teamId ? 'bg-[#FEF9C3]' : ''
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span
                  dir="ltr"
                  className="flex h-7 w-7 items-center justify-center rounded-lg border-2 border-[#1C1917] bg-[#FFFDF7] font-mono text-xs font-bold text-[#1C1917]"
                >
                  #{entry.rank}
                </span>
                <div>
                  <div className="flex items-center gap-1.5 font-display text-xs font-bold tracking-normal text-[#1C1917]">
                    {entry.rank === 1 ? <Crown size={13} strokeWidth={2.4} className="text-[#B8860B]" /> : null}
                    <span>{entry.teamName}</span>
                  </div>
                  <div className="font-sans text-[10px] font-bold tracking-normal text-[#57534E]">
                    الهامش:{' '}
                    <span dir="ltr" className="font-mono tabular-nums">
                      {formatPct(entry.averageActualMarginPct)}
                    </span>
                  </div>
                </div>
              </div>
              <span dir="ltr" className="font-mono text-sm font-bold tabular-nums text-[#854D0E]">
                {entry.score.toFixed(1)}
              </span>
            </div>
          ))}
        </div>
      </BottomSheet>

      <PrivateChallengeModal
        open={challengeOpen}
        onClose={() => setChallengeOpen(false)}
        challenge={team.activePrivateChallenge}
      />
    </div>
  );
}
