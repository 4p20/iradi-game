import { motion } from 'framer-motion';
import { IradiLogo } from './ui/IradiLogo';

interface AiProcessingViewProps {
  round: number;
  teamName: string;
}

export function AiProcessingView({ round, teamName }: AiProcessingViewProps) {
  return (
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-lg flex-col items-center justify-center px-6 text-center">
      <motion.div
        animate={{ scale: [1, 1.06, 1], opacity: [0.85, 1, 0.85] }}
        transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
      >
        <IradiLogo variant="mark" size="lg" />
      </motion.div>

      <h2 className="mt-6 text-lg font-bold text-zinc-100">
        جاري تسوية الجولة {round} وتحليل المؤشرات الـ 13
      </h2>
      <p className="mt-2 max-w-sm text-xs leading-relaxed text-zinc-400">
        يقوم المحرك المحاسبي والموجه الاقتصادي بتقييم أداء <span className="text-zinc-200">{teamName}</span> وتوليد متغيرات السوق للجولة القادمة.
      </p>

      <div className="mt-6 h-1.5 w-56 overflow-hidden rounded-full bg-zinc-800">
        <motion.div
          animate={{ x: ['-100%', '100%'] }}
          transition={{ duration: 1.3, repeat: Infinity, ease: 'easeInOut' }}
          className="h-full w-1/2 rounded-full bg-gradient-to-r from-transparent via-[#E2B75B] to-transparent"
        />
      </div>
    </div>
  );
}
