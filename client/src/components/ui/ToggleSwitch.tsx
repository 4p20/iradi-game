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
  const activeBg = accent === 'emerald' ? 'bg-emerald-500/90' : 'bg-[#E2B75B]';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => {
        onTick?.();
        onChange(!checked);
      }}
      className="flex min-h-[48px] w-full items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-[#18181B]/70 px-3.5 py-2.5 text-start transition-colors hover:border-white/[0.15]"
    >
      <div className="min-w-0 flex-1">
        <div className="text-xs font-semibold text-zinc-100">{label}</div>
        {description ? (
          <div className="mt-0.5 text-[11px] leading-relaxed text-zinc-400">{description}</div>
        ) : null}
      </div>

      <div
        className={`relative flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors ${
          checked ? activeBg : 'bg-zinc-800'
        }`}
      >
        <motion.div
          layout
          transition={{ type: 'spring', stiffness: 420, damping: 30 }}
          className={`h-5 w-5 rounded-full shadow-md ${
            checked ? 'ms-auto bg-[#09090B]' : 'me-auto bg-zinc-400'
          }`}
        />
      </div>
    </button>
  );
}
