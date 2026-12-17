import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { RippleToastInfo } from '@iradi/shared';
import { PenLine } from 'lucide-react';
import { DEPT_META } from '../../lib/format';

interface RippleToastProps {
  toast: RippleToastInfo | null;
}

export function RippleToast({ toast }: RippleToastProps) {
  const [visibleToast, setVisibleToast] = useState<RippleToastInfo | null>(null);

  useEffect(() => {
    if (!toast) return;
    setVisibleToast(toast);
    const timer = window.setTimeout(() => {
      setVisibleToast((curr) => (curr?.id === toast.id ? null : curr));
    }, 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  return (
    <div className="pointer-events-none fixed inset-x-0 top-14 z-40 flex justify-center px-4">
      <AnimatePresence>
        {visibleToast ? (
          <motion.div
            key={visibleToast.id}
            initial={{ y: -18, opacity: 0, rotate: -2 }}
            animate={{ y: 0, opacity: 1, rotate: -1 }}
            exit={{ y: -14, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            className="sticky-note flex max-w-md items-center gap-2 rounded-lg px-3.5 py-2 text-[#1C1917]"
          >
            <span
              className={`h-2.5 w-2.5 shrink-0 rounded-full border border-[#1C1917] ${
                DEPT_META[visibleToast.department].dotClass
              }`}
            />
            <PenLine size={14} strokeWidth={2.2} className="shrink-0 text-[#5C3A21]" />
            <span className="truncate font-sans text-xs font-bold tracking-normal text-[#1C1917]">
              {visibleToast.summaryAr}
            </span>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
