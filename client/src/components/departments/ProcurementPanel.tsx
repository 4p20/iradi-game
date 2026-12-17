import {
  FRAMEWORK_CONTRACT_MIN_UNITS,
  MAX_ORDER_UNITS_PER_ROUND,
  MAX_SUPPLIER_NET60_CAP,
  SUPPLIER_CONFIG,
  type DraftPreviewResult,
  type ProcurementDraft,
  type TeamState,
} from '@iradi/shared';
import { PackageCheck, Percent } from 'lucide-react';
import { DEPT_META, formatNumeric, formatPct, formatSar, formatUnits } from '../../lib/format';
import { RollingNumber } from '../ui/RollingNumber';
import { SegmentedControl } from '../ui/SegmentedControl';
import { TactileSlider } from '../ui/TactileSlider';
import { ToggleSwitch } from '../ui/ToggleSwitch';

interface ProcurementPanelProps {
  team: TeamState;
  draft: ProcurementDraft;
  preview: DraftPreviewResult;
  pulsingMetrics: Set<string>;
  onPatch: (patch: Partial<ProcurementDraft>) => void;
  onTick: () => void;
}

export function ProcurementPanel({
  team,
  draft,
  preview,
  pulsingMetrics,
  onPatch,
  onTick,
}: ProcurementPanelProps) {
  const totalOrdered = draft.economyUnits + draft.standardUnits + draft.nearshoreUnits;
  const discounts = preview.projectedReport.metrics.supplierDiscounts;
  const procCost = preview.projectedDepartmentCosts.procurement;
  const net60Pct = Math.min(100, (preview.projectedNet60PayablesSar / MAX_SUPPLIER_NET60_CAP) * 100);
  const pulseClass = pulsingMetrics.has('dept:procurement') ? 'ripple-pulse-gold' : '';

  return (
    <div className="space-y-4">
      <div className={`paper-card rounded-2xl p-4 ${pulseClass}`}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className="h-3 w-3 shrink-0 rounded-full border-2 border-[#1C1917]"
              style={{ backgroundColor: DEPT_META.procurement.accentHex }}
            />
            <div>
              <h2 className="font-display text-sm font-bold tracking-normal text-[#1C1917]">
                المشتريات والتوريد والتعاقد
              </h2>
              <p className="font-sans text-[11px] font-medium tracking-normal text-[#57534E]">
                الموازنة بين السعر وزمن الوصول وخصومات الحجم وشروط الدفع والتسليم
              </p>
            </div>
          </div>
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#1C1917] bg-[#FDF6E3] text-[#B8860B]">
            <PackageCheck size={18} strokeWidth={2.2} />
          </div>
        </div>

        <div className="mt-3.5 grid grid-cols-3 gap-2 border-t-2 border-dashed border-[#1C1917]/20 pt-3">
          <div className="rounded-lg bg-[#FAF5E8] p-2">
            <div className="font-sans text-[10px] font-bold tracking-normal text-[#57534E]">
              إجمالي الطلبية
            </div>
            <div
              className={`mt-0.5 text-xs font-bold ${
                totalOrdered > MAX_ORDER_UNITS_PER_ROUND ? 'text-[#B91C1C]' : 'text-[#1C1917]'
              }`}
            >
              <RollingNumber value={totalOrdered} formatter={formatUnits} />
            </div>
          </div>
          <div className="rounded-lg bg-[#FAF5E8] p-2">
            <div className="font-sans text-[10px] font-bold tracking-normal text-[#57534E]">
              تكلفة القسم
            </div>
            <div className="mt-0.5 text-xs font-bold text-[#1C1917]">
              <RollingNumber value={procCost} formatter={formatSar} />
            </div>
          </div>
          <div className="rounded-lg bg-[#FAF5E8] p-2">
            <div className="font-sans text-[10px] font-bold tracking-normal text-[#57534E]">
              خصم الموردين
            </div>
            <div className="mt-0.5 text-xs font-bold text-[#15803D]">
              <RollingNumber value={discounts.totalSar} formatter={formatSar} />
            </div>
          </div>
        </div>
      </div>

      {/* Multi-Sourcing Sliders */}
      <section className="paper-card space-y-4 rounded-2xl p-4">
        <div className="flex items-center justify-between border-b-2 border-[#1C1917]/15 pb-2.5">
          <h3 className="font-display text-xs font-bold tracking-normal text-[#1C1917]">
            توزيع الموردين (مضاعفات 100 وحدة)
          </h3>
          <span className="rounded-md border border-[#1C1917] bg-[#FDF6E3] px-2 py-0.5 font-sans text-[11px] font-bold tracking-normal text-[#78350F]">
            الحد:{' '}
            <span dir="ltr" className="font-mono tabular-nums">
              {formatNumeric(MAX_ORDER_UNITS_PER_ROUND)}
            </span>
          </span>
        </div>

        {/* 15,000 unit order progress bar */}
        <div className="rounded-xl border border-[#1C1917]/20 bg-[#FAF5E8] p-2.5">
          <div className="flex items-center justify-between font-sans text-[11px] font-bold tracking-normal">
            <span className="text-[#57534E]">سقف الطلبات في هذه الجولة</span>
            <span
              dir="ltr"
              className={`font-mono tabular-nums ${
                totalOrdered > MAX_ORDER_UNITS_PER_ROUND ? 'text-[#B91C1C]' : 'text-[#1C1917]'
              }`}
            >
              {formatNumeric(totalOrdered)} / {formatNumeric(MAX_ORDER_UNITS_PER_ROUND)}
            </span>
          </div>
          <div className="mt-1.5 h-2.5 overflow-hidden rounded-full border border-[#1C1917] bg-[#E5D7BF]">
            <div
              className={`h-full transition-all duration-150 ${
                totalOrdered > MAX_ORDER_UNITS_PER_ROUND
                  ? 'bg-[#DC2626]'
                  : totalOrdered >= MAX_ORDER_UNITS_PER_ROUND * 0.85
                    ? 'bg-[#D97706]'
                    : 'bg-[#1B5E3A]'
              }`}
              style={{ width: `${Math.min(100, (totalOrdered / MAX_ORDER_UNITS_PER_ROUND) * 100)}%` }}
            />
          </div>
        </div>

        <TactileSlider
          label={`المورد الاقتصادي الخارجي (${SUPPLIER_CONFIG.economy.unitCostSar} ر.س • وصول الجولة القادمة)`}
          value={draft.economyUnits}
          min={0}
          max={12_000}
          step={100}
          formatValue={formatUnits}
          onChange={(v) => onPatch({ economyUnits: v })}
          onStepTick={onTick}
          accent="violet"
          hint="أقل تكلفة لكنه يحمل أعلى نسبة عيوب مبدئية (7.5%) دون فحص مسبق."
        />

        <TactileSlider
          label={`المورد القياسي — الفئة الأولى (${SUPPLIER_CONFIG.standard.unitCostSar} ر.س • وصول الجولة القادمة)`}
          value={draft.standardUnits}
          min={0}
          max={12_000}
          step={100}
          formatValue={formatUnits}
          onChange={(v) => onPatch({ standardUnits: v })}
          onStepTick={onTick}
          accent="sky"
          hint="توازن ممتاز بين الاعتمادية وخصم الكميات (3% من 2,000 حتى 12% من 10,000 وحدة)."
        />

        <TactileSlider
          label={`المورد الإقليمي السريع (${SUPPLIER_CONFIG.nearshore.unitCostSar} ر.س • وصول فوري نفس الجولة)`}
          value={draft.nearshoreUnits}
          min={0}
          max={10_000}
          step={100}
          formatValue={formatUnits}
          onChange={(v) => onPatch({ nearshoreUnits: v })}
          onStepTick={onTick}
          accent="emerald"
          hint="يغطي فجوات المخزون الفورية دون انتظار شحن بحري وبأقل تلف (0.8%)."
        />

        <div className="flex items-center justify-between rounded-xl border-2 border-[#1C1917]/25 bg-[#E6F2EC] px-3.5 py-2.5">
          <span className="flex items-center gap-1.5 font-sans text-xs font-bold tracking-normal text-[#14532D]">
            <Percent size={15} strokeWidth={2.2} />
            <span>خصم الكمية والدفع والعقد</span>
          </span>
          <span className="inline-flex items-baseline gap-1 font-bold text-[#15803D]">
            <span dir="ltr" className="font-mono text-xs tabular-nums">
              {formatNumeric(discounts.totalSar)}
            </span>
            <span className="font-sans text-[11px] font-bold tracking-normal">ر.س</span>
            <span dir="ltr" className="font-mono text-[11px] tabular-nums">
              ({formatPct(discounts.effectivePct)})
            </span>
          </span>
        </div>
      </section>

      {/* Payment Terms, Contract, Incoterms & Inspection */}
      <section className="paper-card space-y-4 rounded-2xl p-4">
        <SegmentedControl
          label="شروط الدفع للموردين"
          value={draft.paymentTerms}
          onChange={(val) => onPatch({ paymentTerms: val })}
          onTick={onTick}
          options={[
            { value: 'prepaid', label: 'دفع فوري', sublabel: 'خصم إضافي 2.5%' },
            { value: 'net60', label: 'دفع آجل 60 يوم', sublabel: 'يُدفع الجولة القادمة' },
          ]}
        />

        <div className="rounded-xl border-2 border-[#1C1917]/25 bg-[#FAF5E8] p-3">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="font-sans font-bold tracking-normal text-[#57534E]">
              استهلاك سقف الآجل (1,500,000 ر.س)
            </span>
            <span
              className={`inline-flex items-baseline gap-1 font-bold ${
                preview.projectedNet60PayablesSar > MAX_SUPPLIER_NET60_CAP
                  ? 'text-[#B91C1C]'
                  : 'text-[#1C1917]'
              }`}
            >
              <span dir="ltr" className="font-mono tabular-nums">
                {formatNumeric(preview.projectedNet60PayablesSar)}
              </span>
              <span className="font-sans text-[11px] font-bold tracking-normal">ر.س</span>
            </span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full border-2 border-[#1C1917] bg-[#E8D7B4]">
            <div
              className={`h-full transition-all ${
                preview.projectedNet60PayablesSar > MAX_SUPPLIER_NET60_CAP
                  ? 'bg-[#B91C1C]'
                  : 'bg-[#B8860B]'
              }`}
              style={{ width: `${net60Pct}%` }}
            />
          </div>
        </div>

        <SegmentedControl
          label={
            team.frameworkContract.active
              ? `نوع التعاقد (عقد إطاري سارٍ: متبقي ${team.frameworkContract.roundsRemaining} جولات)`
              : 'نوع التعاقد'
          }
          value={team.frameworkContract.active ? 'framework' : draft.contractType}
          onChange={(val) => onPatch({ contractType: val })}
          onTick={onTick}
          options={[
            { value: 'spot', label: 'شراء فوري', sublabel: 'مرونة كاملة' },
            {
              value: 'framework',
              label: 'عقد إطاري 3 جولات',
              sublabel: `خصم 3.5% (حد أدنى ${FRAMEWORK_CONTRACT_MIN_UNITS})`,
            },
          ]}
        />

        <SegmentedControl
          label="شروط التسليم الدولية"
          value={draft.incoterms}
          onChange={(val) => onPatch({ incoterms: val })}
          onTick={onTick}
          options={[
            { value: 'FOB', label: 'تسليم ميناء الشحن', sublabel: 'الشحن على سلاسل الإمداد' },
            { value: 'CIF', label: 'شامل الشحن البحري', sublabel: 'الشحن البحري على المشتريات' },
          ]}
        />

        <ToggleSwitch
          label="فحص الجودة قبل الشحن"
          description="يكلف 18,000 ر.س + 3 ر.س/وحدة، ويخفض عيوب التصنيع الواردة بنسبة 65%."
          checked={draft.preShipmentInspection}
          onChange={(v) => onPatch({ preShipmentInspection: v })}
          onTick={onTick}
          accent="emerald"
        />
      </section>
    </div>
  );
}
