import { Check } from 'lucide-react';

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
  return (
    <div>
      {label ? (
        <div className="mb-2 font-sans text-xs font-bold tracking-normal text-[#1C1917]">
          {label}
        </div>
      ) : null}
      <div className="grid auto-cols-fr grid-flow-col gap-2">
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
              className={`stamp-press relative flex min-h-[48px] flex-col items-center justify-center rounded-xl border-2 border-[#1C1917] px-2.5 py-2 text-center focus:outline-none ${
                active
                  ? 'bg-[#FEF08A] text-[#1C1917] shadow-[3px_3px_0px_#1C1917]'
                  : 'bg-[#FFFDF7] text-[#57534E] shadow-[2px_2px_0px_#1C1917] hover:bg-[#FAF5E8]'
              }`}
            >
              <div className="flex items-center justify-center gap-1">
                {active ? <Check size={13} strokeWidth={3} className="shrink-0 text-[#15803D]" /> : null}
                <span className="font-sans text-xs font-bold tracking-normal text-[#1C1917]">
                  {opt.label}
                </span>
              </div>
              {opt.sublabel ? (
                <span className="mt-0.5 font-sans text-[10px] font-medium tracking-normal text-[#57534E]">
                  {opt.sublabel}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
