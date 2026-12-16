import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { RippleToastInfo } from '@iradi/shared';
import { Activity } from 'lucide-react';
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
    }, 3400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  return (
    <div className="pointer-events-none fixed inset-x-0 top-16 z-40 flex justify-center px-4">
      <AnimatePresence>
        {visibleToast ? (
          <motion.div
            key={visibleToast.id}
            initial={{ y: -16, opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: -12, opacity: 0, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            className="flex max-w-md items-center gap-2.5 rounded-full border border-[#E2B75B]/35 bg-[#111114]/95 px-4 py-2 shadow-xl backdrop-blur-xl"
          >
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                DEPT_META[visibleToast.department].dotClass
              }`}
            />
            <Activity size={15} strokeWidth={1.6} className="shrink-0 text-[#E2B75B]" />
            <span className="truncate text-xs font-medium text-zinc-100">
              {visibleToast.summaryAr}
            </span>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
