import type { DepartmentRole, DraftPreviewResult, PrivateChallenge, TeamState } from '@iradi/shared';
import {
  AlertTriangle,
  Info,
  LogOut,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { DEPT_META, formatPct, formatSar } from '../lib/format';
import { IradiLogo } from './ui/IradiLogo';
import { RollingNumber } from './ui/RollingNumber';

interface TopTelemetryStripProps {
  roomCode: string;
  round: number;
  totalRounds: number;
  team: TeamState;
  preview: DraftPreviewResult;
  activeRole: DepartmentRole;
  pulsingMetrics: Set<string>;
  muted: boolean;
  onToggleMute: () => void;
  onOpenDetails: () => void;
  onOpenChallenge: () => void;
  onLeave: () => void;
}

export function TopTelemetryStrip({
  roomCode,
  round,
  totalRounds,
  team,
  preview,
  activeRole,
  pulsingMetrics,
  muted,
  onToggleMute,
  onOpenDetails,
  onOpenChallenge,
  onLeave,
}: TopTelemetryStripProps) {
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
    <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#09090B]/80 backdrop-blur-xl">
      <div className="mx-auto max-w-2xl px-3.5 py-2.5 sm:px-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <IradiLogo variant="mark" size="sm" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className={`h-2 w-2 shrink-0 rounded-full ${DEPT_META[activeRole].dotClass}`} />
                <span className="truncate text-xs font-bold text-zinc-100">
                  {DEPT_META[activeRole].titleAr}
                </span>
              </div>
              <div className="flex items-center gap-2 text-[10px] text-zinc-400">
                <span className="truncate">{team.teamName}</span>
                <span>•</span>
                <span className="font-mono tabular-nums text-[#E2B75B]">
                  الجولة {round}/{totalRounds}
                </span>
                <span className="hidden font-mono text-zinc-500 sm:inline">#{roomCode}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {challenge ? (
              <button
                type="button"
                onClick={onOpenChallenge}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2B75B]/50 bg-[#E2B75B]/15 px-2.5 text-[11px] font-semibold text-[#F3D58D]"
              >
                <AlertTriangle size={14} strokeWidth={1.7} />
                <span>تحدي القسم</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={onOpenDetails}
              aria-label="تفاصيل السيولة والترحيل"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.08] bg-[#111114] text-zinc-300 hover:border-white/20"
            >
              <Info size={16} strokeWidth={1.6} />
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.08] bg-[#111114] text-zinc-300 hover:border-white/20"
            >
              {muted ? (
                <VolumeX size={16} strokeWidth={1.6} className="text-zinc-500" />
              ) : (
                <Volume2 size={16} strokeWidth={1.6} className="text-[#E2B75B]" />
              )}
            </button>

            <button
              type="button"
              onClick={onLeave}
              aria-label="خروج من الجلسة"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.08] bg-[#111114] text-zinc-400 hover:border-red-500/40 hover:text-red-300"
            >
              <LogOut size={16} strokeWidth={1.6} />
            </button>
          </div>
        </div>

        {/* Hero KPI Telemetry Strip */}
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <div
            className={`rounded-xl border border-white/[0.08] bg-[#111114]/90 px-3 py-2 ${liquidityPulse}`}
          >
            <div className="flex items-center justify-between text-[10px] text-zinc-400">
              <span>فائض السيولة الفورية</span>
              <span className="font-mono tabular-nums text-zinc-500">
                نقد: {formatSar(team.cashSar)}
              </span>
            </div>
            <div
              className={`mt-0.5 text-sm font-semibold sm:text-base ${
                liquidityDeficit ? 'text-red-400' : 'text-emerald-400'
              }`}
            >
              <RollingNumber value={preview.liquidityHeadroomSar} formatter={formatSar} />
            </div>
          </div>

          <div
            className={`rounded-xl border border-white/[0.08] bg-[#111114]/90 px-3 py-2 ${profitPulse}`}
          >
            <div className="flex items-center justify-between text-[10px] text-zinc-400">
              <span>صافي الربح المتوقع</span>
              <span
                className={`font-mono tabular-nums ${
                  projectedMargin >= 0 ? 'text-[#F3D58D]' : 'text-red-400'
                }`}
              >
                {formatPct(projectedMargin)}
              </span>
            </div>
            <div
              className={`mt-0.5 text-sm font-semibold sm:text-base ${
                projectedNetProfit >= 0 ? 'text-zinc-100' : 'text-red-400'
              }`}
            >
              <RollingNumber value={projectedNetProfit} formatter={formatSar} />
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
