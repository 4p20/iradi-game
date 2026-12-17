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
import { DEPT_META, formatNumeric, formatPct, formatSar, formatUnits } from '../../lib/format';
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
      <div className={`paper-card rounded-2xl p-4 ${pulseClass}`}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className="h-3 w-3 shrink-0 rounded-full border-2 border-[#1C1917]"
              style={{ backgroundColor: DEPT_META.salesMarketing.accentHex }}
            />
            <div>
              <h2 className="font-display text-sm font-bold tracking-normal text-[#1C1917]">
                المبيعات والتسويق والتسعير
              </h2>
              <p className="font-sans text-[11px] font-medium tracking-normal text-[#57534E]">
                تحديد التوقع الاسمي، مرونة السعر، حصص العقود والأفراد، والإعلانات
              </p>
            </div>
          </div>
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#1C1917] bg-[#FCECE9] text-[#B9382C]">
            <TrendingUp size={18} strokeWidth={2.2} />
          </div>
        </div>

        <div className="mt-3.5 grid grid-cols-3 gap-2 border-t-2 border-dashed border-[#1C1917]/20 pt-3">
          <div className="rounded-lg bg-[#FAF5E8] p-2">
            <div className="font-sans text-[10px] font-bold tracking-normal text-[#57534E]">
              المتاح للبيع
            </div>
            <div className="mt-0.5 text-xs font-bold text-[#1C1917]">
              <RollingNumber value={availableUnits} formatter={formatUnits} />
            </div>
          </div>
          <div className="rounded-lg bg-[#FAF5E8] p-2">
            <div className="font-sans text-[10px] font-bold tracking-normal text-[#57534E]">
              الطلب الفعلي
            </div>
            <div className="mt-0.5 text-xs font-bold text-[#B9382C]">
              <RollingNumber value={actualDemand} formatter={formatUnits} />
            </div>
          </div>
          <div className="rounded-lg bg-[#FAF5E8] p-2">
            <div className="font-sans text-[10px] font-bold tracking-normal text-[#57534E]">
              السمعة
            </div>
            <div className="mt-0.5 text-xs font-bold text-[#15803D]">
              <RollingNumber value={team.reputation} formatter={(v) => `${Math.round(v)}/100`} />
            </div>
          </div>
        </div>
      </div>

      {/* Forecast & Pricing */}
      <section className="paper-card space-y-4 rounded-2xl p-4">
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
          label="الخصم الترويجي الموسمي"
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
      <section className="paper-card space-y-4 rounded-2xl p-4">
        <div className="flex items-center justify-between border-b-2 border-[#1C1917]/15 pb-2.5">
          <div className="flex items-center gap-2">
            <Megaphone size={16} strokeWidth={2.2} className="text-[#B9382C]" />
            <h3 className="font-display text-xs font-bold tracking-normal text-[#1C1917]">
              القنوات والميزانية الإعلانية
            </h3>
          </div>
          <span className="rounded-md border border-[#1C1917] bg-[#FCECE9] px-2 py-0.5 font-sans text-[11px] font-bold tracking-normal text-[#991B1B]">
            التكلفة:{' '}
            <span dir="ltr" className="font-mono tabular-nums">
              {formatNumeric(smCost)}
            </span>{' '}
            ر.س
          </span>
        </div>

        <TactileSlider
          label="حصة عقود الشركات مقابل التجزئة"
          value={draft.b2bSharePct}
          min={0}
          max={1}
          step={0.05}
          formatValue={(v) =>
            `عقود شركات B2B: ${Math.round(v * 100)}% • أفراد تجزئة B2C: ${Math.round((1 - v) * 100)}%`
          }
          onChange={(v) => onPatch({ b2bSharePct: v })}
          onStepTick={onTick}
          accent="gold"
          hint={
            b2bShortfall > 0
              ? `تحذير: عجز عقود الشركات متوقع (${formatUnits(b2bShortfall)}) يفرض غرامة ${B2B_SLA_PENALTY_PER_UNIT} ر.س/وحدة.`
              : 'عقود الشركات لها أولوية التخصيص، والعجز عنها يفرض غرامة تأخير.'
          }
        />

        <TactileSlider
          label="إعلانات الأداء الفورية"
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
          label="بناء العلامة التجارية"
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
