import { useState } from 'react';
import type { MarginBridgeStep } from '@iradi/shared';
import { motion } from 'framer-motion';
import { formatPct, formatSignedPct } from '../../lib/format';

interface MarginBridgeWaterfallProps {
  steps: MarginBridgeStep[];
}

export function MarginBridgeWaterfall({ steps }: MarginBridgeWaterfallProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const maxAbs = Math.max(
    15,
    ...steps.map((s) => Math.abs(s.deltaPct))
  );

  // Compute running cumulative waterfall offsets
  let running = 0;
  const computed = steps.map((step) => {
    if (step.type === 'base') {
      running = step.deltaPct;
      return { ...step, start: 0, end: step.deltaPct };
    }
    if (step.type === 'total') {
      return { ...step, start: 0, end: step.deltaPct };
    }
    const prev = running;
    running += step.deltaPct;
    return { ...step, start: Math.min(prev, running), end: Math.max(prev, running) };
  });

  const selected = computed.find((s) => s.id === selectedId) ?? null;

  return (
    <section className="iradi-surface rounded-2xl p-4">
      <div className="mb-3 flex items-center justify-between border-b border-white/[0.07] pb-2.5">
        <div>
          <h3 className="text-xs font-bold text-zinc-100">
            جسر هامش الربح (Profit Margin Bridge)
          </h3>
          <p className="mt-0.5 text-[10px] text-zinc-400">
            كيف أثّر التلف والهدر والفوائد وخصومات الموردين في الهامش الفعلي
          </p>
        </div>
      </div>

      <div className="space-y-2">
        {computed.map((step) => {
          const barColor =
            step.type === 'base'
              ? 'bg-zinc-500'
              : step.type === 'total'
                ? step.deltaPct >= 0
                  ? 'bg-[#E2B75B]'
                  : 'bg-red-500'
                : step.deltaPct >= 0
                  ? 'bg-emerald-500'
                  : 'bg-red-500/85';

          const widthPct = Math.max(
            4,
            Math.min(100, (Math.abs(step.deltaPct) / maxAbs) * 100)
          );
          const isSelected = selectedId === step.id;

          return (
            <button
              key={step.id}
              type="button"
              onClick={() => setSelectedId(isSelected ? null : step.id)}
              className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-start transition-colors ${
                isSelected ? 'bg-[#18181B]' : 'hover:bg-[#18181B]/60'
              }`}
            >
              <span className="w-32 shrink-0 truncate text-[11px] font-medium text-zinc-300">
                {step.labelAr}
              </span>
              <div className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-zinc-900">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${widthPct}%` }}
                  transition={{ type: 'spring', stiffness: 350, damping: 28 }}
                  className={`h-full rounded-full ${barColor}`}
                />
              </div>
              <span
                className={`w-16 shrink-0 text-end font-mono text-[11px] font-semibold tabular-nums ${
                  step.type === 'base'
                    ? 'text-zinc-300'
                    : step.type === 'total'
                      ? 'text-[#F3D58D]'
                      : step.deltaPct >= 0
                        ? 'text-emerald-400'
                        : 'text-red-400'
                }`}
              >
                {step.type === 'base' || step.type === 'total'
                  ? formatPct(step.deltaPct)
                  : formatSignedPct(step.deltaPct)}
              </span>
            </button>
          );
        })}
      </div>

      {selected ? (
        <div className="mt-3 rounded-xl border border-white/[0.08] bg-[#09090B]/70 px-3 py-2 text-[11px] text-zinc-300">
          <span className="font-semibold text-[#F3D58D]">{selected.labelAr}:</span> أثر بمقدار{' '}
          <span className="font-mono font-semibold tabular-nums">
            {selected.type === 'base' || selected.type === 'total'
              ? formatPct(selected.deltaPct)
              : formatSignedPct(selected.deltaPct)}
          </span>{' '}
          من صافي المبيعات.
        </div>
      ) : null}
    </section>
  );
}
