import type { PrivateChallenge } from '@iradi/shared';
import { Sparkles } from 'lucide-react';
import { DEPT_META } from '../lib/format';
import { BottomSheet } from './ui/BottomSheet';

interface PrivateChallengeModalProps {
  open: boolean;
  onClose: () => void;
  challenge: PrivateChallenge | null;
}

export function PrivateChallengeModal({ open, onClose, challenge }: PrivateChallengeModalProps) {
  if (!challenge) return null;
  const meta = DEPT_META[challenge.targetDepartment];

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={challenge.titleAr}
      subtitle={`توجيه خاص لقسم ${meta.titleAr}`}
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-[#E2B75B]/30 bg-[#E2B75B]/10 p-3.5">
          <div className="mb-1.5 flex items-center gap-2 text-xs font-semibold text-[#F3D58D]">
            <Sparkles size={15} strokeWidth={1.7} />
            <span>قراءة الموجه الاقتصادي لحالة فريقكم</span>
          </div>
          <p className="text-xs leading-relaxed text-zinc-200">{challenge.descriptionAr}</p>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#18181B] p-3.5">
          <div className="text-[11px] font-semibold text-emerald-400">الإجراء الموصى به</div>
          <p className="mt-1 text-xs leading-relaxed text-zinc-300">
            {challenge.recommendedActionAr}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="h-11 w-full rounded-xl bg-[#E2B75B] text-xs font-bold text-[#09090B]"
        >
          فهمت — العودة إلى لوحة القرارات
        </button>
      </div>
    </BottomSheet>
  );
}
