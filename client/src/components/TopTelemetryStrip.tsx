import {
  DEPARTMENT_ORDER,
  type DepartmentRole,
  type DraftPreviewResult,
  type PrivateChallenge,
  type TeamState,
} from '@iradi/shared';
import {
  AlertTriangle,
  Check,
  Clock,
  Info,
  LogOut,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useCountdown } from '../hooks/useCountdown';
import { DEPT_META, formatPct, formatSar } from '../lib/format';
import { RollingNumber } from './ui/RollingNumber';

interface TopTelemetryStripProps {
  roomCode: string;
  round: number;
  totalRounds: number;
  phaseEndsAt: number | null;
  clockOffsetMs: number;
  showStandingsButton?: boolean;
  team: TeamState;
  preview: DraftPreviewResult;
  activeRole: DepartmentRole;
  pulsingMetrics: Set<string>;
  muted: boolean;
  onToggleMute: () => void;
  onOpenDetails: () => void;
  onOpenStandings?: () => void;
  onOpenChallenge: () => void;
  onLeave: () => void;
}

export function TopTelemetryStrip({
  roomCode,
  round,
  totalRounds,
  phaseEndsAt,
  clockOffsetMs,
  showStandingsButton = false,
  team,
  preview,
  activeRole,
  pulsingMetrics,
  muted,
  onToggleMute,
  onOpenDetails,
  onOpenStandings,
  onOpenChallenge,
  onLeave,
}: TopTelemetryStripProps) {
  const { formatted, isUrgent } = useCountdown(phaseEndsAt, clockOffsetMs);
  const liquidityDeficit = preview.liquidityHeadroomSar < 0;
  const projectedNetProfit = preview.projectedReport.financials.netProfitSar;
  const projectedMargin = preview.projectedReport.metrics.actualProfitMarginPct;
  const challenge: PrivateChallenge | null =
    team.activePrivateChallenge &&
    team.activePrivateChallenge.targetDepartment === activeRole
      ? team.activePrivateChallenge
      : null;

  const liquidityPulse = pulsingMetrics.has('liquidity')
    ? liquidityDeficit
      ? 'ripple-pulse-crimson'
      : 'ripple-pulse-gold'
    : '';
  const profitPulse = pulsingMetrics.has('profit')
    ? projectedNetProfit < 0
      ? 'ripple-pulse-crimson'
      : 'ripple-pulse-gold'
    : '';

  return (
    <div className="pointer-events-none px-2.5 pt-2.5 sm:px-4">
      <div className="mx-auto flex max-w-2xl items-start justify-between gap-2">
        {/* Clipped Yellow Sticky Note HUD */}
        <div className="pointer-events-auto sticky-note relative max-w-[74%] rounded-xl px-3 py-2 sm:max-w-[440px]">
          <div
            aria-hidden="true"
            className="absolute -top-2 start-4 h-3.5 w-6 rounded-t-full border-2 border-[#1C1917] bg-[#D6CFC2]"
          />

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-[#1C1917]/20 pb-1">
            <span className="inline-flex items-center gap-1 font-sans text-[11px] font-bold tracking-normal text-[#1C1917]">
              <span
                className="h-2 w-2 rounded-full border border-[#1C1917]"
                style={{ backgroundColor: DEPT_META[activeRole].accentHex }}
              />
              <span>{DEPT_META[activeRole].shortAr}</span>
            </span>
            <span className="font-sans text-[11px] font-bold tracking-normal text-[#5C3A21]">
              الجولة{' '}
              <span dir="ltr" className="font-mono tabular-nums">
                {round}/{totalRounds}
              </span>
            </span>
            {phaseEndsAt ? (
              <span
                className={`inline-flex items-center gap-1 rounded-md border border-[#1C1917] px-1.5 py-0.5 text-[10px] font-bold ${
                  isUrgent ? 'bg-[#FEE2E2] text-[#991B1B]' : 'bg-[#FFFDF7] text-[#1C1917]'
                }`}
              >
                <Clock size={10} strokeWidth={2.4} />
                <span dir="ltr" className="font-mono tabular-nums">
                  {formatted}
                </span>
              </span>
            ) : null}
            <span dir="ltr" className="hidden font-mono text-[10px] font-bold text-[#57534E] sm:inline">
              #{roomCode}
            </span>
          </div>

          <div className="mt-1.5 grid grid-cols-2 gap-2">
            <div className={`rounded-lg bg-[#FFFDF7]/80 px-2 py-1 ${liquidityPulse}`}>
              <div className="font-sans text-[10px] font-bold tracking-normal text-[#57534E]">
                السيولة المتوقعة
              </div>
              <div
                className={`text-xs font-bold sm:text-sm ${
                  liquidityDeficit ? 'text-[#B91C1C]' : 'text-[#15803D]'
                }`}
              >
                <RollingNumber value={preview.liquidityHeadroomSar} formatter={formatSar} />
              </div>
            </div>

            <div className={`rounded-lg bg-[#FFFDF7]/80 px-2 py-1 ${profitPulse}`}>
              <div className="flex items-center justify-between gap-1">
                <span className="font-sans text-[10px] font-bold tracking-normal text-[#57534E]">
                  الربح المتوقع
                </span>
                <span
                  dir="ltr"
                  className={`font-mono text-[10px] font-bold tabular-nums ${
                    projectedMargin >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                  }`}
                >
                  {formatPct(projectedMargin)}
                </span>
              </div>
              <div
                className={`text-xs font-bold sm:text-sm ${
                  projectedNetProfit >= 0 ? 'text-[#1C1917]' : 'text-[#B91C1C]'
                }`}
              >
                <RollingNumber value={projectedNetProfit} formatter={formatSar} />
              </div>
            </div>
          </div>

          {/* 4 Small Paper-Clip Role Checkmarks */}
          <div className="mt-1.5 flex items-center gap-1">
            {DEPARTMENT_ORDER.map((r) => {
              const ok = team.approvals[r];
              return (
                <span
                  key={r}
                  className={`inline-flex items-center gap-0.5 rounded-md border border-[#1C1917] px-1.5 py-0.5 font-sans text-[9px] font-bold tracking-normal ${
                    ok ? 'bg-[#BBF7D0] text-[#14532D]' : 'bg-[#FFFDF7]/85 text-[#57534E]'
                  }`}
                >
                  {ok ? <Check size={9} strokeWidth={3} /> : null}
                  <span>{DEPT_META[r].shortAr}</span>
                </span>
              );
            })}
          </div>
        </div>

        {/* Desk Utility Buttons */}
        <div className="pointer-events-auto flex shrink-0 items-center gap-1.5">
          {challenge ? (
            <button
              type="button"
              onClick={onOpenChallenge}
              title="مهمة القسم السرية"
              className="stamp-press flex h-9 items-center gap-1 rounded-lg border-2 border-[#1C1917] bg-[#FEE2E2] px-2 font-sans text-[11px] font-bold tracking-normal text-[#991B1B] shadow-[2px_2px_0px_#1C1917]"
            >
              <AlertTriangle size={14} strokeWidth={2.3} />
              <span className="hidden sm:inline">مذكرة سرية</span>
            </button>
          ) : null}

          {showStandingsButton && onOpenStandings ? (
            <button
              type="button"
              onClick={onOpenStandings}
              aria-label="ترتيب الشركات"
              className="stamp-press flex h-9 w-9 items-center justify-center rounded-lg border-2 border-[#1C1917] bg-[#FEF08A] text-[#1C1917] shadow-[2px_2px_0px_#1C1917]"
            >
              <Trophy size={16} strokeWidth={2.2} />
            </button>
          ) : null}

          <button
            type="button"
            onClick={onOpenDetails}
            aria-label="تفاصيل السيولة والترحيل"
            className="stamp-press flex h-9 w-9 items-center justify-center rounded-lg border-2 border-[#1C1917] bg-[#FFFDF7] text-[#1C1917] shadow-[2px_2px_0px_#1C1917]"
          >
            <Info size={16} strokeWidth={2.2} />
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
            className="stamp-press flex h-9 w-9 items-center justify-center rounded-lg border-2 border-[#1C1917] bg-[#FFFDF7] text-[#1C1917] shadow-[2px_2px_0px_#1C1917]"
          >
            {muted ? (
              <VolumeX size={16} strokeWidth={2.2} className="text-[#78716C]" />
            ) : (
              <Volume2 size={16} strokeWidth={2.2} className="text-[#1B5E3A]" />
            )}
          </button>

          <button
            type="button"
            onClick={onLeave}
            aria-label="مغادرة الجلسة"
            title="مغادرة الجلسة"
            className="stamp-press flex h-9 w-9 items-center justify-center rounded-lg border-2 border-[#1C1917] bg-[#FFFDF7] text-[#B91C1C] shadow-[2px_2px_0px_#1C1917]"
          >
            <LogOut size={15} strokeWidth={2.2} />
          </button>
        </div>
      </div>
    </div>
  );
}
