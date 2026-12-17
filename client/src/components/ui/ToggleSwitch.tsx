import { motion } from 'framer-motion';

interface ToggleSwitchProps {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  onTick?: () => void;
  accent?: 'gold' | 'emerald';
}

export function ToggleSwitch({
  label,
  description,
  checked,
  onChange,
  onTick,
  accent = 'gold',
}: ToggleSwitchProps) {
  const activeBg = accent === 'emerald' ? 'bg-[#15803D]' : 'bg-[#B8860B]';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => {
        onTick?.();
        onChange(!checked);
      }}
      className={`stamp-press flex min-h-[50px] w-full items-center justify-between gap-3 rounded-xl border-2 border-[#1C1917] px-3.5 py-2.5 text-start shadow-[2px_2px_0px_#1C1917] ${
        checked ? 'bg-[#FDF6E3]' : 'bg-[#FFFDF7] hover:bg-[#FAF5E8]'
      }`}
    >
      <div className="min-w-0 flex-1">
        <div className="font-sans text-xs font-bold tracking-normal text-[#1C1917]">{label}</div>
        {description ? (
          <div className="mt-0.5 font-sans text-[11px] leading-relaxed tracking-normal text-[#57534E]">
            {description}
          </div>
        ) : null}
      </div>

      <div
        className={`relative flex h-7 w-12 shrink-0 items-center rounded-full border-2 border-[#1C1917] p-0.5 transition-colors ${
          checked ? activeBg : 'bg-[#D6CFC2]'
        }`}
      >
        <motion.div
          layout
          transition={{ type: 'spring', stiffness: 420, damping: 30 }}
          className={`h-5 w-5 rounded-full border-2 border-[#1C1917] bg-[#FFFDF7] ${
            checked ? 'ms-auto' : 'me-auto'
          }`}
        />
      </div>
    </button>
  );
}
