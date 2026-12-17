import { motion } from 'framer-motion';
import { formatSignedPct } from '../../lib/format';

interface DualComparisonItem {
  id: string;
  titleAr: string;
  nominalLabelAr: string;
  actualLabelAr: string;
  nominalValue: number;
  actualValue: number;
  formatValue: (v: number) => string;
  variancePct: number;
}

interface DualComparisonStripProps {
  items: DualComparisonItem[];
}

function SplitPrintedValue({ formatted }: { formatted: string }) {
  if (formatted.endsWith(' ر.س')) {
    return (
      <span className="inline-flex items-baseline gap-1">
        <span dir="ltr" className="font-mono tabular-nums">
          {formatted.slice(0, -4)}
        </span>
        <span className="font-sans text-[10px] font-bold tracking-normal">ر.س</span>
      </span>
    );
  }
  if (formatted.endsWith(' وحدة')) {
    return (
      <span className="inline-flex items-baseline gap-1">
        <span dir="ltr" className="font-mono tabular-nums">
          {formatted.slice(0, -5)}
        </span>
        <span className="font-sans text-[10px] font-bold tracking-normal">وحدة</span>
      </span>
    );
  }
  return (
    <span dir="ltr" className="font-mono tabular-nums">
      {formatted}
    </span>
  );
}

export function DualComparisonStrip({ items }: DualComparisonStripProps) {
  return (
    <section className="paper-card rounded-2xl p-4">
      <div className="mb-3 flex items-center justify-between border-b-2 border-[#1C1917]/15 pb-2.5">
        <h3 className="font-display text-xs font-bold tracking-normal text-[#1C1917]">
          مقارنة المخطط الاسمي مقابل الأداء الفعلي
        </h3>
        <div className="flex items-center gap-3 font-sans text-[10px] font-bold tracking-normal text-[#57534E]">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm border border-[#1C1917] bg-[#A8A29E]" />
            <span>الاسمي</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm border border-[#1C1917] bg-[#1B5E3A]" />
            <span>الفعلي</span>
          </span>
        </div>
      </div>

      <div className="divide-y-2 divide-dashed divide-[#1C1917]/15">
        {items.map((item) => {
          const maxScale = Math.max(Math.abs(item.nominalValue), Math.abs(item.actualValue), 1);
          const nomWidth = Math.max(5, Math.min(100, (Math.max(0, item.nominalValue) / maxScale) * 100));
          const actWidth = Math.max(5, Math.min(100, (Math.max(0, item.actualValue) / maxScale) * 100));
          const isPositive = item.variancePct >= 0;

          return (
            <div key={item.id} className="py-3 first:pt-0 last:pb-0">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="font-sans text-xs font-bold tracking-normal text-[#1C1917]">
                  {item.titleAr}
                </span>
                <span
                  dir="ltr"
                  className={`rounded-md border-2 border-[#1C1917] px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                    isPositive ? 'bg-[#BBF7D0] text-[#14532D]' : 'bg-[#FEE2E2] text-[#7F1D1D]'
                  }`}
                >
                  {formatSignedPct(item.variancePct)}
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="w-20 shrink-0 font-sans text-[10px] font-bold tracking-normal text-[#57534E]">
                    {item.nominalLabelAr}
                  </span>
                  <div className="h-3 flex-1 overflow-hidden rounded-full border-2 border-[#1C1917] bg-[#FAF5E8]">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${nomWidth}%` }}
                      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                      className="h-full bg-[#A8A29E]"
                    />
                  </div>
                  <span className="w-24 shrink-0 text-end text-[11px] font-bold text-[#57534E]">
                    <SplitPrintedValue formatted={item.formatValue(item.nominalValue)} />
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="w-20 shrink-0 font-sans text-[10px] font-bold tracking-normal text-[#1C1917]">
                    {item.actualLabelAr}
                  </span>
                  <div className="h-3 flex-1 overflow-hidden rounded-full border-2 border-[#1C1917] bg-[#FAF5E8]">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${actWidth}%` }}
                      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                      className={`h-full ${
                        item.actualValue < 0
                          ? 'bg-[#B91C1C]'
                          : isPositive
                            ? 'bg-[#15803D]'
                            : 'bg-[#B8860B]'
                      }`}
                    />
                  </div>
                  <span className="w-24 shrink-0 text-end text-[11px] font-bold text-[#1C1917]">
                    <SplitPrintedValue formatted={item.formatValue(item.actualValue)} />
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
