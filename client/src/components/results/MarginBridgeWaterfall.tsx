import { useState } from 'react';
import type { MarginBridgeStep } from '@iradi/shared';
import { motion } from 'framer-motion';
import { formatPct, formatSignedPct } from '../../lib/format';

interface MarginBridgeWaterfallProps {
  steps: MarginBridgeStep[];
}

export function MarginBridgeWaterfall({ steps }: MarginBridgeWaterfallProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const maxAbs = Math.max(15, ...steps.map((s) => Math.abs(s.deltaPct)));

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
    <section className="paper-card rounded-2xl p-4">
      <div className="mb-3 border-b-2 border-[#1C1917]/15 pb-2.5">
        <h3 className="font-display text-xs font-bold tracking-normal text-[#1C1917]">
          جسر هامش الربح الفعلي
        </h3>
        <p className="mt-0.5 font-sans text-[10px] font-medium tracking-normal text-[#57534E]">
          كيف أثّر التلف والهدر والفوائد وخصومات الموردين في الهامش النهائي
        </p>
      </div>

      <div className="space-y-2">
        {computed.map((step) => {
          const barColor =
            step.type === 'base'
              ? 'bg-[#78716C]'
              : step.type === 'total'
                ? step.deltaPct >= 0
                  ? 'bg-[#B8860B]'
                  : 'bg-[#B91C1C]'
                : step.deltaPct >= 0
                  ? 'bg-[#15803D]'
                  : 'bg-[#B9382C]';

          const widthPct = Math.max(5, Math.min(100, (Math.abs(step.deltaPct) / maxAbs) * 100));
          const isSelected = selectedId === step.id;

          return (
            <button
              key={step.id}
              type="button"
              onClick={() => setSelectedId(isSelected ? null : step.id)}
              className={`flex w-full items-center gap-2.5 rounded-xl border-2 px-2.5 py-1.5 text-start transition-colors ${
                isSelected
                  ? 'border-[#1C1917] bg-[#FEF08A]'
                  : 'border-transparent hover:border-[#1C1917]/20 hover:bg-[#FAF5E8]'
              }`}
            >
              <span className="w-32 shrink-0 truncate font-sans text-[11px] font-bold tracking-normal text-[#1C1917]">
                {step.labelAr}
              </span>
              <div className="relative h-3 flex-1 overflow-hidden rounded-full border border-[#1C1917] bg-[#FAF5E8]">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${widthPct}%` }}
                  transition={{ type: 'spring', stiffness: 350, damping: 28 }}
                  className={`h-full ${barColor}`}
                />
              </div>
              <span
                dir="ltr"
                className={`w-16 shrink-0 text-end font-mono text-[11px] font-bold tabular-nums ${
                  step.type === 'base'
                    ? 'text-[#57534E]'
                    : step.type === 'total'
                      ? 'text-[#854D0E]'
                      : step.deltaPct >= 0
                        ? 'text-[#15803D]'
                        : 'text-[#B91C1C]'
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
        <div className="mt-3 rounded-xl border-2 border-[#1C1917] bg-[#FEF3C7] px-3 py-2 font-sans text-[11px] font-bold tracking-normal text-[#1C1917]">
          <span>{selected.labelAr}: أثر بمقدار </span>
          <span dir="ltr" className="font-mono tabular-nums">
            {selected.type === 'base' || selected.type === 'total'
              ? formatPct(selected.deltaPct)
              : formatSignedPct(selected.deltaPct)}
          </span>
          <span> من صافي المبيعات.</span>
        </div>
      ) : null}
    </section>
  );
}
