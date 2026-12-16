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
import { DEPT_META, formatPct, formatSar, formatUnits } from '../../lib/format';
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
      <div className={`iradi-surface rounded-2xl p-4 ${pulseClass}`}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className={`h-2.5 w-2.5 rounded-full ${DEPT_META.procurement.dotClass}`} />
            <div>
              <h2 className="text-sm font-bold text-zinc-100">المشتريات والتوريد والتعاقد</h2>
              <p className="text-[11px] text-zinc-400">
                الموازنة بين السعر وزمن الوصول وخصومات الحجم وشروط الدفع والتسليم
              </p>
            </div>
          </div>
          <PackageCheck size={18} strokeWidth={1.6} className="text-violet-400" />
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/[0.07] pt-3">
          <div>
            <div className="text-[10px] text-zinc-400">إجمالي الطلبية</div>
            <div
              className={`mt-0.5 text-xs font-semibold ${
                totalOrdered > MAX_ORDER_UNITS_PER_ROUND ? 'text-red-400' : 'text-zinc-100'
              }`}
            >
              <RollingNumber value={totalOrdered} formatter={formatUnits} />
            </div>
          </div>
          <div>
            <div className="text-[10px] text-zinc-400">تكلفة القسم</div>
            <div className="mt-0.5 text-xs font-semibold text-zinc-100">
              <RollingNumber value={procCost} formatter={formatSar} />
            </div>
          </div>
          <div>
            <div className="text-[10px] text-zinc-400">خصومات الموردين</div>
            <div className="mt-0.5 text-xs font-semibold text-emerald-400">
              <RollingNumber
                value={discounts.totalSar}
                formatter={(v) => `${formatSar(v)} (${formatPct(discounts.effectivePct)})`}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Multi-Sourcing Sliders */}
      <section className="iradi-surface space-y-4 rounded-2xl p-4">
        <div className="flex items-center justify-between border-b border-white/[0.07] pb-2.5">
          <h3 className="text-xs font-bold text-zinc-200">توزيع الموردين (مضاعفات 100 وحدة)</h3>
          <span className="font-mono text-[11px] tabular-nums text-zinc-400">
            الحد: {formatUnits(MAX_ORDER_UNITS_PER_ROUND)}
          </span>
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

        <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#09090B]/70 px-3.5 py-2.5 text-xs">
          <span className="flex items-center gap-1.5 text-zinc-300">
            <Percent size={14} strokeWidth={1.6} className="text-emerald-400" />
            <span>خصم الكمية + الدفع + العقد:</span>
          </span>
          <span className="font-mono font-semibold text-emerald-400">
            {formatSar(discounts.totalSar)}
          </span>
        </div>
      </section>

      {/* Payment Terms, Contract, Incoterms & Inspection */}
      <section className="iradi-surface space-y-4 rounded-2xl p-4">
        <SegmentedControl
          label="شروط الدفع للموردين"
          value={draft.paymentTerms}
          onChange={(val) => onPatch({ paymentTerms: val })}
          onTick={onTick}
          options={[
            { value: 'prepaid', label: 'دفع فوري (Prepaid)', sublabel: 'خصم إضافي 2.5%' },
            { value: 'net60', label: 'آجل Net-60', sublabel: 'يُدفع الجولة القادمة' },
          ]}
        />

        <div className="rounded-xl border border-white/[0.07] bg-[#09090B]/60 p-3">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="text-zinc-400">استهلاك سقف الآجل Net-60 (1,500,000 ر.س)</span>
            <span
              className={`font-mono font-semibold tabular-nums ${
                preview.projectedNet60PayablesSar > MAX_SUPPLIER_NET60_CAP
                  ? 'text-red-400'
                  : 'text-zinc-200'
              }`}
            >
              {formatSar(preview.projectedNet60PayablesSar)}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
            <div
              className={`h-full rounded-full transition-all ${
                preview.projectedNet60PayablesSar > MAX_SUPPLIER_NET60_CAP
                  ? 'bg-red-500'
                  : 'bg-violet-400'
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
            { value: 'spot', label: 'شراء فوري (Spot)', sublabel: 'مرونة كاملة' },
            {
              value: 'framework',
              label: 'عقد إطاري 3 جولات',
              sublabel: `خصم 3.5% (حد أدنى ${FRAMEWORK_CONTRACT_MIN_UNITS})`,
            },
          ]}
        />

        <SegmentedControl
          label="شروط التسليم الدولية (Incoterms)"
          value={draft.incoterms}
          onChange={(val) => onPatch({ incoterms: val })}
          onTick={onTick}
          options={[
            { value: 'FOB', label: 'FOB (ميناء الشحن)', sublabel: 'الشحن على سلاسل الإمداد' },
            { value: 'CIF', label: 'CIF (شامل البحري)', sublabel: 'الشحن البحري على المشتريات' },
          ]}
        />

        <ToggleSwitch
          label="فحص الجودة قبل الشحن (Pre-Shipment Inspection)"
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
