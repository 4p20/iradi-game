import {
  OWNED_WAREHOUSE_CAPACITY,
  type DraftPreviewResult,
  type ProcurementDraft,
  type SupplyChainDraft,
  type TeamState,
} from '@iradi/shared';
import { Ship, Truck, Warehouse } from 'lucide-react';
import { DEPT_META, formatNumeric, formatPct, formatSar, formatUnits } from '../../lib/format';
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
      <div className={`paper-card rounded-2xl p-4 ${pulseClass}`}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className="h-3 w-3 shrink-0 rounded-full border-2 border-[#1C1917]"
              style={{ backgroundColor: DEPT_META.supplyChain.accentHex }}
            />
            <div>
              <h2 className="font-display text-sm font-bold tracking-normal text-[#1C1917]">
                سلاسل الإمداد والعمليات اللوجستية
              </h2>
              <p className="font-sans text-[11px] font-medium tracking-normal text-[#57534E]">
                توزيع الشحن الدولي، سياسة التخزين والتدوير، والتخليص الجمركي
              </p>
            </div>
          </div>
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#1C1917] bg-[#E8F0FE] text-[#1D4ED8]">
            <Truck size={18} strokeWidth={2.2} />
          </div>
        </div>

        <div className="mt-3.5 grid grid-cols-3 gap-2 border-t-2 border-dashed border-[#1C1917]/20 pt-3">
          <div className="rounded-lg bg-[#FAF5E8] p-2">
            <div className="font-sans text-[10px] font-bold tracking-normal text-[#57534E]">
              تكلفة القسم
            </div>
            <div className="mt-0.5 text-xs font-bold text-[#1C1917]">
              <RollingNumber value={scCost} formatter={formatSar} />
            </div>
          </div>
          <div className="rounded-lg bg-[#FAF5E8] p-2">
            <div className="font-sans text-[10px] font-bold tracking-normal text-[#57534E]">
              نسبة التلف
            </div>
            <div
              className={`mt-0.5 text-xs font-bold ${
                spoilagePct > 4 ? 'text-[#B91C1C]' : 'text-[#15803D]'
              }`}
            >
              <RollingNumber value={spoilagePct} formatter={(v) => formatPct(v)} />
            </div>
          </div>
          <div className="rounded-lg bg-[#FAF5E8] p-2">
            <div className="font-sans text-[10px] font-bold tracking-normal text-[#57534E]">
              شحنات بالطريق
            </div>
            <div className="mt-0.5 text-xs font-bold text-[#1D4ED8]">
              <RollingNumber
                value={team.inTransitQueue.reduce((s, q) => s + q.units, 0)}
                formatter={formatUnits}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Inventory Rotation & Storage Tier */}
      <section className="paper-card space-y-4 rounded-2xl p-4">
        <SegmentedControl
          label="سياسة تدوير المخزون"
          value={draft.rotationPolicy}
          onChange={(val) => onPatch({ rotationPolicy: val })}
          onTick={onTick}
          options={[
            { value: 'fefo', label: 'تدوير FEFO صارم', sublabel: 'يخفض التلف ويرفع التدوير' },
            { value: 'standard', label: 'تدوير قياسي', sublabel: 'تكلفة تشغيل أقل' },
          ]}
        />

        <SegmentedControl
          label="فئة المستودع والتبريد"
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
      <section className="paper-card space-y-4 rounded-2xl p-4">
        <div className="flex items-center justify-between border-b-2 border-[#1C1917]/15 pb-2.5">
          <div className="flex items-center gap-2">
            <Ship size={16} strokeWidth={2.2} className="text-[#1D4ED8]" />
            <h3 className="font-display text-xs font-bold tracking-normal text-[#1C1917]">
              توزيع وسائط الشحن الخارجي
            </h3>
          </div>
          <span className="rounded-md border border-[#1C1917] bg-[#E8F0FE] px-2 py-0.5 font-sans text-[11px] font-bold tracking-normal text-[#1E3A8A]">
            الطلبات:{' '}
            <span dir="ltr" className="font-mono tabular-nums">
              {formatNumeric(overseasUnits)}
            </span>{' '}
            وحدة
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

        <div className="flex items-center justify-between rounded-xl border-2 border-[#1C1917]/25 bg-[#FAF5E8] px-3.5 py-2.5">
          <span className="font-sans text-xs font-bold tracking-normal text-[#57534E]">
            المتبقي شحن بحري اقتصادي (14 ر.س/وحدة)
          </span>
          <span className="inline-flex items-baseline gap-1 font-bold text-[#1C1917]">
            <span dir="ltr" className="font-mono text-xs tabular-nums">
              {formatNumeric(economyOceanUnits)}
            </span>
            <span className="font-sans text-[11px] font-bold tracking-normal">وحدة</span>
          </span>
        </div>
      </section>

      {/* Customs, 3PL Overflow & Packaging QC */}
      <section className="paper-card space-y-3.5 rounded-2xl p-4">
        <SegmentedControl
          label="فئة التخليص الجمركي"
          value={draft.customsTier}
          onChange={(val) => onPatch({ customsTier: val })}
          onTick={onTick}
          options={[
            { value: 'standard', label: 'مخلص قياسي', sublabel: 'مخاطر غرامة أرضيات' },
            { value: 'vip', label: 'تخليص سريع مميز', sublabel: 'أرضيات شبه معدومة' },
          ]}
        />

        <div className="rounded-xl border-2 border-[#1C1917]/25 bg-[#FAF5E8] p-3">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-sans font-bold tracking-normal text-[#1C1917]">
              <Warehouse size={15} strokeWidth={2.2} className="text-[#1D4ED8]" />
              <span>إشغال المستودع المملوك (8,000 وحدة)</span>
            </span>
            <span
              className={`inline-flex items-baseline gap-1 font-bold ${
                overflowUnits > 0 ? 'text-[#B91C1C]' : 'text-[#15803D]'
              }`}
            >
              <span dir="ltr" className="font-mono tabular-nums">
                {formatNumeric(availableBeforeSale)}
              </span>
              <span className="font-sans text-[11px] font-bold tracking-normal">وحدة</span>
            </span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full border-2 border-[#1C1917] bg-[#E8D7B4]">
            <div
              className={`h-full transition-all ${
                overflowUnits > 0 ? 'bg-[#B9382C]' : 'bg-[#1D4ED8]'
              }`}
              style={{
                width: `${Math.min(100, (availableBeforeSale / OWNED_WAREHOUSE_CAPACITY) * 100)}%`,
              }}
            />
          </div>
        </div>

        <ToggleSwitch
          label="تفعيل مستودع خارجي عند الفائض (28 ر.س/وحدة)"
          description="عند الإيقاف، يُصفّى الفائض فوق 8,000 وحدة قسراً بسعر 110 ر.س/وحدة وتُسجّل الخسارة كهدر."
          checked={draft.enable3plOverflow}
          onChange={(v) => onPatch({ enable3plOverflow: v })}
          onTick={onTick}
          accent="gold"
        />

        <ToggleSwitch
          label="فحص جودة التغليف والمنصات قبل النقل"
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
