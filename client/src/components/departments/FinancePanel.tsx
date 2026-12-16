import {
  HEDGING_COST_PER_ROUND,
  MAX_CREDIT_LINE,
  MAX_SHORT_TERM_LOAN,
  type DraftPreviewResult,
  type FinanceDraft,
  type TeamState,
} from '@iradi/shared';
import { Landmark, Percent, Shield } from 'lucide-react';
import { DEPT_META, formatPct, formatSar } from '../../lib/format';
import { RollingNumber } from '../ui/RollingNumber';
import { SegmentedControl } from '../ui/SegmentedControl';
import { TactileSlider } from '../ui/TactileSlider';
import { ToggleSwitch } from '../ui/ToggleSwitch';

interface FinancePanelProps {
  team: TeamState;
  draft: FinanceDraft;
  preview: DraftPreviewResult;
  pulsingMetrics: Set<string>;
  onPatch: (patch: Partial<FinanceDraft>) => void;
  onTick: () => void;
}

export function FinancePanel({
  team,
  draft,
  preview,
  pulsingMetrics,
  onPatch,
  onTick,
}: FinancePanelProps) {
  const procActual = preview.projectedDepartmentCosts.procurement;
  const scActual = preview.projectedDepartmentCosts.supplyChain;
  const smActual = preview.projectedDepartmentCosts.salesMarketing;
  const interestInfo = preview.projectedReport.metrics.financingInterestRate;

  const capPulse = (dept: string) =>
    pulsingMetrics.has(`dept:${dept}`) ? 'ripple-pulse-gold' : '';

  return (
    <div className="space-y-4">
      {/* Section Header */}
      <div className="iradi-surface rounded-2xl p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className={`h-2.5 w-2.5 rounded-full ${DEPT_META.finance.dotClass}`} />
            <div>
              <h2 className="text-sm font-bold text-zinc-100">خزينة المالية وضبط السقوف</h2>
              <p className="text-[11px] text-zinc-400">
                تحديد سقوف الميزانية للإدارات وإدارة السيولة والديون والتحوط
              </p>
            </div>
          </div>
          <Landmark size={18} strokeWidth={1.6} className="text-[#E2B75B]" />
        </div>

        {/* Starting Liquidity Summary Bento */}
        <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/[0.07] pt-3">
          <div>
            <div className="text-[10px] text-zinc-400">السيولة المتاحة</div>
            <div className="mt-0.5 text-xs font-semibold text-zinc-100">
              <RollingNumber value={preview.startingLiquiditySar} formatter={formatSar} />
            </div>
          </div>
          <div>
            <div className="text-[10px] text-zinc-400">الالتزامات الفورية</div>
            <div className="mt-0.5 text-xs font-semibold text-amber-300">
              <RollingNumber value={preview.upfrontDraftCommitmentsSar} formatter={formatSar} />
            </div>
          </div>
          <div>
            <div className="text-[10px] text-zinc-400">الرصيد الديني</div>
            <div className="mt-0.5 text-xs font-semibold text-zinc-200">
              <RollingNumber
                value={preview.projectedReport.financials.endingDebtBalanceSar}
                formatter={formatSar}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Department Budget Caps */}
      <section className="iradi-surface space-y-4 rounded-2xl p-4">
        <div className="flex items-center justify-between border-b border-white/[0.07] pb-2.5">
          <h3 className="text-xs font-bold text-zinc-200">سقوف ميزانيات الإدارات (Budget Caps)</h3>
          <span className="font-mono text-[11px] text-zinc-400">الالتزام الصارم</span>
        </div>

        <ToggleSwitch
          label="تفعيل القفل الصارم للسقوف (enforceStrictCaps)"
          description="يمنع اعتماد خطة الفريق إذا تجاوز أي قسم السقف المالي المخصص له."
          checked={draft.enforceStrictCaps}
          onChange={(v) => onPatch({ enforceStrictCaps: v })}
          onTick={onTick}
          accent="gold"
        />

        <div className={`rounded-xl border border-white/[0.07] bg-[#09090B]/60 p-3 ${capPulse('procurement')}`}>
          <TactileSlider
            label="سقف ميزانية المشتريات"
            value={draft.procurementBudgetCapSar}
            min={100_000}
            max={2_800_000}
            step={25_000}
            formatValue={formatSar}
            onChange={(v) => onPatch({ procurementBudgetCapSar: v })}
            onStepTick={onTick}
            accent={procActual > draft.procurementBudgetCapSar ? 'crimson' : 'violet'}
            hint={`الإنفاق الفعلي المتوقع للمشتريات: ${formatSar(procActual)}`}
          />
        </div>

        <div className={`rounded-xl border border-white/[0.07] bg-[#09090B]/60 p-3 ${capPulse('supplyChain')}`}>
          <TactileSlider
            label="سقف ميزانية سلاسل الإمداد"
            value={draft.supplyChainBudgetCapSar}
            min={50_000}
            max={900_000}
            step={10_000}
            formatValue={formatSar}
            onChange={(v) => onPatch({ supplyChainBudgetCapSar: v })}
            onStepTick={onTick}
            accent={scActual > draft.supplyChainBudgetCapSar ? 'crimson' : 'sky'}
            hint={`الإنفاق الفعلي المتوقع لسلاسل الإمداد: ${formatSar(scActual)}`}
          />
        </div>

        <div className={`rounded-xl border border-white/[0.07] bg-[#09090B]/60 p-3 ${capPulse('salesMarketing')}`}>
          <TactileSlider
            label="سقف ميزانية المبيعات والتسويق"
            value={draft.salesMarketingBudgetCapSar}
            min={20_000}
            max={400_000}
            step={5_000}
            formatValue={formatSar}
            onChange={(v) => onPatch({ salesMarketingBudgetCapSar: v })}
            onStepTick={onTick}
            accent={smActual > draft.salesMarketingBudgetCapSar ? 'crimson' : 'amber'}
            hint={`الإنفاق الفعلي المتوقع للمبيعات والتسويق: ${formatSar(smActual)}`}
          />
        </div>
      </section>

      {/* Financing Mix */}
      <section className="iradi-surface space-y-4 rounded-2xl p-4">
        <div className="flex items-center justify-between border-b border-white/[0.07] pb-2.5">
          <div className="flex items-center gap-2">
            <Percent size={15} strokeWidth={1.6} className="text-[#E2B75B]" />
            <h3 className="text-xs font-bold text-zinc-200">هيكل التمويل والسيولة</h3>
          </div>
          <span className="font-mono text-[11px] tabular-nums text-zinc-400">
            الفائدة الحالية: {formatPct(interestInfo.annualRatePct)}
          </span>
        </div>

        <TactileSlider
          label="سحب من التسهيل الائتماني الدوار"
          value={draft.creditLineDrawdownSar}
          min={0}
          max={Math.max(0, MAX_CREDIT_LINE - team.creditLineBalanceSar)}
          step={50_000}
          formatValue={formatSar}
          onChange={(v) => onPatch({ creditLineDrawdownSar: v })}
          onStepTick={onTick}
          accent="gold"
          hint={`الرصيد المستخدم حالياً: ${formatSar(team.creditLineBalanceSar)} من سقف ${formatSar(MAX_CREDIT_LINE)}`}
        />

        {team.creditLineBalanceSar > 0 ? (
          <TactileSlider
            label="سداد من التسهيل الائتماني القائم"
            value={Math.min(draft.creditLineRepaymentSar, team.creditLineBalanceSar)}
            min={0}
            max={team.creditLineBalanceSar}
            step={25_000}
            formatValue={formatSar}
            onChange={(v) => onPatch({ creditLineRepaymentSar: v })}
            onStepTick={onTick}
            accent="emerald"
          />
        ) : null}

        <TactileSlider
          label="قرض تشغيلي قصير الأجل (يسدد على جولتين)"
          value={draft.shortTermLoanDrawdownSar}
          min={0}
          max={MAX_SHORT_TERM_LOAN}
          step={50_000}
          formatValue={formatSar}
          onChange={(v) => onPatch({ shortTermLoanDrawdownSar: v })}
          onStepTick={onTick}
          accent="gold"
          hint={`نسبة الدين إلى الملكية المتوقعة: ${interestInfo.debtToEquityRatio} • الفائدة القادمة: ${formatPct(interestInfo.nextRoundProjectedAnnualRatePct)}`}
        />
      </section>

      {/* Customer Credit Policy & Hedging */}
      <section className="iradi-surface space-y-4 rounded-2xl p-4">
        <SegmentedControl
          label="سياسة الائتمان للعملاء (تحفيز الطلب مقابل تأجيل التحصيل)"
          value={draft.customerCreditPolicy}
          onChange={(val) => onPatch({ customerCreditPolicy: val })}
          onTick={onTick}
          options={[
            { value: 'cash', label: 'نقدي فوري', sublabel: 'تحصيل 100%' },
            { value: 'net30', label: 'آجل 30 يوم', sublabel: 'طلب +6%' },
            { value: 'net60', label: 'آجل 60 يوم', sublabel: 'طلب +15%' },
          ]}
        />

        <div className="flex items-start gap-2.5 pt-1">
          <Shield size={16} strokeWidth={1.6} className="mt-3 shrink-0 text-[#E2B75B]" />
          <div className="flex-1">
            <ToggleSwitch
              label={`تفعيل التحوط المالي والشحن (${formatSar(HEDGING_COST_PER_ROUND)})`}
              description="يمتص 65% من صدمات أسعار الشحن وأسعار الفائدة في الجولة القادمة."
              checked={draft.hedgingEnabled}
              onChange={(v) => onPatch({ hedgingEnabled: v })}
              onTick={onTick}
              accent="gold"
            />
          </div>
        </div>
      </section>
    </div>
  );
}
