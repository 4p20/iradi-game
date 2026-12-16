import type { GamePhase } from '@iradi/shared';
import { FastForward, Play, Sparkles, X } from 'lucide-react';
import type { SpawnedSoloInfo } from '../../hooks/useGmSocket';
import { useIradiSocket } from '../../hooks/useIradiSocket';
import { PlayerWorkspace } from '../PlayerWorkspace';

interface SoloTestOverlayProps {
  soloInfo: SpawnedSoloInfo;
  gmPhase: GamePhase;
  gmBusy: boolean;
  onStartGame: () => void;
  onSettleRound: () => void;
  onNextRound: () => void;
  onClose: () => void;
}

export function SoloTestOverlay({
  soloInfo,
  gmPhase,
  gmBusy,
  onStartGame,
  onSettleRound,
  onNextRound,
  onClose,
}: SoloTestOverlayProps) {
  const {
    approvalErrorAr,
    sessionInfo,
    roomState,
    draft,
    preview,
    pulsingMetrics,
    updateDepartmentDraft,
    toggleApproval,
    switchSoloRole,
  } = useIradiSocket({
    ephemeral: true,
    initialSessionOverride: {
      roomCode: soloInfo.roomCode,
      teamId: soloInfo.teamId,
      teamName: soloInfo.teamName,
      role: 'finance',
      playerToken: soloInfo.roleTokens.finance,
    },
  });

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[#09090B]">
      {/* Sticky GM Quick-Control Strip */}
      <div className="sticky top-0 z-40 border-b border-[#E2B75B]/35 bg-[#111114]/95 px-4 py-2.5 backdrop-blur-xl">
        <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles size={16} strokeWidth={1.7} className="text-[#E2B75B]" />
            <span className="text-xs font-bold text-[#F3D58D]">
              محاكاة فردية: {soloInfo.teamName}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {gmPhase === 'LOBBY' ? (
              <button
                type="button"
                disabled={gmBusy}
                onClick={onStartGame}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#E2B75B] px-3 text-xs font-bold text-[#09090B] disabled:opacity-50"
              >
                <Play size={14} strokeWidth={1.8} />
                <span>بدء الجولة</span>
              </button>
            ) : null}

            {gmPhase === 'PLANNING' ? (
              <button
                type="button"
                disabled={gmBusy}
                onClick={onSettleRound}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-500 px-3 text-xs font-bold text-[#09090B] disabled:opacity-50"
              >
                <FastForward size={14} strokeWidth={1.8} />
                <span>تسوية الجولة الآن</span>
              </button>
            ) : null}

            {gmPhase === 'ROUND_RESULTS' ? (
              <button
                type="button"
                disabled={gmBusy}
                onClick={onNextRound}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#E2B75B] px-3 text-xs font-bold text-[#09090B] disabled:opacity-50"
              >
                <FastForward size={14} strokeWidth={1.8} />
                <span>الانتقال للجولة التالية</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 items-center gap-1 rounded-lg border border-white/[0.1] bg-[#18181B] px-3 text-xs font-medium text-zinc-300 hover:border-white/25"
            >
              <X size={15} strokeWidth={1.6} />
              <span>عودة للبروجكتر</span>
            </button>
          </div>
        </div>
      </div>

      {roomState && sessionInfo && draft && preview ? (
        <PlayerWorkspace
          roomState={roomState}
          activeRole={sessionInfo.role}
          draft={draft}
          preview={preview}
          approvalErrorAr={approvalErrorAr}
          pulsingMetrics={pulsingMetrics}
          onPatchDepartment={updateDepartmentDraft}
          onToggleApproval={toggleApproval}
          onSwitchSoloRole={switchSoloRole}
          onLeave={onClose}
        />
      ) : (
        <div className="flex min-h-[60dvh] items-center justify-center text-xs text-zinc-400">
          جاري ربط التبويبات الأربع لفريق الاختبار...
        </div>
      )}
    </div>
  );
}
