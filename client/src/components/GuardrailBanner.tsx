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
      className="relative rounded-xl border-2 border-[#7F1D1D] bg-[#FEF2F2] p-4 shadow-[4px_4px_0px_#7F1D1D]"
    >
      <div className="mb-3 flex items-center justify-between gap-2 border-b-2 border-[#7F1D1D]/20 pb-2.5">
        <div className="flex items-center gap-2">
          <ShieldAlert size={19} strokeWidth={2.4} className="shrink-0 text-[#B91C1C]" />
          <h2 className="font-display text-sm font-bold tracking-normal text-[#7F1D1D]">
            مرفوض محاسبياً — قيود تمنع الختم
          </h2>
        </div>
        <span className=" -rotate-3 rounded-md border-2 border-[#B91C1C] bg-[#FEE2E2] px-2 py-0.5 font-display text-[11px] font-bold tracking-normal text-[#B91C1C]">
          مرفوض (<span dir="ltr" className="font-mono tabular-nums">{errors.length}</span>)
        </span>
      </div>

      <div className="divide-y divide-[#7F1D1D]/15">
        {errors.map((err, idx) => (
          <div key={`${err.code}-${err.department}-${idx}`} className="py-2.5 first:pt-0 last:pb-0">
            <div className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 rounded-full border border-[#1C1917]"
                style={{ backgroundColor: DEPT_META[err.department].accentHex }}
              />
              <span className="font-sans text-xs font-bold tracking-normal text-[#1C1917]">
                {DEPT_META[err.department].titleAr}
              </span>
            </div>
            <p className="mt-1 font-sans text-xs font-bold leading-relaxed tracking-normal text-[#991B1B]">
              {err.messageAr}
            </p>
            <p className="mt-1 font-sans text-[11px] font-semibold tracking-normal text-[#57534E]">
              الإجراء المطلوب: {err.fixHintAr}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
