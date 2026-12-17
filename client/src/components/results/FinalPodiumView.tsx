import { useEffect } from 'react';
import type {
  DepartmentAward,
  LeaderboardEntry,
  RoundSettlementReport,
  TeamState,
} from '@iradi/shared';
import confetti from 'canvas-confetti';
import { Award, Crown, Home, RotateCcw, Trophy } from 'lucide-react';
import { DEPT_META, formatNumeric, formatPct } from '../../lib/format';
import { soundEngine } from '../../utils/soundEngine';
import { RoundResultsView } from './RoundResultsView';

interface FinalPodiumViewProps {
  team: TeamState;
  lastReport: RoundSettlementReport | null;
  totalRounds: number;
  leaderboard: LeaderboardEntry[];
  awards: DepartmentAward[];
  isHost: boolean;
  onPlayAgain: () => void;
  onLeave: () => void;
}

export function FinalPodiumView({
  team,
  lastReport,
  totalRounds,
  leaderboard,
  awards,
  isHost,
  onPlayAgain,
  onLeave,
}: FinalPodiumViewProps) {
  const topThree = leaderboard.slice(0, 3);

  useEffect(() => {
    soundEngine.playCashRegister();
    confetti({
      particleCount: 110,
      spread: 80,
      origin: { y: 0.55 },
      colors: ['#1B5E3A', '#B8860B', '#B9382C', '#FEF08A'],
    });
  }, []);

  return (
    <div className="space-y-5 pb-10">
      {/* Printed Trophy Certificates */}
      <section className="manila-folder rounded-2xl p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#1C1917]/20 pb-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-[#1C1917] bg-[#FEF08A] text-[#1C1917] shadow-[2px_2px_0px_#1C1917]">
              <Trophy size={22} strokeWidth={2.2} />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold tracking-normal text-[#1C1917]">
                النتائج النهائية — شهادات التتويج
              </h2>
              <p className="font-sans text-xs font-semibold tracking-normal text-[#57534E]">
                الحصاد الختامي بعد إتمام{' '}
                <span dir="ltr" className="font-mono tabular-nums">
                  {totalRounds}
                </span>{' '}
                جولات
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isHost ? (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playGavel();
                  onPlayAgain();
                }}
                className="stamp-press inline-flex h-11 items-center gap-2 rounded-xl border-2 border-[#1C1917] bg-[#1B5E3A] px-4 font-display text-xs font-bold tracking-normal text-[#FFFDF7] shadow-[3px_3px_0px_#1C1917]"
              >
                <RotateCcw size={16} strokeWidth={2.3} />
                <span>العب مرة أخرى</span>
              </button>
            ) : (
              <span className="rounded-xl border-2 border-[#1C1917] bg-[#FEF08A] px-3 py-2 font-sans text-[11px] font-bold tracking-normal text-[#1C1917]">
                بانتظار صاحب الجلسة لإعادة اللعب
              </span>
            )}

            <button
              type="button"
              onClick={onLeave}
              className="stamp-press inline-flex h-11 items-center gap-1.5 rounded-xl border-2 border-[#1C1917] bg-[#FFFDF7] px-4 font-sans text-xs font-bold tracking-normal text-[#1C1917] shadow-[3px_3px_0px_#1C1917]"
            >
              <Home size={16} strokeWidth={2.2} />
              <span>عودة للرئيسية</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
          {topThree.map((entry) => {
            const medalBg =
              entry.rank === 1
                ? 'bg-[#FEF08A]'
                : entry.rank === 2
                  ? 'bg-[#F5EFE2]'
                  : 'bg-[#FED7AA]';
            const rankTitle =
              entry.rank === 1
                ? 'المركز الأول'
                : entry.rank === 2
                  ? 'المركز الثاني'
                  : 'المركز الثالث';

            return (
              <div
                key={entry.teamId}
                className="rounded-2xl border-2 border-[#1C1917] bg-[#FFFDF7] p-4 shadow-[4px_4px_0px_#1C1917]"
              >
                <div className="rounded-xl border-2 border-dashed border-[#1C1917]/35 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-lg border-2 border-[#1C1917] px-2 py-0.5 font-display text-xs font-bold tracking-normal text-[#1C1917] ${medalBg}`}
                    >
                      <Crown size={13} strokeWidth={2.3} />
                      <span>{rankTitle}</span>
                    </span>
                    <span dir="ltr" className="font-mono text-xl font-bold tabular-nums text-[#854D0E]">
                      {entry.score.toFixed(1)}
                    </span>
                  </div>

                  <div className="mt-2.5 font-display text-base font-bold tracking-normal text-[#1C1917]">
                    {entry.teamName}
                  </div>

                  <div className="mt-2.5 space-y-1 border-t-2 border-dashed border-[#1C1917]/20 pt-2.5 text-xs font-bold">
                    <div className="flex justify-between">
                      <span className="font-sans tracking-normal text-[#57534E]">الأرباح:</span>
                      <span className="inline-flex items-baseline gap-1 text-[#15803D]">
                        <span dir="ltr" className="font-mono tabular-nums">
                          {formatNumeric(entry.cumulativeNetProfitSar)}
                        </span>
                        <span className="font-sans text-[10px] tracking-normal">ر.س</span>
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans tracking-normal text-[#57534E]">الهامش:</span>
                      <span dir="ltr" className="font-mono tabular-nums text-[#1C1917]">
                        {formatPct(entry.averageActualMarginPct)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Best Department Director Awards */}
      <section className="paper-card rounded-2xl p-4 sm:p-5">
        <div className="mb-3 flex items-center gap-2 border-b-2 border-[#1C1917]/15 pb-2.5">
          <Award size={18} strokeWidth={2.2} className="text-[#15803D]" />
          <h3 className="font-display text-sm font-bold tracking-normal text-[#1C1917]">
            أوسمة أفضل مديري الإدارات
          </h3>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {awards.map((award) => {
            const meta = DEPT_META[award.department];
            return (
              <div
                key={award.department}
                className="rounded-xl border-2 border-[#1C1917] bg-[#FAF5E8] p-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full border border-[#1C1917]"
                      style={{ backgroundColor: meta.accentHex }}
                    />
                    <span className="font-sans text-xs font-bold tracking-normal text-[#57534E]">
                      {award.labelAr}
                    </span>
                  </div>
                  <span dir="ltr" className="font-mono text-xs font-bold tabular-nums text-[#15803D]">
                    {award.efficiencyScore}%
                  </span>
                </div>
                <div className="mt-1.5 font-display text-sm font-bold tracking-normal text-[#1C1917]">
                  {award.winnerTeamName}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {lastReport ? (
        <RoundResultsView
          team={team}
          report={lastReport}
          totalRounds={totalRounds}
          isFinalDebrief
        />
      ) : null}
    </div>
  );
}
