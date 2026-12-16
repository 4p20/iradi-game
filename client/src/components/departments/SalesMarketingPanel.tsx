import {
  B2B_SLA_PENALTY_PER_UNIT,
  MARKETING_BRAND_MAX,
  MARKETING_PERF_ADS_MAX,
  PRICE_MAX,
  PRICE_MIN,
  type DraftPreviewResult,
  type SalesMarketingDraft,
  type TeamState,
} from '@iradi/shared';
import { Megaphone, TrendingUp } from 'lucide-react';
import { DEPT_META, formatPct, formatSar, formatUnits } from '../../lib/format';
import { RollingNumber } from '../ui/RollingNumber';
import { TactileSlider } from '../ui/TactileSlider';
import { ToggleSwitch } from '../ui/ToggleSwitch';

interface SalesMarketingPanelProps {
  team: TeamState;
  draft: SalesMarketingDraft;
  preview: DraftPreviewResult;
  pulsingMetrics: Set<string>;
  onPatch: (patch: Partial<SalesMarketingDraft>) => void;
  onTick: () => void;
}

export function SalesMarketingPanel({
  team,
  draft,
  preview,
  pulsingMetrics,
  onPatch,
  onTick,
}: SalesMarketingPanelProps) {
  const rep = preview.projectedReport;
  const availableUnits = rep.financials.unitsAvailableForSale;
  const actualDemand = rep.metrics.actualDemand;
  const b2bShortfall = rep.financials.b2bShortfallUnits;
  const smCost = preview.projectedDepartmentCosts.salesMarketing;
  const pulseClass = pulsingMetrics.has('dept:salesMarketing') ? 'ripple-pulse-gold' : '';

  return (
    <div className="space-y-4">
      <div className={`iradi-surface rounded-2xl p-4 ${pulseClass}`}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className={`h-2.5 w-2.5 rounded-full ${DEPT_META.salesMarketing.dotClass}`} />
            <div>
              <h2 className="text-sm font-bold text-zinc-100">المبيعات والتسويق والتسعير</h2>
              <p className="text-[11px] text-zinc-400">
                تحديد التوقع الاسمي، مرونة السعر، حصص B2B/B2C، والحملات الإعلانية
              </p>
            </div>
          </div>
          <TrendingUp size={18} strokeWidth={1.6} className="text-amber-400" />
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/[0.07] pt-3">
          <div>
            <div className="text-[10px] text-zinc-400">المخزون المتاح للبيع</div>
            <div className="mt-0.5 text-xs font-semibold text-zinc-100">
              <RollingNumber value={availableUnits} formatter={formatUnits} />
            </div>
          </div>
          <div>
            <div className="text-[10px] text-zinc-400">الطلب الفعلي المتوقع</div>
            <div className="mt-0.5 text-xs font-semibold text-amber-300">
              <RollingNumber value={actualDemand} formatter={formatUnits} />
            </div>
          </div>
          <div>
            <div className="text-[10px] text-zinc-400">السمعة التجارية</div>
            <div className="mt-0.5 text-xs font-semibold text-emerald-400">
              <RollingNumber value={team.reputation} formatter={(v) => `${Math.round(v)}/100`} />
            </div>
          </div>
        </div>
      </div>

      {/* Forecast & Pricing */}
      <section className="iradi-surface space-y-4 rounded-2xl p-4">
        <TactileSlider
          label="التوقع الاسمي للمبيعات (الطلب الاسمي بميزانية الشركة)"
          value={draft.nominalForecastUnits}
          min={1_000}
          max={12_000}
          step={100}
          formatValue={formatUnits}
          onChange={(v) => onPatch({ nominalForecastUnits: v })}
          onStepTick={onTick}
          accent="gold"
          hint="المبالغة في التوقع قد تضلل المشتريات لطلب كميات زائدة وتؤدي للهدر أو التلف."
        />

        <TactileSlider
          label="سعر البيع الأساسي للوحدة"
          value={draft.sellingPriceSar}
          min={PRICE_MIN}
          max={PRICE_MAX}
          step={5}
          formatValue={formatSar}
          onChange={(v) => onPatch({ sellingPriceSar: v })}
          onStepTick={onTick}
          accent="amber"
          hint="السعر المرجعي للسوق 390 ر.س — السعر الأعلى يرفع الهامش لكنه يقلص حجم الطلب."
        />

        <TactileSlider
          label="الخصم الترويجي (Promotional Discount)"
          value={draft.promoDiscountPct}
          min={0}
          max={0.2}
          step={0.01}
          formatValue={(v) => formatPct(v * 100, 0)}
          onChange={(v) => onPatch({ promoDiscountPct: v })}
          onStepTick={onTick}
          accent="amber"
          hint="يسرّع تصريف المخزون لكنه يقلّص هامش الربح الفعلي مقارنة بالهامش الاسمي."
        />
      </section>

      {/* Channels & Marketing Spend */}
      <section className="iradi-surface space-y-4 rounded-2xl p-4">
        <div className="flex items-center justify-between border-b border-white/[0.07] pb-2.5">
          <div className="flex items-center gap-2">
            <Megaphone size={15} strokeWidth={1.6} className="text-amber-400" />
            <h3 className="text-xs font-bold text-zinc-200">القنوات والميزانية الإعلانية</h3>
          </div>
          <span className="font-mono text-[11px] text-zinc-400">
            التكلفة: {formatSar(smCost)}
          </span>
        </div>

        <TactileSlider
          label="حصة عقود الشركات (B2B) مقابل التجزئة (B2C)"
          value={draft.b2bSharePct}
          min={0}
          max={1}
          step={0.05}
          formatValue={(v) => `B2B ${Math.round(v * 100)}% / B2C ${Math.round((1 - v) * 100)}%`}
          onChange={(v) => onPatch({ b2bSharePct: v })}
          onStepTick={onTick}
          accent="gold"
          hint={
            b2bShortfall > 0
              ? `تحذير: عجز B2B متوقع (${formatUnits(b2bShortfall)}) يفرض غرامة ${B2B_SLA_PENALTY_PER_UNIT} ر.س/وحدة.`
              : 'عقود B2B لها أولوية التخصيص، والعجز عنها يفرض غرامة SLA.'
          }
        />

        <TactileSlider
          label="إعلانات الأداء الفورية (Performance Ads)"
          value={draft.performanceAdsSar}
          min={0}
          max={MARKETING_PERF_ADS_MAX}
          step={5_000}
          formatValue={formatSar}
          onChange={(v) => onPatch({ performanceAdsSar: v })}
          onStepTick={onTick}
          accent="amber"
          hint="أي إنفاق إعلاني يقابله نفاد مخزون يُحتسب مباشرة ضمن نسبة الهدر."
        />

        <TactileSlider
          label="بناء العلامة التجارية (Brand Building)"
          value={draft.brandBuildingSar}
          min={0}
          max={MARKETING_BRAND_MAX}
          step={5_000}
          formatValue={formatSar}
          onChange={(v) => onPatch({ brandBuildingSar: v })}
          onStepTick={onTick}
          accent="emerald"
          hint="يرفع السمعة التجارية عبر الجولات القادمة."
        />

        <ToggleSwitch
          label="تصفية طارئة للمخزون الراكد (10,000 ر.س)"
          description="تصرف 45% من المخزون الفائض بعد تلبية الطلب بخصم إضافي 22% لتفادي التلف المستقبلي."
          checked={draft.emergencyClearance}
          onChange={(v) => onPatch({ emergencyClearance: v })}
          onTick={onTick}
          accent="gold"
        />
      </section>
    </div>
  );
}
