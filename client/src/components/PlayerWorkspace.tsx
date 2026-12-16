import { useState } from 'react';
import {
  DEPARTMENT_ORDER,
  type DepartmentRole,
  type DraftPreviewResult,
  type TeamDraft,
} from '@iradi/shared';
import { AlertTriangle, CheckCircle2, Layers } from 'lucide-react';
import type { TeamRoomPayload } from '../hooks/useIradiSocket';
import { useTactileSound } from '../hooks/useTactileSound';
import { DEPT_META, formatSar, formatUnits } from '../lib/format';
import { AiProcessingView } from './AiProcessingView';
import { ApprovalDock } from './ApprovalDock';
import { GuardrailBanner } from './GuardrailBanner';
import { LobbyScreen } from './LobbyScreen';
import { PrivateChallengeModal } from './PrivateChallengeModal';
import { TopTelemetryStrip } from './TopTelemetryStrip';
import { FinancePanel } from './departments/FinancePanel';
import { ProcurementPanel } from './departments/ProcurementPanel';
import { SalesMarketingPanel } from './departments/SalesMarketingPanel';
import { SupplyChainPanel } from './departments/SupplyChainPanel';
import { RoundResultsView } from './results/RoundResultsView';
import { BottomSheet } from './ui/BottomSheet';
import { RippleToast } from './ui/RippleToast';

interface PlayerWorkspaceProps {
  roomState: TeamRoomPayload;
  activeRole: DepartmentRole;
  draft: TeamDraft;
  preview: DraftPreviewResult;
  approvalErrorAr: string | null;
  pulsingMetrics: Set<string>;
  onPatchDepartment: <R extends DepartmentRole>(role: R, patch: Partial<TeamDraft[R]>) => void;
  onToggleApproval: (approved: boolean) => void;
  onSwitchSoloRole?: (role: DepartmentRole) => void;
  onLeave: () => void;
}

