import { useEffect, useRef } from 'react';
import {
  DEPARTMENT_ORDER,
  type ApprovalState,
  type DepartmentRole,
  type DraftPreviewResult,
} from '@iradi/shared';
import { CheckCircle2, Lock, ShieldAlert, Unlock } from 'lucide-react';
import { DEPT_META } from '../lib/format';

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

  return (
    <div className="sticky bottom-0 z-30 border-t border-white/[0.08] bg-[#09090B]/90 backdrop-blur-xl">
      <div className="mx-auto max-w-2xl px-3.5 py-3 sm:px-5">
        {approvalErrorAr ? (
          <div className="mb-2 rounded-lg border border-red-500/35 bg-red-500/10 px-3 py-1.5 text-[11px] font-medium text-red-300">
            {approvalErrorAr}
          </div>
        ) : null}

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          {/* 4-Department Consensus Matrix Pills */}
          <div className="grid grid-cols-4 gap-1.5 sm:flex sm:items-center">
            {DEPARTMENT_ORDER.map((role) => {
              const ok = approvals[role];
              const meta = DEPT_META[role];
              return (
                <div
                  key={role}
                  className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                    ok
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                      : 'border-white/[0.08] bg-[#111114] text-zinc-400'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                      ok ? 'bg-emerald-400' : meta.dotClass
                    }`}
                  />
                  <span className="truncate">{meta.shortAr}</span>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            disabled={!isApproved && blocked}
            onClick={() => onToggleApprove(!isApproved)}
            className={`flex h-12 min-w-[200px] items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold transition-all ${
              isApproved
                ? allApproved
                  ? 'border border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                  : 'border border-amber-400/40 bg-amber-500/15 text-amber-200'
                : blocked
                  ? 'cursor-not-allowed border border-red-500/30 bg-red-500/10 text-red-300 opacity-85'
                  : 'bg-[#E2B75B] text-[#09090B] hover:opacity-95'
            }`}
          >
            {isApproved ? (
              <>
                {allApproved ? (
                  <CheckCircle2 size={18} strokeWidth={1.8} />
                ) : (
                  <Unlock size={18} strokeWidth={1.8} />
                )}
                <span>
                  {allApproved
                    ? 'اكتمل إجماع الفريق (4/4) — فك القفل'
                    : `تم اعتماد قسمك (${approvedCount}/4) — إلغاء`}
                </span>
              </>
            ) : blocked ? (
              <>
                <ShieldAlert size={18} strokeWidth={1.8} />
                <span>الاعتماد مقفل ({preview.blockingErrors.length} عوائق)</span>
              </>
            ) : (
              <>
                <Lock size={18} strokeWidth={1.8} />
                <span>اعتماد قرار {DEPT_META[activeRole].shortAr}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
