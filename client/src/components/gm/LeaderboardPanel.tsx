import type { DepartmentAward, LeaderboardEntry } from '@iradi/shared';
import { Award, Crown } from 'lucide-react';
import { DEPT_META, formatPct, formatSar } from '../../lib/format';

interface LeaderboardPanelProps {
  leaderboard: LeaderboardEntry[];
  awards: DepartmentAward[];
}

export function LeaderboardPanel({ leaderboard, awards }: LeaderboardPanelProps) {
  return (
    <div className="space-y-4">
      <section className="iradi-surface rounded-2xl p-5">
        <div className="mb-3 flex items-center justify-between border-b border-white/[0.07] pb-3">
          <div className="flex items-center gap-2">
            <Crown size={19} strokeWidth={1.6} className="text-[#E2B75B]" />
            <h2 className="text-base font-bold text-zinc-100">الترتيب العام للفرق</h2>
          </div>
          <span className="font-mono text-xs text-zinc-500">SCORE</span>
        </div>

        {leaderboard.length === 0 ? (
          <p className="py-6 text-center text-xs text-zinc-500">
            يظهر الترتيب فور انضمام الفرق وتسوية الجولة الأولى.
          </p>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {leaderboard.map((entry) => (
              <div
                key={entry.teamId}
                className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono text-sm font-bold tabular-nums ${
                      entry.rank === 1
                        ? 'border border-[#E2B75B]/50 bg-[#E2B75B]/15 text-[#F3D58D]'
                        : 'border border-white/[0.08] bg-[#18181B] text-zinc-400'
                    }`}
                  >
                    #{entry.rank}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-zinc-100">{entry.teamName}</div>
                    <div className="mt-0.5 flex flex-wrap gap-2 font-mono text-[11px] tabular-nums text-zinc-400">
                      <span>الربح: {formatSar(entry.cumulativeNetProfitSar)}</span>
                      <span>•</span>
                      <span>الهامش: {formatPct(entry.averageActualMarginPct)}</span>
                    </div>
                  </div>
                </div>

                <div className="shrink-0 text-end">
                  <div className="font-mono text-lg font-bold tabular-nums text-[#F3D58D]">
                    {entry.score.toFixed(1)}
                  </div>
                  <div className="text-[10px] text-zinc-500">سمعة {entry.reputation.toFixed(0)}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="iradi-surface rounded-2xl p-5">
        <div className="mb-3 flex items-center gap-2 border-b border-white/[0.07] pb-3">
          <Award size={18} strokeWidth={1.6} className="text-emerald-400" />
          <h3 className="text-sm font-bold text-zinc-100">جوائز أفضل مديري الإدارات</h3>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
          {awards.map((award) => {
            const meta = DEPT_META[award.department];
            return (
              <div
                key={award.department}
                className="rounded-xl border border-white/[0.07] bg-[#09090B]/70 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
                    <span className="text-xs font-semibold text-zinc-300">{award.labelAr}</span>
                  </div>
                  <span className="font-mono text-xs font-bold tabular-nums text-emerald-400">
                    {award.efficiencyScore > 0 ? `${award.efficiencyScore}%` : '—'}
                  </span>
                </div>
                <div className="mt-1.5 text-sm font-bold text-zinc-100">{award.winnerTeamName}</div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