export function PlayerWorkspace({
  roomState,
  activeRole,
  draft,
  preview,
  approvalErrorAr,
  pulsingMetrics,
  onPatchDepartment,
  onToggleApproval,
  onSwitchSoloRole,
  onLeave,
}: PlayerWorkspaceProps) {
  const { muted, toggleMute, playTick, playConsensusChime } = useTactileSound();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [challengeOpen, setChallengeOpen] = useState(false);

  const { team, phase, round, totalRounds, roomCode, isSoloTest, connectedRoles } = roomState;

  if (phase === 'LOBBY') {
    return (
      <LobbyScreen
        roomCode={roomCode}
        teamName={team.teamName}
        myRole={activeRole}
        connectedRoles={connectedRoles}
        onLeave={onLeave}
      />
    );
  }

  if (phase === 'AI_PROCESSING') {
    return <AiProcessingView round={round} teamName={team.teamName} />;
  }

  const lastReport = team.history.at(-1) ?? null;

  return (
    <div className="flex min-h-[100dvh] flex-col">
      <TopTelemetryStrip
        roomCode={roomCode}
        round={round}
        totalRounds={totalRounds}
        team={team}
        preview={preview}
        activeRole={activeRole}
        pulsingMetrics={pulsingMetrics}
        muted={muted}
        onToggleMute={toggleMute}
        onOpenDetails={() => setDetailsOpen(true)}
        onOpenChallenge={() => setChallengeOpen(true)}
        onLeave={onLeave}
      />

      <RippleToast toast={team.lastChangeToast} />

      <main className="mx-auto w-full max-w-2xl flex-1 space-y-4 px-3.5 py-4 sm:px-5">
        {/* 4-Tab Solo Testing Switcher (appears ONLY for Solo Test teams) */}
        {isSoloTest && onSwitchSoloRole ? (
          <div className="iradi-surface-elevated rounded-2xl p-2">
            <div className="mb-1.5 flex items-center justify-between px-1.5 text-[10px] text-zinc-400">
              <span>وضع الاختبار الفردي (4 إدارات في نافذة واحدة)</span>
              <span className="font-mono text-[#E2B75B]">SOLO MODE</span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {DEPARTMENT_ORDER.map((r) => {
                const active = r === activeRole;
                const approved = team.approvals[r];
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => onSwitchSoloRole(r)}
                    className={`flex min-h-[40px] items-center justify-center gap-1 rounded-xl border px-2 text-[11px] font-semibold transition-colors ${
                      active
                        ? 'border-[#E2B75B]/70 bg-[#E2B75B]/15 text-[#F3D58D]'
                        : 'border-white/[0.08] bg-[#09090B]/70 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${DEPT_META[r].dotClass}`} />
                    <span className="truncate">{DEPT_META[r].shortAr}</span>
                    {approved ? (
                      <CheckCircle2 size={12} strokeWidth={2} className="shrink-0 text-emerald-400" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {phase === 'ROUND_RESULTS' || phase === 'FINAL_DEBRIEF' ? (
          lastReport ? (
            <RoundResultsView
              team={team}
              report={lastReport}
              isFinalDebrief={phase === 'FINAL_DEBRIEF'}
            />
          ) : (
            <div className="iradi-surface rounded-2xl p-6 text-center text-xs text-zinc-400">
              لا توجد نتائج جولة مسجلة بعد لهذا الفريق.
            </div>
          )
        ) : (
          <>
            {/* Breaking News & Private Challenge Banner */}
            <div className="iradi-surface flex items-center justify-between gap-3 rounded-2xl px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-semibold text-[#E2B75B]">مؤشر السوق للجولة</div>
                <p className="mt-0.5 truncate text-xs text-zinc-300">
                  {team.activeBreakingHeadlineAr}
                </p>
              </div>
              {team.activePrivateChallenge &&
              team.activePrivateChallenge.targetDepartment === activeRole ? (
                <button
                  type="button"
                  onClick={() => setChallengeOpen(true)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#E2B75B]/45 bg-[#E2B75B]/15 px-3 py-2 text-[11px] font-bold text-[#F3D58D]"
                >
                  <AlertTriangle size={14} strokeWidth={1.7} />
                  <span>عرض التحدي</span>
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
          onConsensusReached={playConsensusChime}
        />
      ) : null}

      {/* Liquidity & Cross-Round Carryover Sheet */}
      <BottomSheet
        open={detailsOpen}
        onClose={() => setDetailsOpen(false)}
        title="بيان السيولة والالتزامات المرحلة"
        subtitle={`${team.teamName} — الجولة ${round}/${totalRounds}`}
      >
        <div className="space-y-4 text-xs">
          <div className="divide-y divide-white/[0.07] rounded-xl border border-white/[0.08] bg-[#09090B]/60 px-3.5">
            <div className="flex justify-between py-2.5">
              <span className="text-zinc-400">النقدية الحالية بالخزينة</span>
              <span className="font-mono font-semibold text-zinc-100">
                {formatSar(team.cashSar)}
              </span>
            </div>
            <div className="flex justify-between py-2.5">
              <span className="text-zinc-400">السيولة المتاحة بعد خصم المستحقات والثوابت</span>
              <span className="font-mono font-semibold text-zinc-100">
                {formatSar(preview.startingLiquiditySar)}
              </span>
            </div>
            <div className="flex justify-between py-2.5">
              <span className="text-zinc-400">التزامات الخطة الفورية</span>
              <span className="font-mono font-semibold text-amber-300">
                {formatSar(preview.upfrontDraftCommitmentsSar)}
              </span>
            </div>
            <div className="flex justify-between py-2.5 font-bold">
              <span className="text-zinc-200">فائض السيولة الفوري</span>
              <span
                className={`font-mono ${
                  preview.liquidityHeadroomSar < 0 ? 'text-red-400' : 'text-emerald-400'
                }`}
              >
                {formatSar(preview.liquidityHeadroomSar)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-white/[0.08] bg-[#18181B] p-3">
              <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                <Layers size={14} strokeWidth={1.6} className="text-sky-400" />
                <span>المخزون الحالي</span>
              </div>
              <div className="mt-1 font-mono text-sm font-semibold text-zinc-100">
                {formatUnits(team.inventoryBatches.reduce((s, b) => s + b.units, 0))}
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#18181B] p-3">
              <div className="text-[11px] text-zinc-400">شحنات بالطريق</div>
              <div className="mt-1 font-mono text-sm font-semibold text-sky-300">
                {formatUnits(team.inTransitQueue.reduce((s, q) => s + q.units, 0))}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#18181B] p-3 text-[11px] leading-relaxed text-zinc-300">
            {team.activeNarrativeAr}
          </div>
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
