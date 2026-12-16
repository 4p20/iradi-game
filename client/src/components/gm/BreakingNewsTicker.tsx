import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Radio } from 'lucide-react';

interface BreakingNewsTickerProps {
  headlines: string[];
}

export function BreakingNewsTicker({ headlines }: BreakingNewsTickerProps) {
  const [index, setIndex] = useState(0);
  const safeList = headlines.length > 0 ? headlines : ['إيرادي مباشر — محاكاة سلاسل الإمداد والأداء المالي'];

  useEffect(() => {
    setIndex(0);
    if (safeList.length <= 1) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % safeList.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [safeList.length]);

  const currentHeadline = safeList[index % safeList.length] ?? safeList[0];

  return (
    <div className="iradi-surface flex items-center gap-3 overflow-hidden rounded-2xl px-4 py-3">
      <div className="flex shrink-0 items-center gap-2 rounded-lg border border-[#E2B75B]/40 bg-[#E2B75B]/10 px-2.5 py-1 text-xs font-bold text-[#F3D58D]">
        <Radio size={15} strokeWidth={1.7} className="animate-pulse" />
        <span>موجز السوق</span>
      </div>

      <div className="relative min-h-[24px] flex-1 overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.p
            key={`${index}-${currentHeadline}`}
            initial={{ y: 10, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -10, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            className="truncate text-sm font-medium text-zinc-100"
          >
            {currentHeadline}
          </motion.p>
        </AnimatePresence>
      </div>

      {safeList.length > 1 ? (
        <span className="shrink-0 font-mono text-xs tabular-nums text-zinc-500">
          {(index % safeList.length) + 1}/{safeList.length}
        </span>
      ) : null}
    </div>
  );
}
