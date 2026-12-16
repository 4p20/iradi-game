import { useId } from 'react';
import { motion } from 'framer-motion';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  sublabel?: string;
}

interface SegmentedControlProps<T extends string> {
  label?: string;
  value: T;
  options: ReadonlyArray<SegmentOption<T>>;
  onChange: (val: T) => void;
  onTick?: () => void;
}

export function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
  onTick,
}: SegmentedControlProps<T>) {
  const layoutGroupId = useId();

  return (
    <div>
      {label ? <div className="mb-2 text-xs font-medium text-zinc-300">{label}</div> : null}
      <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl border border-white/[0.08] bg-[#09090B]/80 p-1">
        {options.map((opt) => {
          const active = opt.value === value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => {
                if (!active) {
                  onTick?.();
                  onChange(opt.value);
                }
              }}
              className="relative min-h-[42px] rounded-lg px-2.5 py-1.5 text-center transition-colors focus:outline-none"
            >
              {active ? (
                <motion.div
                  layoutId={layoutGroupId}
                  transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                  className="absolute inset-0 rounded-lg border border-[#E2B75B]/40 bg-[#18181B]"
                />
              ) : null}
              <div className="relative z-10 flex flex-col items-center justify-center">
                <span
                  className={`text-xs font-semibold ${
                    active ? 'text-[#F3D58D]' : 'text-zinc-400'
                  }`}
                >
                  {opt.label}
                </span>
                {opt.sublabel ? (
                  <span className="mt-0.5 text-[10px] text-zinc-500">{opt.sublabel}</span>
                ) : null}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
