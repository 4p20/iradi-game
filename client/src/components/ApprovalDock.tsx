import { useEffect, useRef } from 'react';
import {
  DEPARTMENT_ORDER,
  type ApprovalState,
  type DepartmentRole,
  type DraftPreviewResult,
} from '@iradi/shared';
import { CheckCircle2, ShieldAlert, Stamp, Unlock } from 'lucide-react';
import { DEPT_META } from '../lib/format';
import { soundEngine } from '../utils/soundEngine';

interface ApprovalDockProps {
  activeRole: DepartmentRole;
  approvals: ApprovalState;
  preview: DraftPreviewResult;
  approvalErrorAr: string | null;
  onToggleApprove: (nextApproved: boolean) => void;
  onConsensusReached: () => void;
}

export function ApprovalDock({
  activeRole,
  approvals,
  preview,
  approvalErrorAr,
  onToggleApprove,
  onConsensusReached,
}: ApprovalDockProps) {
  const isApproved = approvals[activeRole];
  const approvedCount = DEPARTMENT_ORDER.filter((r) => approvals[r]).length;
  const allApproved = approvedCount === 4;
  const prevConsensusRef = useRef<boolean>(false);

  useEffect(() => {
    if (allApproved && !prevConsensusRef.current) {
      onConsensusReached();
    }
    prevConsensusRef.current = allApproved;
  }, [allApproved, onConsensusReached]);

  const blocked = !preview.canApprove;

  const handleStampClick = () => {
    soundEngine.playRubberStamp();
    onToggleApprove(!isApproved);
  };

  return (
    <div className="sticky bottom-0 z-30 border-t-[3px] border-[#1C1917] bg-[#E8D7B4] shadow-[0_-4px_14px_rgba(28,25,23,0.18)]">
      <div className="mx-auto max-w-2xl px-3.5 py-2.5 sm:px-5">
        {approvalErrorAr ? (
          <div className="mb-2 rounded-lg border-2 border-[#991B1B] bg-[#FEE2E2] px-3 py-1.5 font-sans text-[11px] font-bold tracking-normal text-[#7F1D1D]">
            {approvalErrorAr}
          </div>
        ) : null}

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          {/* 4 Paper-Clip Department Seal Badges */}
          <div className="grid grid-cols-4 gap-1.5 sm:flex sm:items-center">
            {DEPARTMENT_ORDER.map((role) => {
              const ok = approvals[role];
              const meta = DEPT_META[role];
              return (
                <div
                  key={role}
                  className={`flex items-center justify-center gap-1 rounded-lg border-2 border-[#1C1917] px-2 py-1 font-sans text-[11px] font-bold tracking-normal ${
                    ok
                      ? 'bg-[#BBF7D0] text-[#14532D]'
                      : 'bg-[#FFFDF7] text-[#57534E]'
                  }`}
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-full border border-[#1C1917]"
                    style={{ backgroundColor: ok ? '#15803D' : meta.accentHex }}
                  />
                  <span className="truncate">{meta.shortAr}</span>
                </div>
              );
            })}
          </div>

          {/* Heavy Wooden Rubber Stamp Action */}
          <button
            type="button"
            disabled={!isApproved && blocked}
            onClick={handleStampClick}
            className={`stamp-press flex h-12 min-w-[220px] items-center justify-center gap-2 rounded-xl border-2 border-[#1C1917] px-4 font-display text-sm font-bold tracking-normal shadow-[3px_3px_0px_#1C1917] ${
              isApproved
                ? allApproved
                  ? 'bg-[#15803D] text-[#FFFDF7]'
                  : 'bg-[#FEF08A] text-[#1C1917]'
                : blocked
                  ? 'cursor-not-allowed bg-[#FEE2E2] text-[#991B1B] opacity-90 shadow-[2px_2px_0px_#7F1D1D]'
                  : 'bg-[#1B5E3A] text-[#FFFDF7] hover:bg-[#164E30]'
            }`}
          >
            {isApproved ? (
              <>
                {allApproved ? (
                  <CheckCircle2 size={18} strokeWidth={2.4} />
                ) : (
                  <Unlock size={18} strokeWidth={2.2} />
                )}
                <span>
                  {allApproved
                    ? 'اكتمل إجماع الطاولة — فك الختم'
                    : `معتمد (${approvedCount}/4) — إلغاء الختم`}
                </span>
              </>
            ) : blocked ? (
              <>
                <ShieldAlert size={18} strokeWidth={2.3} />
                <span>
                  مرفوض محاسبياً (
                  <span dir="ltr" className="font-mono tabular-nums">
                    {preview.blockingErrors.length}
                  </span>
                  )
                </span>
              </>
            ) : (
              <>
                <Stamp size={18} strokeWidth={2.3} />
                <span>اختم واعتمد الخطة</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
