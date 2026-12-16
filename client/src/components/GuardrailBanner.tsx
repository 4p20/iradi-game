import type { BlockingError } from '@iradi/shared';
import { ShieldAlert } from 'lucide-react';
import { DEPT_META } from '../lib/format';

interface GuardrailBannerProps {
  errors: BlockingError[];
}

export function GuardrailBanner({ errors }: GuardrailBannerProps) {
  if (errors.length === 0) return null;

  return (
    <section
      aria-live="polite"
      className="rounded-2xl border border-red-500/35 bg-red-950/25 p-4 shadow-[inset_0_1px_0_rgba(239,68,68,0.18)]"
    >
      <div className="mb-2.5 flex items-center gap-2">
        <ShieldAlert size={18} strokeWidth={1.7} className="shrink-0 text-red-400" />
        <h2 className="text-xs font-bold text-red-200">
          قيود السلامة المالية تمنع اعتماد الجولة ({errors.length})
        </h2>
      </div>
      <div className="divide-y divide-red-500/15">
        {errors.map((err, idx) => (
          <div key={`${err.code}-${err.department}-${idx}`} className="py-2.5 first:pt-0 last:pb-0">
            <div className="flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full ${DEPT_META[err.department].dotClass}`} />
              <span className="text-[11px] font-semibold text-zinc-200">
                {DEPT_META[err.department].titleAr}
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-red-200/95">{err.messageAr}</p>
            <p className="mt-1 text-[11px] text-zinc-400">الحل المقترح: {err.fixHintAr}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
