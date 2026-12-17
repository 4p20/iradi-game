import { useEffect, useState } from 'react';
import type { RoundSettlementReport, TeamState } from '@iradi/shared';
import confetti from 'canvas-confetti';
import {
  AlertOctagon,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FastForward,
  Flame,
  FolderOpen,
  Newspaper,
  Percent,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useCountdown } from '../../hooks/useCountdown';
import { formatNumeric, formatPct, formatSar, formatUnits } from '../../lib/format';
import { soundEngine } from '../../utils/soundEngine';
import { BottomSheet } from '../ui/BottomSheet';
import { RollingNumber } from '../ui/RollingNumber';
import { DualComparisonStrip } from './DualComparisonStrip';
import { MarginBridgeWaterfall } from './MarginBridgeWaterfall';
import { TrialBalanceLedger } from './TrialBalanceLedger';

interface RoundResultsViewProps {
  team: TeamState;
  report: RoundSettlementReport;
  totalRounds?: number;
  isFinalDebrief?: boolean;
  phaseEndsAt?: number | null;
  clockOffsetMs?: number;
  isReadyForNext?: boolean;
  readyCount?: number;
  humanCount?: number;
  onToggleReady?: (next: boolean) => void;
}

export function RoundResultsView({
  team,
  report,
  totalRounds = 6,
  isFinalDebrief = false,
  phaseEndsAt = null,
  clockOffsetMs = 0,
  isReadyForNext = false,
  readyCount = 0,
  humanCount = 0,
  onToggleReady,
}: RoundResultsViewProps) {
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [breakdownType, setBreakdownType] = useState<'waste' | 'spoilage' | null>(null);
  const { formatted, isUrgent } = useCountdown(phaseEndsAt, clockOffsetMs);
  const m = report.metrics;
  const f = report.financials;

  useEffect(() => {
    soundEngine.playGavel();
    if (f.netProfitSar > 0) {
      const t = window.setTimeout(() => soundEngine.playCashRegister(), 280);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [report.round, f.netProfitSar]);

  useEffect(() => {
    if (!isFinalDebrief) return;
    confetti({
      particleCount: 90,
      spread: 70,
      origin: { y: 0.6 },
      colors: ['#1B5E3A', '#B8860B', '#B9382C', '#FEF08A'],
    });
  }, [isFinalDebrief]);

  const demandVariancePct =
    m.nominalBudgetedDemand > 0
      ? ((m.actualDemand - m.nominalBudgetedDemand) / m.nominalBudgetedDemand) * 100
      : 0;
  const salesRateVariancePct = m.actualSalesRatePct - m.nominalSalesRatePct;
  const marginVariancePct = m.actualProfitMarginPct - m.nominalProfitMarginPct;

  const isProfit = f.netProfitSar >= 0;

  return (
    <div className="space-y-4 pb-8">
      {/* Automated Next-Round Fast-Forward Strip */}
      {!isFinalDebrief && onToggleReady ? (
        <div className="manila-folder flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3.5">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex items-center gap-1.5 rounded-xl border-2 border-[#1C1917] px-3 py-1.5 ${
                isUrgent ? 'bg-[#FEE2E2] text-[#991B1B]' : 'bg-[#FFFDF7] text-[#1C1917]'
              }`}
            >
              <Clock size={15} strokeWidth={2.2} />
              <span dir="ltr" className="font-mono text-sm font-bold tabular-nums">
                {formatted}
              </span>
            </div>
            <div className="font-sans text-xs font-bold tracking-normal text-[#5C3A21]">
              <div>
                {report.round >= totalRounds
                  ? 'الانتقال للتتويج النهائي'
                  : 'الانتقال للجولة التالية'}
              </div>
              <div className="text-[11px] text-[#57534E]">
                جاهز:{' '}
                <span dir="ltr" className="font-mono tabular-nums text-[#1C1917]">
                  {readyCount}/{humanCount}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playCalcClick();
              onToggleReady(!isReadyForNext);
            }}
            className={`stamp-press inline-flex h-11 items-center gap-2 rounded-xl border-2 border-[#1C1917] px-4 font-display text-xs font-bold tracking-normal shadow-[3px_3px_0px_#1C1917] ${
              isReadyForNext
                ? 'bg-[#15803D] text-[#FFFDF7]'
                : 'bg-[#FEF08A] text-[#1C1917]'
            }`}
          >
            {isReadyForNext ? (
              <CheckCircle2 size={16} strokeWidth={2.4} />
            ) : (
              <FastForward size={16} strokeWidth={2.3} />
            )}
            <span>
              {isReadyForNext
                ? 'جاهز — بانتظار البقية'
                : report.round >= totalRounds
                  ? 'جاهز للنتائج النهائية'
                  : 'جاهز للجولة التالية'}
            </span>
          </button>
        </div>
      ) : null}

      {/* Stage 1: Front Page Printed Newspaper ("جريدة إيرادي الاقتصادية") */}
      <article className="newsprint-sheet relative overflow-hidden rounded-2xl p-4 sm:p-6">
        <header className="border-b-4 border-double border-[#1C1917] pb-3 text-center">
          <div className="flex items-center justify-between text-[10px] font-bold text-[#57534E]">
            <span className="font-sans tracking-normal">
              {isFinalDebrief ? 'العدد الختامي الخاص' : `العدد رقم ${report.round}`}
            </span>
            <span className="font-sans tracking-normal">{team.teamName}</span>
            <span dir="ltr" className="font-mono tabular-nums">
              ROUND {report.round}/{totalRounds}
            </span>
          </div>

          <div className="mt-2 flex items-center justify-center gap-2">
            <Newspaper size={22} strokeWidth={2.2} className="text-[#1C1917]" />
            <h1 className="font-display text-2xl font-bold tracking-normal text-[#1C1917] sm:text-3xl">
              جريدة إيرادي الاقتصادية
            </h1>
          </div>
        </header>

        <div className="mt-4 flex flex-col gap-3 border-b-2 border-[#1C1917]/25 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1">
            <div className="inline-block rounded-md border border-[#1C1917] bg-[#1C1917] px-2 py-0.5 font-sans text-[10px] font-bold tracking-normal text-[#FFFDF7]">
              خبر السوق العاجل
            </div>
            <h2 className="mt-1.5 font-display text-base font-bold leading-snug tracking-normal text-[#1C1917] sm:text-lg">
              {team.activeBreakingHeadlineAr}
            </h2>
            <p className="mt-1.5 font-sans text-xs font-medium leading-relaxed tracking-normal text-[#44403C]">
              {team.activeNarrativeAr}
            </p>
          </div>

          <div
            className={`shrink-0 self-start rounded-xl border-[3px] px-4 py-2 text-center shadow-[3px_3px_0px_#1C1917] sm:self-center -rotate-3 ${
              isProfit
                ? 'border-[#15803D] bg-[#DCFCE7] text-[#14532D]'
                : 'border-[#B91C1C] bg-[#FEE2E2] text-[#7F1D1D]'
            }`}
          >
            <div className="font-display text-sm font-bold tracking-normal">
              {isProfit ? 'أرباح معتمدة' : 'عجز مالي'}
            </div>
            <div className="mt-0.5 font-sans text-[11px] font-bold tracking-normal">
              النقاط:{' '}
              <span dir="ltr" className="font-mono tabular-nums">
                {report.scoreAfter.toFixed(1)}
              </span>
            </div>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="paper-card rounded-xl p-3.5">
            <div className="font-sans text-[11px] font-bold tracking-normal text-[#57534E]">
              صافي الربح الفعلي
            </div>
            <div
              className={`mt-1 text-xl font-bold sm:text-2xl ${
                isProfit ? 'text-[#15803D]' : 'text-[#B91C1C]'
              }`}
            >
              <RollingNumber value={f.netProfitSar} formatter={formatSar} />
            </div>
          </div>

          <div className="paper-card rounded-xl p-3.5">
            <div className="font-sans text-[11px] font-bold tracking-normal text-[#57534E]">
              النقدية الختامية
            </div>
            <div className="mt-1 text-xl font-bold text-[#1C1917] sm:text-2xl">
              <RollingNumber value={f.endingCashSar} formatter={formatSar} />
            </div>
          </div>

          <div className="paper-card rounded-xl p-3.5">
            <div className="font-sans text-[11px] font-bold tracking-normal text-[#57534E]">
              صافي المبيعات (
              <span dir="ltr" className="font-mono tabular-nums">
                {formatNumeric(f.unitsSold)}
              </span>{' '}
              وحدة)
            </div>
            <div className="mt-1 text-xl font-bold text-[#854D0E] sm:text-2xl">
              <RollingNumber value={f.netRevenueSar} formatter={formatSar} />
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <span className="rounded-lg border-2 border-[#1C1917] bg-[#FFFDF7] px-2.5 py-1 font-sans text-[11px] font-bold tracking-normal text-[#1C1917]">
            معامل الطلب القادم:{' '}
            <span dir="ltr" className="font-mono tabular-nums">
              {team.activeModifiers.marketDemandMultiplier.toFixed(2)}x
            </span>
          </span>
          <span className="rounded-lg border-2 border-[#1C1917] bg-[#FFFDF7] px-2.5 py-1 font-sans text-[11px] font-bold tracking-normal text-[#1C1917]">
            معامل الشحن:{' '}
            <span dir="ltr" className="font-mono tabular-nums">
              {team.activeModifiers.freightCostMultiplier.toFixed(2)}x
            </span>
          </span>
          <span className="rounded-lg border-2 border-[#1C1917] bg-[#FFFDF7] px-2.5 py-1 font-sans text-[11px] font-bold tracking-normal text-[#1C1917]">
            خصم موردين إضافي:{' '}
            <span dir="ltr" className="font-mono tabular-nums">
              {formatPct(team.activeModifiers.supplierDiscountBonus * 100)}
            </span>
          </span>
        </div>
      </article>

      <DualComparisonStrip
        items={[
          {
            id: 'demand',
            titleAr: '1 و 2: الطلب الاسمي مقابل الطلب الفعلي',
            nominalLabelAr: 'الطلب الاسمي',
            actualLabelAr: 'الطلب الفعلي',
            nominalValue: m.nominalBudgetedDemand,
            actualValue: m.actualDemand,
            formatValue: formatUnits,
            variancePct: demandVariancePct,
          },
          {
            id: 'salesRate',
            titleAr: '3 و 4: نسبة المبيعات الاسمية مقابل الفعلية',
            nominalLabelAr: 'النسبة الاسمية',
            actualLabelAr: 'النسبة الفعلية',
            nominalValue: m.nominalSalesRatePct,
            actualValue: m.actualSalesRatePct,
            formatValue: (v) => formatPct(v),
            variancePct: salesRateVariancePct,
          },
          {
            id: 'margin',
            titleAr: '8 و 9: هامش الربح الاسمي مقابل الفعلي',
            nominalLabelAr: 'الهامش الاسمي',
            actualLabelAr: 'الهامش الفعلي',
            nominalValue: m.nominalProfitMarginPct,
            actualValue: m.actualProfitMarginPct,
            formatValue: (v) => formatPct(v),
            variancePct: marginVariancePct,
          },
        ]}
      />

      {/* Stage 2: Expandable Manila Folder Tab for Full 13-Metric Ledger */}
      <div className="manila-folder overflow-hidden rounded-2xl">
        <button
          type="button"
          onClick={() => {
            soundEngine.playPaperRustle();
            setLedgerOpen((v) => !v);
          }}
          className="flex w-full items-center justify-between gap-3 bg-[#E8D7B4] px-4 py-3.5 text-start transition-colors hover:bg-[#E2CEAA]"
        >
          <div className="flex items-center gap-2.5">
            <FolderOpen size={20} strokeWidth={2.2} className="text-[#5C3A21]" />
            <span className="font-display text-sm font-bold tracking-normal text-[#1C1917]">
              افتح كشف الـ 13 معيار وميزان المراجعة
            </span>
          </div>
          {ledgerOpen ? (
            <ChevronUp size={18} strokeWidth={2.4} className="text-[#1C1917]" />
          ) : (
            <ChevronDown size={18} strokeWidth={2.4} className="text-[#1C1917]" />
          )}
        </button>

        {ledgerOpen ? (
          <div className="space-y-4 p-4">
            <MarginBridgeWaterfall steps={f.marginBridge} />

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playPaperRustle();
                  setBreakdownType('waste');
                }}
                className="stamp-press paper-card rounded-xl p-3.5 text-start"
              >
                <div className="flex items-center justify-between">
                  <span className="font-sans text-[11px] font-bold tracking-normal text-[#57534E]">
                    10. نسبة الهدر
                  </span>
                  <Flame size={16} strokeWidth={2.2} className="text-[#B45309]" />
                </div>
                <div dir="ltr" className="mt-1.5 font-mono text-xl font-bold tabular-nums text-[#B45309]">
                  {formatPct(m.wastePct)}
                </div>
                <div className="mt-1 font-sans text-[11px] font-bold tracking-normal text-[#57534E]">
                  الإجمالي:{' '}
                  <span dir="ltr" className="font-mono tabular-nums">
                    {formatNumeric(m.wasteBreakdown.totalWasteSar)}
                  </span>{' '}
                  ر.س (تفصيل)
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playPaperRustle();
                  setBreakdownType('spoilage');
                }}
                className="stamp-press paper-card rounded-xl p-3.5 text-start"
              >
                <div className="flex items-center justify-between">
                  <span className="font-sans text-[11px] font-bold tracking-normal text-[#57534E]">
                    11. نسبة التلف
                  </span>
                  <AlertOctagon size={16} strokeWidth={2.2} className="text-[#B91C1C]" />
                </div>
                <div dir="ltr" className="mt-1.5 font-mono text-xl font-bold tabular-nums text-[#B91C1C]">
                  {formatPct(m.spoilagePct)}
                </div>
                <div className="mt-1 font-sans text-[11px] font-bold tracking-normal text-[#57534E]">
                  <span dir="ltr" className="font-mono tabular-nums">
                    {formatNumeric(m.spoilageBreakdown.totalSpoiledUnits)}
                  </span>{' '}
                  وحدة (تفصيل)
                </div>
              </button>

              <div className="paper-card rounded-xl p-3.5">
                <div className="flex items-center justify-between">
                  <span className="font-sans text-[11px] font-bold tracking-normal text-[#57534E]">
                    12. خصومات الموردين
                  </span>
                  <Award size={16} strokeWidth={2.2} className="text-[#15803D]" />
                </div>
                <div className="mt-1.5 inline-flex items-baseline gap-1 font-bold text-[#15803D]">
                  <span dir="ltr" className="font-mono text-xl tabular-nums">
                    {formatNumeric(m.supplierDiscounts.totalSar)}
                  </span>
                  <span className="font-sans text-xs tracking-normal">ر.س</span>
                </div>
                <div className="mt-1 font-sans text-[11px] font-bold tracking-normal text-[#57534E]">
                  نسبة التوفير:{' '}
                  <span dir="ltr" className="font-mono tabular-nums">
                    {formatPct(m.supplierDiscounts.effectivePct)}
                  </span>
                </div>
              </div>

              <div className="paper-card rounded-xl p-3.5">
                <div className="flex items-center justify-between">
                  <span className="font-sans text-[11px] font-bold tracking-normal text-[#57534E]">
                    13. فوائد التمويل
                  </span>
                  <Percent size={16} strokeWidth={2.2} className="text-[#B8860B]" />
                </div>
                <div dir="ltr" className="mt-1.5 font-mono text-xl font-bold tabular-nums text-[#854D0E]">
                  {formatPct(m.financingInterestRate.annualRatePct)}
                </div>
                <div className="mt-1 font-sans text-[11px] font-bold tracking-normal text-[#57534E]">
                  المدفوع:{' '}
                  <span dir="ltr" className="font-mono tabular-nums">
                    {formatNumeric(m.financingInterestRate.interestPaidSar)}
                  </span>{' '}
                  ر.س
                </div>
              </div>
            </div>

            <TrialBalanceLedger balances={m.departmentTrialBalances} />

            <section className="paper-card grid grid-cols-3 gap-2 rounded-xl p-3.5 text-center">
              <div>
                <div className="flex items-center justify-center gap-1 font-sans text-[10px] font-bold tracking-normal text-[#57534E]">
                  <TrendingUp size={13} strokeWidth={2.2} className="text-[#1D4ED8]" />
                  <span>مخزون ختامي</span>
                </div>
                <div className="mt-1 inline-flex items-baseline gap-1 font-bold text-[#1C1917]">
                  <span dir="ltr" className="font-mono text-xs tabular-nums">
                    {formatNumeric(f.endingInventoryUnits)}
                  </span>
                  <span className="font-sans text-[10px] tracking-normal">وحدة</span>
                </div>
              </div>
              <div>
                <div className="flex items-center justify-center gap-1 font-sans text-[10px] font-bold tracking-normal text-[#57534E]">
                  <TrendingDown size={13} strokeWidth={2.2} className="text-[#B8860B]" />
                  <span>بالطريق (بحري)</span>
                </div>
                <div className="mt-1 inline-flex items-baseline gap-1 font-bold text-[#1C1917]">
                  <span dir="ltr" className="font-mono text-xs tabular-nums">
                    {formatNumeric(f.endingInTransitUnits)}
                  </span>
                  <span className="font-sans text-[10px] tracking-normal">وحدة</span>
                </div>
              </div>
              <div>
                <div className="font-sans text-[10px] font-bold tracking-normal text-[#57534E]">
                  معدل التدوير
                </div>
                <div dir="ltr" className="mt-1 font-mono text-xs font-bold tabular-nums text-[#15803D]">
                  {f.inventoryTurnoverRate.toFixed(2)}x
                </div>
              </div>
            </section>
          </div>
        ) : null}
      </div>

      <BottomSheet
        open={breakdownType !== null}
        onClose={() => setBreakdownType(null)}
        title={breakdownType === 'waste' ? 'تفصيل خسائر الهدر' : 'تفصيل خسائر التلف'}
        subtitle={`الجولة ${report.round} — ${team.teamName}`}
      >
        {breakdownType === 'waste' ? (
          <div className="divide-y-2 divide-dashed divide-[#1C1917]/15 text-xs">
            <div className="flex justify-between py-2.5">
              <span className="font-sans font-bold tracking-normal text-[#1C1917]">
                إنفاق إعلاني مهدر (نفاد مخزون)
              </span>
              <span className="inline-flex items-baseline gap-1 font-bold text-[#B45309]">
                <span dir="ltr" className="font-mono tabular-nums">
                  {formatNumeric(m.wasteBreakdown.wastedAdSpendSar)}
                </span>
                <span className="font-sans tracking-normal">ر.س</span>
              </span>
            </div>
            <div className="flex justify-between py-2.5">
              <span className="font-sans font-bold tracking-normal text-[#1C1917]">
                تخزين خارجي فوق السعة
              </span>
              <span className="inline-flex items-baseline gap-1 font-bold text-[#B45309]">
                <span dir="ltr" className="font-mono tabular-nums">
                  {formatNumeric(m.wasteBreakdown.external3plSar)}
                </span>
                <span className="font-sans tracking-normal">ر.س</span>
              </span>
            </div>
            <div className="flex justify-between py-2.5">
              <span className="font-sans font-bold tracking-normal text-[#1C1917]">
                غرامة عجز عقود الشركات
              </span>
              <span className="inline-flex items-baseline gap-1 font-bold text-[#B45309]">
                <span dir="ltr" className="font-mono tabular-nums">
                  {formatNumeric(m.wasteBreakdown.b2bSlaPenaltySar)}
                </span>
                <span className="font-sans tracking-normal">ر.س</span>
              </span>
            </div>
            <div className="flex justify-between py-2.5">
              <span className="font-sans font-bold tracking-normal text-[#1C1917]">
                غرامة الحد الأدنى للعقد الإطاري
              </span>
              <span className="inline-flex items-baseline gap-1 font-bold text-[#B45309]">
                <span dir="ltr" className="font-mono tabular-nums">
                  {formatNumeric(m.wasteBreakdown.contractShortfallSar)}
                </span>
                <span className="font-sans tracking-normal">ر.س</span>
              </span>
            </div>
            <div className="flex justify-between py-2.5">
              <span className="font-sans font-bold tracking-normal text-[#1C1917]">
                خسائر التصفية القسرية للفائض
              </span>
              <span className="inline-flex items-baseline gap-1 font-bold text-[#B45309]">
                <span dir="ltr" className="font-mono tabular-nums">
                  {formatNumeric(m.wasteBreakdown.salvageLossSar)}
                </span>
                <span className="font-sans tracking-normal">ر.س</span>
              </span>
            </div>
            <div className="flex justify-between py-2.5 font-bold">
              <span className="font-sans tracking-normal text-[#1C1917]">إجمالي الهدر</span>
              <span className="inline-flex items-baseline gap-1 text-[#B91C1C]">
                <span dir="ltr" className="font-mono tabular-nums">
                  {formatNumeric(m.wasteBreakdown.totalWasteSar)}
                </span>
                <span className="font-sans tracking-normal">ر.س</span>
              </span>
            </div>
          </div>
        ) : (
          <div className="divide-y-2 divide-dashed divide-[#1C1917]/15 text-xs">
            <div className="flex justify-between py-2.5">
              <span className="font-sans font-bold tracking-normal text-[#1C1917]">
                عيوب تصنيع واردة من الموردين
              </span>
              <span className="inline-flex items-baseline gap-1 font-bold text-[#B91C1C]">
                <span dir="ltr" className="font-mono tabular-nums">
                  {formatNumeric(m.spoilageBreakdown.incomingDefectUnits)}
                </span>
                <span className="font-sans tracking-normal">وحدة</span>
              </span>
            </div>
            <div className="flex justify-between py-2.5">
              <span className="font-sans font-bold tracking-normal text-[#1C1917]">
                أضرار النقل والشحن
              </span>
              <span className="inline-flex items-baseline gap-1 font-bold text-[#B91C1C]">
                <span dir="ltr" className="font-mono tabular-nums">
                  {formatNumeric(m.spoilageBreakdown.transitDamageUnits)}
                </span>
                <span className="font-sans tracking-normal">وحدة</span>
              </span>
            </div>
            <div className="flex justify-between py-2.5">
              <span className="font-sans font-bold tracking-normal text-[#1C1917]">
                تلف تقادم التخزين
              </span>
              <span className="inline-flex items-baseline gap-1 font-bold text-[#B91C1C]">
                <span dir="ltr" className="font-mono tabular-nums">
                  {formatNumeric(m.spoilageBreakdown.storageAgingUnits)}
                </span>
                <span className="font-sans tracking-normal">وحدة</span>
              </span>
            </div>
            <div className="flex justify-between py-2.5 font-bold">
              <span className="font-sans tracking-normal text-[#1C1917]">إجمالي تكلفة التلف</span>
              <span className="inline-flex items-baseline gap-1 text-[#B91C1C]">
                <span dir="ltr" className="font-mono tabular-nums">
                  {formatNumeric(m.spoilageBreakdown.spoilageCostSar)}
                </span>
                <span className="font-sans tracking-normal">ر.س</span>
              </span>
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
