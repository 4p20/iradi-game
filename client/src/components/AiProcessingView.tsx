import { useMemo } from 'react';
import { DEPARTMENT_ORDER } from '@iradi/shared';
import { motion } from 'framer-motion';
import type { BoardroomCharacterInput } from './boardroom/BoardroomScene3D';
import { BoardroomViewport } from './boardroom/BoardroomViewport';

interface AiProcessingViewProps {
  round: number;
  teamName: string;
}

export function AiProcessingView({ round, teamName }: AiProcessingViewProps) {
  const characters = useMemo<BoardroomCharacterInput[]>(
    () =>
      DEPARTMENT_ORDER.map((role) => ({
        role,
        connected: true,
        approved: true,
        state: 'WRITING',
        speechText: 'جاري الجرد...',
        speechTone: 'normal',
      })),
    []
  );

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[#ECE4D5]">
      <div className="h-[46dvh] min-h-[260px] w-full">
        <BoardroomViewport mode="gm" characters={characters} className="h-full w-full" />
      </div>
      <div className="oak-lip h-3.5 w-full" />
      <div className="desk-blotter flex flex-1 flex-col items-center justify-center px-5 py-8 text-center">
        <div className="manila-folder w-full max-w-md rounded-2xl p-6">
          <h2 className="font-display text-lg font-bold tracking-normal text-[#1C1917]">
            جاري تسوية الجولة{' '}
            <span dir="ltr" className="font-mono tabular-nums">
              {round}
            </span>{' '}
            وفحص الدفاتر
          </h2>
          <p className="mt-2 font-sans text-xs font-semibold leading-relaxed tracking-normal text-[#57534E]">
            يقوم المدقق المحاسبي والموجه الاقتصادي بتقييم أداء{' '}
            <span className="font-bold text-[#1C1917]">{teamName}</span> وحساب المؤشرات الـ{' '}
            <span dir="ltr" className="font-mono">
              13
            </span>
            .
          </p>

          <div className="mt-5 h-3 w-full overflow-hidden rounded-full border-2 border-[#1C1917] bg-[#FFFDF7]">
            <motion.div
              animate={{ x: ['-100%', '100%'] }}
              transition={{ duration: 1.25, repeat: Infinity, ease: 'easeInOut' }}
              className="h-full w-1/2 bg-[#B8860B]"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
