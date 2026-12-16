import { useState } from 'react';
import type { RoundSettlementReport, TeamState } from '@iradi/shared';
import {
  AlertOctagon,
  Award,
  Flame,
  Percent,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { formatPct, formatSar, formatUnits } from '../../lib/format';
import { BottomSheet } from '../ui/BottomSheet';
import { RollingNumber } from '../ui/RollingNumber';
import { DualComparisonStrip } from './DualComparisonStrip';
import { MarginBridgeWaterfall } from './MarginBridgeWaterfall';
import { TrialBalanceLedger } from './TrialBalanceLedger';

interface RoundResultsViewProps {
  team: TeamState;
  report: RoundSettlementReport;
  isFinalDebrief?: boolean;
}

export function RoundResultsView({
  team,
  report,
  isFinalDebrief = false,
}: RoundResultsViewProps) {
  const [breakdownType, setBreakdownType] = useState<'waste' | 'spoilage' | null>(null);
  const m = report.metrics;
  const f = report.financials;

  const demandVariancePct =
    m.nominalBudgetedDemand > 0
      ? ((m.actualDemand - m.nominalBudgetedDemand) / m.nominalBudgetedDemand) * 100
      : 0;
  const salesRateVariancePct = m.actualSalesRatePct - m.nominalSalesRatePct;
  const marginVariancePct = m.actualProfitMarginPct - m.nominalProfitMarginPct;

  return (
    <div className="space-y-4 pb-8">
      {/* Hero Settlement Summary Card */}
      <section className="iradi-surface rounded-2xl p-5">
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.07] pb-4">
          <div>
            <div className="text-[11px] font-semibold text-[#E2B75B]">
              {isFinalDebrief
                ? 'التقرير الختامي الشامل (6 جولات)'
                : `نتائج تسوية الجولة ${report.round}`}
            </div>
            <h2 className="mt-0.5 text-lg font-bold text-zinc-100">{team.teamName}</h2>
          </div>
          <div className="rounded-xl border border-[#E2B75B]/35 bg-[#E2B75B]/10 px-3 py-1.5 text-center">
            <div className="text-[10px] text-zinc-400">النقاط التراكمية</div>
            <div className="font-mono text-base font-bold tabular-nums text-[#F3D58D]">
              {report.scoreAfter.toFixed(1)}
            </div>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div>
            <div className="text-[11px] text-zinc-400">صافي الربح الفعلي</div>
            <div
              className={`mt-1 text-2xl font-semibold tracking-tight ${
                f.netProfitSar >= 0 ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              <RollingNumber value={f.netProfitSar} formatter={formatSar} />
            </div>
          </div>
          <div>
            <div className="text-[11px] text-zinc-400">النقدية الختامية</div>
            <div className="mt-1 text-2xl font-semibold tracking-tight text-zinc-100">
              <RollingNumber value={f.endingCashSar} formatter={formatSar} />
            </div>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <div className="text-[11px] text-zinc-400">صافي المبيعات ({formatUnits(f.unitsSold)})</div>
            <div className="mt-1 text-xl font-semibold text-[#F3D58D]">
              <RollingNumber value={f.netRevenueSar} formatter={formatSar} />
            </div>
          </div>
        </div>
      </section>

      {/* Dynamic AI Economic Story */}
      <section className="iradi-surface-elevated rounded-2xl border-[#E2B75B]/25 p-4">
        <div className="flex items-center gap-2 text-xs font-bold text-[#F3D58D]">
          <Sparkles size={16} strokeWidth={1.6} />
          <span>تقرير الموجه الاقتصادي للسوق</span>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-zinc-200">{team.activeNarrativeAr}</p>
        <div className="mt-2.5 flex flex-wrap gap-2 text-[10px] text-zinc-400">
          <span className="rounded-md border border-white/[0.08] bg-[#09090B] px-2 py-1 font-mono">
            معامل الطلب القادم: {team.activeModifiers.marketDemandMultiplier.toFixed(2)}x
          </span>
          <span className="rounded-md border border-white/[0.08] bg-[#09090B] px-2 py-1 font-mono">
            معامل الشحن: {team.activeModifiers.freightCostMultiplier.toFixed(2)}x
          </span>
          <span className="rounded-md border border-white/[0.08] bg-[#09090B] px-2 py-1 font-mono">
            خصم موردين إضافي: {formatPct(team.activeModifiers.supplierDiscountBonus * 100)}
          </span>
        </div>
      </section>

      {/* Metrics 1, 2, 3, 4, 8, 9: Bloomberg Dual Comparison Strips */}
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

      {/* Profit Margin Bridge Waterfall */}
      <MarginBridgeWaterfall steps={f.marginBridge} />

      {/* Metrics 10, 11, 12, 13: Operational Risk & Financing Bento */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setBreakdownType('waste')}
          className="iradi-surface rounded-2xl p-4 text-start transition-colors hover:border-white/20"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-zinc-400">10. نسبة الهدر</span>
            <Flame size={16} strokeWidth={1.6} className="text-amber-400" />
          </div>
          <div className="mt-2 font-mono text-xl font-bold tabular-nums text-amber-300">
            {formatPct(m.wastePct)}
          </div>
          <div className="mt-1 text-[11px] text-zinc-400">
            الإجمالي: {formatSar(m.wasteBreakdown.totalWasteSar)} (اضغط للتفصيل)
          </div>
        </button>

        <button
          type="button"
          onClick={() => setBreakdownType('spoilage')}
          className="iradi-surface rounded-2xl p-4 text-start transition-colors hover:border-white/20"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-zinc-400">11. نسبة التلف</span>
            <AlertOctagon size={16} strokeWidth={1.6} className="text-red-400" />
          </div>
          <div className="mt-2 font-mono text-xl font-bold tabular-nums text-red-400">
            {formatPct(m.spoilagePct)}
          </div>
          <div className="mt-1 text-[11px] text-zinc-400">
            {formatUnits(m.spoilageBreakdown.totalSpoiledUnits)} (اضغط للتفصيل)
          </div>
        </button>

        <div className="iradi-surface rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-zinc-400">12. خصومات الموردين</span>
            <Award size={16} strokeWidth={1.6} className="text-emerald-400" />
          </div>
          <div className="mt-2 font-mono text-xl font-bold tabular-nums text-emerald-400">
            {formatSar(m.supplierDiscounts.totalSar)}
          </div>
          <div className="mt-1 font-mono text-[11px] text-zinc-400">
            نسبة التوفير: {formatPct(m.supplierDiscounts.effectivePct)}
          </div>
        </div>

        <div className="iradi-surface rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-zinc-400">13. فوائد التمويل</span>
            <Percent size={16} strokeWidth={1.6} className="text-[#E2B75B]" />
          </div>
          <div className="mt-2 font-mono text-xl font-bold tabular-nums text-[#F3D58D]">
            {formatPct(m.financingInterestRate.annualRatePct)}
          </div>
          <div className="mt-1 font-mono text-[11px] text-zinc-400">
            D/E: {m.financingInterestRate.debtToEquityRatio} • المدفوع:{' '}
            {formatSar(m.financingInterestRate.interestPaidSar)}
          </div>
        </div>
      </div>

      {/* Metrics 5, 6, 7: Department Trial Balance Ledger */}
      <TrialBalanceLedger balances={m.departmentTrialBalances} />

      {/* Carryover Operational Strip */}
      <section className="iradi-surface grid grid-cols-3 gap-2 rounded-2xl p-4 text-center">
        <div>
          <div className="flex items-center justify-center gap-1 text-[10px] text-zinc-400">
            <TrendingUp size={13} strokeWidth={1.6} className="text-sky-400" />
            <span>مخزون ختامي</span>
          </div>
          <div className="mt-1 font-mono text-xs font-semibold tabular-nums text-zinc-100">
            {formatUnits(f.endingInventoryUnits)}
          </div>
        </div>
        <div>
          <div className="flex items-center justify-center gap-1 text-[10px] text-zinc-400">
            <TrendingDown size={13} strokeWidth={1.6} className="text-[#E2B75B]" />
            <span>بالطريق (بحري)</span>
          </div>
          <div className="mt-1 font-mono text-xs font-semibold tabular-nums text-zinc-100">
            {formatUnits(f.endingInTransitUnits)}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-zinc-400">معدل التدوير</div>
          <div className="mt-1 font-mono text-xs font-semibold tabular-nums text-emerald-400">
            {f.inventoryTurnoverRate.toFixed(2)}x
          </div>
        </div>
      </section>

      {/* Slide-up Breakdown Sheet for Waste / Spoilage */}
      <BottomSheet
        open={breakdownType !== null}
        onClose={() => setBreakdownType(null)}
        title={breakdownType === 'waste' ? 'تفصيل خسائر الهدر' : 'تفصيل خسائر التلف'}
        subtitle={`الجولة ${report.round} — ${team.teamName}`}
      >
        {breakdownType === 'waste' ? (
          <div className="divide-y divide-white/[0.07] text-xs">
            <div className="flex justify-between py-2.5">
              <span className="text-zinc-300">إنفاق إعلاني مهدر (بسبب نفاد المخزون)</span>
              <span className="font-mono tabular-nums text-amber-300">
                {formatSar(m.wasteBreakdown.wastedAdSpendSar)}
              </span>
            </div>
            <div className="flex justify-between py-2.5">
              <span className="text-zinc-300">تخزين خارجي 3PL فوق السعة</span>
              <span className="font-mono tabular-nums text-amber-300">
                {formatSar(m.wasteBreakdown.external3plSar)}
              </span>
            </div>
            <div className="flex justify-between py-2.5">
              <span className="text-zinc-300">غرامة عجز عقود B2B</span>
              <span className="font-mono tabular-nums text-amber-300">
                {formatSar(m.wasteBreakdown.b2bSlaPenaltySar)}
              </span>
            </div>
            <div className="flex justify-between py-2.5">
              <span className="text-zinc-300">غرامة الحد الأدنى للعقد الإطاري</span>
              <span className="font-mono tabular-nums text-amber-300">
                {formatSar(m.wasteBreakdown.contractShortfallSar)}
              </span>
            </div>
            <div className="flex justify-between py-2.5">
              <span className="text-zinc-300">خسائر التصفية القسرية للفائض</span>
              <span className="font-mono tabular-nums text-amber-300">
                {formatSar(m.wasteBreakdown.salvageLossSar)}
              </span>
            </div>
            <div className="flex justify-between py-2.5 font-bold">
              <span className="text-zinc-100">إجمالي الهدر</span>
              <span className="font-mono tabular-nums text-[#F3D58D]">
                {formatSar(m.wasteBreakdown.totalWasteSar)}
              </span>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.07] text-xs">
            <div className="flex justify-between py-2.5">
              <span className="text-zinc-300">عيوب تصنيع واردة من الموردين</span>
              <span className="font-mono tabular-nums text-red-300">
                {formatUnits(m.spoilageBreakdown.incomingDefectUnits)}
              </span>
            </div>
            <div className="flex justify-between py-2.5">
              <span className="text-zinc-300">أضرار النقل والشحن</span>
              <span className="font-mono tabular-nums text-red-300">
                {formatUnits(m.spoilageBreakdown.transitDamageUnits)}
              </span>
            </div>
            <div className="flex justify-between py-2.5">
              <span className="text-zinc-300">تلف تقادم التخزين</span>
              <span className="font-mono tabular-nums text-red-300">
                {formatUnits(m.spoilageBreakdown.storageAgingUnits)}
              </span>
            </div>
            <div className="flex justify-between py-2.5 font-bold">
              <span className="text-zinc-100">إجمالي تكلفة التلف</span>
              <span className="font-mono tabular-nums text-red-400">
                {formatSar(m.spoilageBreakdown.spoilageCostSar)}
              </span>
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
