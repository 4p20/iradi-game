import type { PrivateChallenge } from '@iradi/shared';
import { FileWarning } from 'lucide-react';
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
      subtitle={`مذكرة سرية خاصة بقسم ${meta.titleAr}`}
    >
      <div className="space-y-3.5">
        <div className="paper-card rounded-xl bg-[#FEF3C7] p-4">
          <div className="mb-1.5 flex items-center gap-2 font-sans text-xs font-bold tracking-normal text-[#991B1B]">
            <FileWarning size={16} strokeWidth={2.3} />
            <span>تنبيه الموجه الاقتصادي لفريقكم</span>
          </div>
          <p className="font-sans text-xs font-semibold leading-relaxed tracking-normal text-[#1C1917]">
            {challenge.descriptionAr}
          </p>
        </div>

        <div className="paper-card rounded-xl p-4">
          <div className="font-sans text-[11px] font-bold tracking-normal text-[#15803D]">
            التوصية التنفيذية
          </div>
          <p className="mt-1 font-sans text-xs font-semibold leading-relaxed tracking-normal text-[#1C1917]">
            {challenge.recommendedActionAr}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="stamp-press h-11 w-full rounded-xl border-2 border-[#1C1917] bg-[#1B5E3A] font-display text-xs font-bold tracking-normal text-[#FFFDF7] shadow-[3px_3px_0px_#1C1917]"
        >
          فهمت — العودة إلى المكتب
        </button>
      </div>
    </BottomSheet>
  );
}
