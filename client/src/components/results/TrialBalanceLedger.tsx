import { DEPARTMENT_ORDER, type DepartmentRole, type DepartmentTrialBalance } from '@iradi/shared';
import { DEPT_META, formatPct, formatSar } from '../../lib/format';

interface TrialBalanceLedgerProps {
  balances: Record<DepartmentRole, DepartmentTrialBalance>;
}

export function TrialBalanceLedger({ balances }: TrialBalanceLedgerProps) {
  return (
    <section className="iradi-surface rounded-2xl p-4">
      <div className="mb-3 flex items-center justify-between border-b border-white/[0.07] pb-2.5">
        <div>
          <h3 className="text-xs font-bold text-zinc-100">
            ميزان المراجعة والأداء حسب الإدارة
          </h3>
          <p className="mt-0.5 text-[10px] text-zinc-400">
            المؤشرات 5، 6، 7: التكاليف المقررة بالميزانية مقابل التكاليف الفعلية والانحراف
          </p>
        </div>
      </div>

      <div className="divide-y divide-white/[0.06]">
        {DEPARTMENT_ORDER.map((dept) => {
          const item = balances[dept];
          const meta = DEPT_META[dept];
          const overBudget = item.varianceSar > 0;
          const utilBarWidth = Math.min(100, Math.max(4, item.utilizationPct));

          return (
            <div key={dept} className="py-3 first:pt-0 last:pb-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
                  <span className="text-xs font-bold text-zinc-100">{item.labelAr}</span>
                </div>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                    item.efficiencyRating === 'تجاوز الميزانية'
                      ? 'border-red-500/35 bg-red-500/10 text-red-300'
                      : item.efficiencyRating === 'ممتاز'
                        ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                        : 'border-[#E2B75B]/35 bg-[#E2B75B]/10 text-[#F3D58D]'
                  }`}
                >
                  {item.efficiencyRating} ({item.efficiencyScore}%)
                </span>
              </div>

              <div className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
                <div>
                  <span className="block text-[10px] text-zinc-500">الميزانية المقررة</span>
                  <span className="font-mono font-medium tabular-nums text-zinc-300">
                    {formatSar(item.budgetedCostSar)}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] text-zinc-500">التكلفة الفعلية</span>
                  <span className="font-mono font-semibold tabular-nums text-zinc-100">
                    {formatSar(item.actualCostSar)}
                  </span>
                </div>
                <div className="text-end">
                  <span className="block text-[10px] text-zinc-500">الانحراف</span>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      overBudget ? 'text-red-400' : 'text-emerald-400'
                    }`}
                  >
                    {overBudget ? '+' : ''}
                    {formatSar(item.varianceSar)}
                  </span>
                </div>
              </div>

              <div className="mt-2 flex items-center gap-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className={`h-full rounded-full ${
                      overBudget ? 'bg-red-500' : 'bg-[#E2B75B]'
                    }`}
                    style={{ width: `${utilBarWidth}%` }}
                  />
                </div>
                <span className="w-12 text-end font-mono text-[10px] tabular-nums text-zinc-400">
                  {formatPct(item.utilizationPct, 0)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
