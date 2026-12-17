import { DEPARTMENT_ORDER, type DepartmentRole, type DepartmentTrialBalance } from '@iradi/shared';
import { DEPT_META, formatNumeric, formatPct } from '../../lib/format';

interface TrialBalanceLedgerProps {
  balances: Record<DepartmentRole, DepartmentTrialBalance>;
}

export function TrialBalanceLedger({ balances }: TrialBalanceLedgerProps) {
  return (
    <section className="paper-card rounded-2xl p-4">
      <div className="mb-3 border-b-2 border-[#1C1917]/15 pb-2.5">
        <h3 className="font-display text-xs font-bold tracking-normal text-[#1C1917]">
          ميزان المراجعة والأداء حسب الإدارة
        </h3>
        <p className="mt-0.5 font-sans text-[10px] font-medium tracking-normal text-[#57534E]">
          المؤشرات 5، 6، 7: التكاليف المقررة بالميزانية مقابل التكاليف الفعلية والانحراف
        </p>
      </div>

      <div className="divide-y-2 divide-dashed divide-[#1C1917]/15">
        {DEPARTMENT_ORDER.map((dept) => {
          const item = balances[dept];
          const meta = DEPT_META[dept];
          const overBudget = item.varianceSar > 0;
          const utilBarWidth = Math.min(100, Math.max(4, item.utilizationPct));

          return (
            <div key={dept} className="py-3 first:pt-0 last:pb-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full border border-[#1C1917]"
                    style={{ backgroundColor: meta.accentHex }}
                  />
                  <span className="font-sans text-xs font-bold tracking-normal text-[#1C1917]">
                    {item.labelAr}
                  </span>
                </div>
                <span
                  className={`rounded-md border-2 border-[#1C1917] px-2 py-0.5 font-sans text-[10px] font-bold tracking-normal ${
                    item.efficiencyRating === 'تجاوز الميزانية'
                      ? 'bg-[#FEE2E2] text-[#7F1D1D]'
                      : item.efficiencyRating === 'ممتاز'
                        ? 'bg-[#BBF7D0] text-[#14532D]'
                        : 'bg-[#FEF08A] text-[#1C1917]'
                  }`}
                >
                  {item.efficiencyRating}{' '}
                  <span dir="ltr" className="font-mono tabular-nums">
                    ({item.efficiencyScore}%)
                  </span>
                </span>
              </div>

              <div className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
                <div className="rounded-lg bg-[#FAF5E8] p-2">
                  <span className="block font-sans text-[10px] font-bold tracking-normal text-[#57534E]">
                    الميزانية المقررة
                  </span>
                  <span className="inline-flex items-baseline gap-1 font-bold text-[#1C1917]">
                    <span dir="ltr" className="font-mono tabular-nums">
                      {formatNumeric(item.budgetedCostSar)}
                    </span>
                    <span className="font-sans text-[10px] tracking-normal text-[#57534E]">ر.س</span>
                  </span>
                </div>
                <div className="rounded-lg bg-[#FAF5E8] p-2">
                  <span className="block font-sans text-[10px] font-bold tracking-normal text-[#57534E]">
                    التكلفة الفعلية
                  </span>
                  <span className="inline-flex items-baseline gap-1 font-bold text-[#1C1917]">
                    <span dir="ltr" className="font-mono tabular-nums">
                      {formatNumeric(item.actualCostSar)}
                    </span>
                    <span className="font-sans text-[10px] tracking-normal text-[#57534E]">ر.س</span>
                  </span>
                </div>
                <div className="rounded-lg bg-[#FAF5E8] p-2 text-end">
                  <span className="block font-sans text-[10px] font-bold tracking-normal text-[#57534E]">
                    الانحراف
                  </span>
                  <span
                    className={`inline-flex items-baseline gap-1 font-bold ${
                      overBudget ? 'text-[#B91C1C]' : 'text-[#15803D]'
                    }`}
                  >
                    <span dir="ltr" className="font-mono tabular-nums">
                      {overBudget ? '+' : ''}
                      {formatNumeric(item.varianceSar)}
                    </span>
                    <span className="font-sans text-[10px] tracking-normal">ر.س</span>
                  </span>
                </div>
              </div>

              <div className="mt-2 flex items-center gap-2">
                <div className="h-2.5 flex-1 overflow-hidden rounded-full border border-[#1C1917] bg-[#E8D7B4]">
                  <div
                    className={`h-full ${overBudget ? 'bg-[#B91C1C]' : 'bg-[#1B5E3A]'}`}
                    style={{ width: `${utilBarWidth}%` }}
                  />
                </div>
                <span dir="ltr" className="w-12 text-end font-mono text-[10px] font-bold tabular-nums text-[#57534E]">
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
