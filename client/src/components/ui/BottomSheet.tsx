import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
}

export function BottomSheet({ open, onClose, title, subtitle, children }: BottomSheetProps) {
  return (
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#1C1917]/55"
          />
          <motion.div
            initial={{ y: '100%', opacity: 0.7 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0.7 }}
            transition={{ type: 'spring', stiffness: 380, damping: 34 }}
            className="relative z-10 max-h-[88dvh] w-full max-w-xl overflow-y-auto rounded-t-2xl border-2 border-[#1C1917] bg-[#FBF6EB] p-5 shadow-[6px_6px_0px_#1C1917] sm:rounded-2xl"
          >
            {/* Manila folder top tab strip */}
            <div className="-mx-5 -mt-5 mb-4 flex items-center justify-between gap-3 border-b-2 border-[#1C1917] bg-[#E8D7B4] px-5 py-3.5">
              <div>
                <h3 className="font-display text-base font-bold tracking-normal text-[#1C1917]">
                  {title}
                </h3>
                {subtitle ? (
                  <p className="mt-0.5 font-sans text-xs font-medium tracking-normal text-[#57534E]">
                    {subtitle}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="إغلاق"
                className="stamp-press flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-2 border-[#1C1917] bg-[#FFFDF7] text-[#1C1917] shadow-[2px_2px_0px_#1C1917]"
              >
                <X size={18} strokeWidth={2.2} />
              </button>
            </div>
            {children}
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
