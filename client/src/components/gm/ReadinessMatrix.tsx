import { DEPARTMENT_ORDER } from '@iradi/shared';
import { CheckCircle2, ShieldAlert, Users } from 'lucide-react';
import type { GmTeamSummary } from '../../hooks/useGmSocket';
import { DEPT_META, formatPct, formatSar } from '../../lib/format';

interface ReadinessMatrixProps {
  teams: GmTeamSummary[];
}

const BLOCK_CODE_LABELS: Record<string, string> = {
  INSUFFICIENT_LIQUIDITY: 'عجز سيولة',
  SUPPLIER_CREDIT_LIMIT_EXCEEDED: 'تجاوز سقف Net-60',
  BUDGET_CAP_EXCEEDED: 'تجاوز سقف ميزانية',
  MAX_ORDER_UNITS_EXCEEDED: 'تجاوز حد الكمية',
  CREDIT_LINE_LIMIT_EXCEEDED: 'تجاوز سقف الائتمان',
  SHORT_TERM_LOAN_LIMIT_EXCEEDED: 'تجاوز سقف القرض',
};

export function ReadinessMatrix({ teams }: ReadinessMatrixProps) {
  const readyTeams = teams.filter(
    (t) => t.canApprove && DEPARTMENT_ORDER.every((r) => t.approvals[r])
  ).length;

  return (
    <section className="iradi-surface rounded-2xl p-5">
      <div className="mb-4 flex items-center justify-between gap-3 border-b border-white/[0.07] pb-3.5">
        <div className="flex items-center gap-2.5">
          <Users size={20} strokeWidth={1.6} className="text-[#E2B75B]" />
          <div>
            <h2 className="text-base font-bold text-zinc-100 sm:text-lg">
              مصفوفة جاهزية الفرق والأقسام
            </h2>
            <p className="text-xs text-zinc-400">
              متابعة الاعتماد الرباعي وحالة الضوابط المالية لكل فريق لحظياً
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#18181B] px-3.5 py-2 text-center">
          <div className="font-mono text-lg font-bold tabular-nums text-[#F3D58D]">
            {readyTeams}/{teams.length}
          </div>
          <div className="text-[11px] text-zinc-400">فرق جاهزة</div>
        </div>
      </div>

      {teams.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/[0.1] bg-[#09090B]/50 py-12 text-center">
          <p className="text-sm font-medium text-zinc-300">بانتظار انضمام أول فريق...</p>
          <p className="mt-1 text-xs text-zinc-500">
            يمكن للاعبين مسح رمز QR أو تجربة النظام فوراً عبر زر الاختبار الفردي.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-white/[0.07]">
          {teams.map((team) => {
            const approvedCount = DEPARTMENT_ORDER.filter((r) => team.approvals[r]).length;
            const allApproved = approvedCount === 4 && team.canApprove;

            return (
              <div
                key={team.teamId}
                className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-bold text-zinc-100">{team.teamName}</span>
                    {team.isSoloTest ? (
                      <span className="rounded-md border border-[#E2B75B]/45 bg-[#E2B75B]/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#F3D58D]">
                        SOLO TEST
                      </span>
                    ) : null}
                    {!team.canApprove ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-red-500/40 bg-red-500/15 px-2.5 py-0.5 text-xs font-semibold text-red-300">
                        <ShieldAlert size={13} strokeWidth={1.7} />
                        <span>
                          {team.blockingErrorCodes
                            .map((c) => BLOCK_CODE_LABELS[c] ?? c)
                            .slice(0, 2)
                            .join(' • ')}
                        </span>
                      </span>
                    ) : allApproved ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                        <CheckCircle2 size={13} strokeWidth={1.8} />
                        <span>مكتمل (4/4)</span>
                      </span>
                    ) : (
                      <span className="rounded-full border border-white/[0.08] bg-[#18181B] px-2.5 py-0.5 font-mono text-xs text-zinc-300">
                        {approvedCount}/4 معتمد
                      </span>
                    )}
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-4 font-mono text-xs tabular-nums text-zinc-400">
                    <span>النقد: {formatSar(team.cashSar)}</span>
                    <span>الدين: {formatSar(team.debtBalanceSar)}</span>
                    {team.lastActualMarginPct !== null ? (
                      <span
                        className={
                          team.lastActualMarginPct >= 0 ? 'text-emerald-400' : 'text-red-400'
                        }
                      >
                        الهامش: {formatPct(team.lastActualMarginPct)}
                      </span>
                    ) : null}
                  </div>
                </div>

                {/* 4 Department Approval & Connection Pills */}
                <div className="grid grid-cols-4 gap-2 lg:w-[400px] lg:shrink-0">
                  {DEPARTMENT_ORDER.map((role) => {
                    const approved = team.approvals[role];
                    const online = team.connectedRoles[role];
                    const meta = DEPT_META[role];
                    return (
                      <div
                        key={role}
                        className={`flex flex-col items-center justify-center rounded-xl border px-2 py-2 text-center transition-colors ${
                          approved
                            ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-200'
                            : online
                              ? 'border-white/[0.14] bg-[#18181B] text-zinc-200'
                              : 'border-white/[0.06] bg-[#09090B]/70 text-zinc-500'
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`h-2 w-2 rounded-full ${
                              approved
                                ? 'bg-emerald-400'
                                : online
                                  ? meta.dotClass
                                  : 'bg-zinc-700'
                            }`}
                          />
                          <span className="text-[11px] font-semibold">{meta.shortAr}</span>
                        </div>
                        <span className="mt-0.5 text-[10px] opacity-80">
                          {approved ? 'معتمد' : online ? 'متصل' : 'غير متصل'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
