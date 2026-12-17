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
      {/* Printed Memo Header */}
      <div className="paper-card rounded-2xl p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className="h-3 w-3 shrink-0 rounded-full border-2 border-[#1C1917]"
              style={{ backgroundColor: DEPT_META.finance.accentHex }}
            />
            <div>
              <h2 className="font-display text-sm font-bold tracking-normal text-[#1C1917]">
                خزينة المالية وضبط السقوف
              </h2>
              <p className="font-sans text-[11px] font-medium tracking-normal text-[#57534E]">
                تحديد سقوف الميزانية للإدارات وإدارة السيولة والديون والتحوط
              </p>
            </div>
          </div>
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#1C1917] bg-[#E6F2EC] text-[#1B5E3A]">
            <Landmark size={18} strokeWidth={2.2} />
          </div>
        </div>

        <div className="mt-3.5 grid grid-cols-3 gap-2 border-t-2 border-dashed border-[#1C1917]/20 pt-3">
          <div className="rounded-lg bg-[#FAF5E8] p-2">
            <div className="font-sans text-[10px] font-bold tracking-normal text-[#57534E]">
              السيولة المتاحة
            </div>
            <div className="mt-0.5 text-xs font-bold text-[#1C1917]">
              <RollingNumber value={preview.startingLiquiditySar} formatter={formatSar} />
            </div>
          </div>
          <div className="rounded-lg bg-[#FAF5E8] p-2">
            <div className="font-sans text-[10px] font-bold tracking-normal text-[#57534E]">
              الالتزامات الفورية
            </div>
            <div className="mt-0.5 text-xs font-bold text-[#B45309]">
              <RollingNumber value={preview.upfrontDraftCommitmentsSar} formatter={formatSar} />
            </div>
          </div>
          <div className="rounded-lg bg-[#FAF5E8] p-2">
            <div className="font-sans text-[10px] font-bold tracking-normal text-[#57534E]">
              الرصيد الديني
            </div>
            <div className="mt-0.5 text-xs font-bold text-[#1C1917]">
              <RollingNumber
                value={preview.projectedReport.financials.endingDebtBalanceSar}
                formatter={formatSar}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Department Budget Caps Form */}
      <section className="paper-card space-y-4 rounded-2xl p-4">
        <div className="flex items-center justify-between border-b-2 border-[#1C1917]/15 pb-2.5">
          <h3 className="font-display text-xs font-bold tracking-normal text-[#1C1917]">
            سقوف ميزانيات الإدارات
          </h3>
          <span className="rounded-md border border-[#1C1917] bg-[#FEF08A] px-2 py-0.5 font-sans text-[10px] font-bold tracking-normal text-[#1C1917]">
            التزام صارم
          </span>
        </div>

        <ToggleSwitch
          label="تفعيل القفل الصارم لسقوف الميزانيات"
          description="يمنع اعتماد خطة الفريق إذا تجاوز أي قسم السقف المالي المخصص له."
          checked={draft.enforceStrictCaps}
          onChange={(v) => onPatch({ enforceStrictCaps: v })}
          onTick={onTick}
          accent="gold"
        />

        <div className={`rounded-xl border-2 border-[#1C1917]/20 bg-[#FAF5E8] p-3 ${capPulse('procurement')}`}>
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

        <div className={`rounded-xl border-2 border-[#1C1917]/20 bg-[#FAF5E8] p-3 ${capPulse('supplyChain')}`}>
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

        <div className={`rounded-xl border-2 border-[#1C1917]/20 bg-[#FAF5E8] p-3 ${capPulse('salesMarketing')}`}>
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

      {/* Financing Mix Form */}
      <section className="paper-card space-y-4 rounded-2xl p-4">
        <div className="flex items-center justify-between border-b-2 border-[#1C1917]/15 pb-2.5">
          <div className="flex items-center gap-2">
            <Percent size={16} strokeWidth={2.2} className="text-[#1B5E3A]" />
            <h3 className="font-display text-xs font-bold tracking-normal text-[#1C1917]">
              هيكل التمويل والسيولة
            </h3>
          </div>
          <span className="rounded-md border border-[#1C1917] bg-[#E6F2EC] px-2 py-0.5 font-sans text-[11px] font-bold tracking-normal text-[#1B5E3A]">
            الفائدة:{' '}
            <span dir="ltr" className="font-mono tabular-nums">
              {formatPct(interestInfo.annualRatePct)}
            </span>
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

        {(() => {
          const carriedLoanPrincipal = team.shortTermLoans.reduce((sum, loan) => {
            const dueInstallment = Math.min(loan.remainingPrincipalSar, loan.installmentPrincipalSar);
            return sum + Math.max(0, loan.remainingPrincipalSar - dueInstallment);
          }, 0);
          const maxNewShortTermLoan = Math.max(0, MAX_SHORT_TERM_LOAN - carriedLoanPrincipal);
          const effectiveValue = Math.min(draft.shortTermLoanDrawdownSar, maxNewShortTermLoan);

          return (
            <TactileSlider
              label="قرض تشغيلي قصير الأجل (يسدد على جولتين)"
              value={effectiveValue}
              min={0}
              max={maxNewShortTermLoan}
              step={50_000}
              formatValue={formatSar}
              onChange={(v) => onPatch({ shortTermLoanDrawdownSar: v })}
              onStepTick={onTick}
              accent="gold"
              hint={
                maxNewShortTermLoan === 0
                  ? `تم بلوغ سقف القروض القصيرة (${formatSar(MAX_SHORT_TERM_LOAN)}) بسبب قرض قائم حالياً.`
                  : `المتاح للاقتراض الآن: ${formatSar(maxNewShortTermLoan)} • نسبة الدين المتوقعة: ${interestInfo.debtToEquityRatio} • الفائدة القادمة: ${formatPct(interestInfo.nextRoundProjectedAnnualRatePct)}`
              }
            />
          );
        })()}
      </section>

      {/* Customer Credit Policy & Hedging */}
      <section className="paper-card space-y-4 rounded-2xl p-4">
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
          <Shield size={18} strokeWidth={2.2} className="mt-3 shrink-0 text-[#B8860B]" />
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
