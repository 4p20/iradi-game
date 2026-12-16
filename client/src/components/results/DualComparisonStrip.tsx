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

export function DualComparisonStrip({ items }: DualComparisonStripProps) {
  return (
    <section className="iradi-surface rounded-2xl p-4">
      <div className="mb-3 flex items-center justify-between border-b border-white/[0.07] pb-2.5">
        <h3 className="text-xs font-bold text-zinc-100">
          مقارنة المخطط الاسمي مقابل الأداء الفعلي
        </h3>
        <div className="flex items-center gap-3 text-[10px] text-zinc-400">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-zinc-500" />
            الاسمي
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#E2B75B]" />
            الفعلي
          </span>
        </div>
      </div>

      <div className="divide-y divide-white/[0.06]">
        {items.map((item) => {
          const maxScale = Math.max(Math.abs(item.nominalValue), Math.abs(item.actualValue), 1);
          const nomWidth = Math.max(4, Math.min(100, (Math.max(0, item.nominalValue) / maxScale) * 100));
          const actWidth = Math.max(4, Math.min(100, (Math.max(0, item.actualValue) / maxScale) * 100));
          const isPositive = item.variancePct >= 0;

          return (
            <div key={item.id} className="py-3 first:pt-0 last:pb-0">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-200">{item.titleAr}</span>
                <span
                  className={`rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                    isPositive
                      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                      : 'border-red-500/35 bg-red-500/10 text-red-300'
                  }`}
                >
                  {formatSignedPct(item.variancePct)}
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center gap-2.5">
                  <span className="w-24 shrink-0 text-[10px] text-zinc-400">
                    {item.nominalLabelAr}
                  </span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-800/80">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${nomWidth}%` }}
                      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                      className="h-full rounded-full bg-zinc-500"
                    />
                  </div>
                  <span className="w-20 shrink-0 text-end font-mono text-[11px] tabular-nums text-zinc-300">
                    {item.formatValue(item.nominalValue)}
                  </span>
                </div>

                <div className="flex items-center gap-2.5">
                  <span className="w-24 shrink-0 text-[10px] text-zinc-300">
                    {item.actualLabelAr}
                  </span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-800/80">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${actWidth}%` }}
                      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                      className={`h-full rounded-full ${
                        item.actualValue < 0
                          ? 'bg-red-500'
                          : isPositive
                            ? 'bg-emerald-400'
                            : 'bg-[#E2B75B]'
                      }`}
                    />
                  </div>
                  <span className="w-20 shrink-0 text-end font-mono text-[11px] font-semibold tabular-nums text-zinc-100">
                    {item.formatValue(item.actualValue)}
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
