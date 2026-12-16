import {
  OWNED_WAREHOUSE_CAPACITY,
  type DraftPreviewResult,
  type ProcurementDraft,
  type SupplyChainDraft,
  type TeamState,
} from '@iradi/shared';
import { Ship, Truck, Warehouse } from 'lucide-react';
import { DEPT_META, formatPct, formatSar, formatUnits } from '../../lib/format';
import { RollingNumber } from '../ui/RollingNumber';
import { SegmentedControl } from '../ui/SegmentedControl';
import { TactileSlider } from '../ui/TactileSlider';
import { ToggleSwitch } from '../ui/ToggleSwitch';

interface SupplyChainPanelProps {
  team: TeamState;
  draft: SupplyChainDraft;
  procurementDraft: ProcurementDraft;
  preview: DraftPreviewResult;
  pulsingMetrics: Set<string>;
  onPatch: (patch: Partial<SupplyChainDraft>) => void;
  onTick: () => void;
}

export function SupplyChainPanel({
  team,
  draft,
  procurementDraft,
  preview,
  pulsingMetrics,
  onPatch,
  onTick,
}: SupplyChainPanelProps) {
  const overseasUnits = procurementDraft.economyUnits + procurementDraft.standardUnits;
  const clampedAir = Math.min(draft.emergencyAirUnits, overseasUnits);
  const clampedExpress = Math.min(draft.expressOceanUnits, Math.max(0, overseasUnits - clampedAir));
  const economyOceanUnits = Math.max(0, overseasUnits - clampedAir - clampedExpress);

  const availableBeforeSale = preview.projectedReport.financials.unitsAvailableForSale;
  const overflowUnits = Math.max(0, availableBeforeSale - OWNED_WAREHOUSE_CAPACITY);
  const spoilagePct = preview.projectedReport.metrics.spoilagePct;
  const scCost = preview.projectedDepartmentCosts.supplyChain;

  const pulseClass = pulsingMetrics.has('dept:supplyChain') ? 'ripple-pulse-gold' : '';

  return (
    <div className="space-y-4">
      <div className={`iradi-surface rounded-2xl p-4 ${pulseClass}`}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className={`h-2.5 w-2.5 rounded-full ${DEPT_META.supplyChain.dotClass}`} />
            <div>
              <h2 className="text-sm font-bold text-zinc-100">سلاسل الإمداد والعمليات اللوجستية</h2>
              <p className="text-[11px] text-zinc-400">
                توزيع الشحن الدولي، سياسة التخزين والتدوير، والتخليص الجمركي
              </p>
            </div>
          </div>
          <Truck size={18} strokeWidth={1.6} className="text-sky-400" />
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/[0.07] pt-3">
          <div>
            <div className="text-[10px] text-zinc-400">تكلفة القسم المتوقعة</div>
            <div className="mt-0.5 text-xs font-semibold text-zinc-100">
              <RollingNumber value={scCost} formatter={formatSar} />
            </div>
          </div>
          <div>
            <div className="text-[10px] text-zinc-400">نسبة التلف المتوقعة</div>
            <div
              className={`mt-0.5 text-xs font-semibold ${
                spoilagePct > 4 ? 'text-red-400' : 'text-emerald-400'
              }`}
            >
              <RollingNumber value={spoilagePct} formatter={(v) => formatPct(v)} />
            </div>
          </div>
          <div>
            <div className="text-[10px] text-zinc-400">شحنات بالطريق</div>
            <div className="mt-0.5 text-xs font-semibold text-sky-300">
              <RollingNumber
                value={team.inTransitQueue.reduce((s, q) => s + q.units, 0)}
                formatter={formatUnits}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Inventory Rotation & Storage Tier */}
      <section className="iradi-surface space-y-4 rounded-2xl p-4">
        <SegmentedControl
          label="سياسة تدوير المخزون (Inventory Rotation)"
          value={draft.rotationPolicy}
          onChange={(val) => onPatch({ rotationPolicy: val })}
          onTick={onTick}
          options={[
            { value: 'fefo', label: 'FEFO صارم', sublabel: 'يخفض التلف ويرفع التدوير' },
            { value: 'standard', label: 'تدوير قياسي', sublabel: 'تكلفة تشغيل أقل' },
          ]}
        />

        <SegmentedControl
          label="فئة المستودع والتبريد (Storage Tier)"
          value={draft.storageTier}
          onChange={(val) => onPatch({ storageTier: val })}
          onTick={onTick}
          options={[
            { value: 'climate', label: 'مبرد ومراقب', sublabel: 'حماية عالية للمخزون' },
            { value: 'economy', label: 'تخزين اقتصادي', sublabel: 'تلف أعلى للدفعات القديمة' },
          ]}
        />
      </section>

      {/* Freight Mode Split */}
      <section className="iradi-surface space-y-4 rounded-2xl p-4">
        <div className="flex items-center justify-between border-b border-white/[0.07] pb-2.5">
          <div className="flex items-center gap-2">
            <Ship size={15} strokeWidth={1.6} className="text-sky-400" />
            <h3 className="text-xs font-bold text-zinc-200">توزيع وسائط الشحن الخارجي</h3>
          </div>
          <span className="font-mono text-[11px] tabular-nums text-zinc-400">
            الطلبات الخارجية: {formatUnits(overseasUnits)}
          </span>
        </div>

        <TactileSlider
          label="شحن جوي طارئ (يصل فوراً في نفس الجولة — 68 ر.س/وحدة)"
          value={clampedAir}
          min={0}
          max={overseasUnits}
          step={100}
          formatValue={formatUnits}
          onChange={(v) =>
            onPatch({
              emergencyAirUnits: v,
              expressOceanUnits: Math.min(clampedExpress, Math.max(0, overseasUnits - v)),
            })
          }
          onStepTick={onTick}
          accent="amber"
          disabled={overseasUnits === 0}
        />

        <TactileSlider
          label="شحن بحري سريع (الجولة القادمة، تلف أقل — 26 ر.س/وحدة)"
          value={clampedExpress}
          min={0}
          max={Math.max(0, overseasUnits - clampedAir)}
          step={100}
          formatValue={formatUnits}
          onChange={(v) => onPatch({ expressOceanUnits: v })}
          onStepTick={onTick}
          accent="sky"
          disabled={overseasUnits - clampedAir <= 0}
        />

        <div className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-[#09090B]/70 px-3.5 py-2.5 text-xs">
          <span className="text-zinc-400">المتبقي شحن بحري اقتصادي (14 ر.س/وحدة)</span>
          <span className="font-mono font-semibold tabular-nums text-zinc-100">
            {formatUnits(economyOceanUnits)}
          </span>
        </div>
      </section>

      {/* Customs, 3PL Overflow & Packaging QC */}
      <section className="iradi-surface space-y-3.5 rounded-2xl p-4">
        <SegmentedControl
          label="فئة التخليص الجمركي"
          value={draft.customsTier}
          onChange={(val) => onPatch({ customsTier: val })}
          onTick={onTick}
          options={[
            { value: 'standard', label: 'مخلص قياسي', sublabel: 'مخاطر غرامة أرضيات' },
            { value: 'vip', label: 'تخليص VIP سريع', sublabel: 'أرضيات شبه معدومة' },
          ]}
        />

        <div className="rounded-xl border border-white/[0.07] bg-[#09090B]/60 p-3">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 text-zinc-300">
              <Warehouse size={14} strokeWidth={1.6} className="text-sky-400" />
              <span>إشغال المستودع المملوك (8,000 وحدة)</span>
            </span>
            <span
              className={`font-mono font-semibold tabular-nums ${
                overflowUnits > 0 ? 'text-amber-300' : 'text-emerald-400'
              }`}
            >
              {formatUnits(availableBeforeSale)}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
            <div
              className={`h-full rounded-full transition-all ${
                overflowUnits > 0 ? 'bg-amber-400' : 'bg-sky-400'
              }`}
              style={{
                width: `${Math.min(100, (availableBeforeSale / OWNED_WAREHOUSE_CAPACITY) * 100)}%`,
              }}
            />
          </div>
        </div>

        <ToggleSwitch
          label="تفعيل مستودع خارجي 3PL عند الفائض (28 ر.س/وحدة)"
          description="عند الإيقاف، يُصفّى الفائض فوق 8,000 وحدة قسراً بسعر 110 ر.س/وحدة وتُسجّل الخسارة كهدر."
          checked={draft.enable3plOverflow}
          onChange={(v) => onPatch({ enable3plOverflow: v })}
          onTick={onTick}
          accent="gold"
        />

        <ToggleSwitch
          label="فحص جودة التغليف والمنصات (Packaging QC)"
          description="يخفض أضرار النقل والتفريغ أثناء الشحن بنسبة 65%."
          checked={draft.packagingQcEnabled}
          onChange={(v) => onPatch({ packagingQcEnabled: v })}
          onTick={onTick}
          accent="emerald"
        />
      </section>
    </div>
  );
}
