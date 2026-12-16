import type { DepartmentAward, LeaderboardEntry } from '@iradi/shared';
import { Award, Crown, Trophy } from 'lucide-react';
import { DEPT_META, formatPct, formatSar } from '../../lib/format';

interface FinalDebriefViewProps {
  leaderboard: LeaderboardEntry[];
  awards: DepartmentAward[];
}

export function FinalDebriefView({ leaderboard, awards }: FinalDebriefViewProps) {
  const topThree = leaderboard.slice(0, 3);

  return (
    <div className="space-y-6">
      <section className="iradi-surface rounded-2xl p-6">
        <div className="mb-5 flex items-center justify-between border-b border-white/[0.07] pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#E2B75B]/50 bg-[#E2B75B]/15 text-[#F3D58D]">
              <Trophy size={22} strokeWidth={1.6} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-zinc-100">
                الحصاد الختامي للمحاكاة — النتائج النهائية
              </h2>
              <p className="text-xs text-zinc-400">
                الترتيب التراكمي للفرق عبر الجولات الست وجوائز التميز الإداري
              </p>
            </div>
          </div>
        </div>

        {/* Top 3 Podium */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {topThree.map((team) => (
            <div
              key={team.teamId}
              className={`rounded-2xl border p-5 ${
                team.rank === 1
                  ? 'border-[#E2B75B]/60 bg-[#E2B75B]/10 shadow-[inset_0_1px_0_rgba(243,213,141,0.2)]'
                  : 'border-white/[0.08] bg-[#09090B]/70'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-mono text-sm font-bold text-[#F3D58D]">
                  <Crown size={16} strokeWidth={1.7} />
                  المركز #{team.rank}
                </span>
                <span className="font-mono text-2xl font-bold tabular-nums text-zinc-100">
                  {team.score.toFixed(1)}
                </span>
              </div>
              <div className="mt-2 text-lg font-bold text-zinc-100">{team.teamName}</div>
              <div className="mt-3 space-y-1 border-t border-white/[0.07] pt-3 font-mono text-xs tabular-nums text-zinc-300">
                <div className="flex justify-between">
                  <span className="text-zinc-500">الأرباح التراكمية:</span>
                  <span className="text-emerald-400">
                    {formatSar(team.cumulativeNetProfitSar)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">متوسط الهامش الفعلي:</span>
                  <span>{formatPct(team.averageActualMarginPct)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">السيولة الختامية:</span>
                  <span>{formatSar(team.cashSar)}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Best Department Director Awards */}
      <section className="iradi-surface rounded-2xl p-6">
        <div className="mb-4 flex items-center gap-2 border-b border-white/[0.07] pb-3">
          <Award size={20} strokeWidth={1.6} className="text-emerald-400" />
          <h3 className="text-base font-bold text-zinc-100">جوائز أفضل مديري الإدارات</h3>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {awards.map((award) => {
            const meta = DEPT_META[award.department];
            return (
              <div
                key={award.department}
                className="rounded-xl border border-white/[0.08] bg-[#09090B]/70 p-4"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rounded-full ${meta.dotClass}`} />
                    <span className="text-xs font-semibold text-zinc-300">{award.labelAr}</span>
                  </div>
                  <span className="font-mono text-sm font-bold text-emerald-400">
                    {award.efficiencyScore}%
                  </span>
                </div>
                <div className="mt-2.5 text-base font-bold text-[#F3D58D]">
                  {award.winnerTeamName}
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">{award.summaryAr}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Complete Rankings Ledger */}
      {leaderboard.length > 3 ? (
        <section className="iradi-surface rounded-2xl p-6">
          <h3 className="mb-3 text-sm font-bold text-zinc-200">الترتيب الكامل لجميع الفرق</h3>
          <div className="divide-y divide-white/[0.06] text-xs">
            {leaderboard.map((entry) => (
              <div key={entry.teamId} className="flex items-center justify-between py-2.5">
                <div className="flex items-center gap-3">
                  <span className="w-8 font-mono font-bold text-zinc-400">#{entry.rank}</span>
                  <span className="font-semibold text-zinc-100">{entry.teamName}</span>
                </div>
                <div className="flex items-center gap-5 font-mono tabular-nums">
                  <span className="text-zinc-400">{formatSar(entry.cumulativeNetProfitSar)}</span>
                  <span className="font-bold text-[#F3D58D]">{entry.score.toFixed(1)}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
