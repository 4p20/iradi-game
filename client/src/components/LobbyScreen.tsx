import { DEPARTMENT_ORDER, OWNED_WAREHOUSE_CAPACITY, STARTING_CASH, type DepartmentRole } from '@iradi/shared';
import { Clock, LogOut, Warehouse, Wallet } from 'lucide-react';
import { DEPT_META, formatSar, formatUnits } from '../lib/format';
import { IradiLogo } from './ui/IradiLogo';

interface LobbyScreenProps {
  roomCode: string;
  teamName: string;
  myRole: DepartmentRole;
  connectedRoles: Record<DepartmentRole, boolean>;
  onLeave: () => void;
}

export function LobbyScreen({
  roomCode,
  teamName,
  myRole,
  connectedRoles,
  onLeave,
}: LobbyScreenProps) {
  const connectedCount = DEPARTMENT_ORDER.filter((r) => connectedRoles[r]).length;

  return (
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-xl flex-col justify-between px-4 py-6">
      <header className="flex items-center justify-between">
        <IradiLogo variant="full" size="sm" />
        <button
          type="button"
          onClick={onLeave}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#111114] px-3 text-xs text-zinc-300 hover:border-red-500/40 hover:text-red-300"
        >
          <LogOut size={15} strokeWidth={1.6} />
          <span>خروج</span>
        </button>
      </header>

      <main className="my-6 space-y-4">
        <div className="iradi-surface rounded-2xl p-5">
          <div className="flex items-start justify-between gap-3 border-b border-white/[0.07] pb-4">
            <div>
              <div className="text-[11px] font-medium text-[#E2B75B]">غرفة العمليات #{roomCode}</div>
              <h2 className="mt-0.5 text-xl font-bold text-zinc-100">{teamName}</h2>
              <p className="mt-1 text-xs text-zinc-400">
                منصبك الحالي:{' '}
                <span className="font-semibold text-zinc-100">{DEPT_META[myRole].titleAr}</span>
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#18181B] px-3 py-2 text-center">
              <div className="font-mono text-base font-bold tabular-nums text-[#F3D58D]">
                {connectedCount}/4
              </div>
              <div className="text-[10px] text-zinc-400">إدارات متصلة</div>
            </div>
          </div>

          <div className="mt-4 divide-y divide-white/[0.06]">
            {DEPARTMENT_ORDER.map((role) => {
              const meta = DEPT_META[role];
              const isOnline = connectedRoles[role];
              const isMe = role === myRole;
              return (
                <div key={role} className="flex items-center justify-between py-3">
                  <div className="flex items-center gap-2.5">
                    <span className={`h-2.5 w-2.5 rounded-full ${meta.dotClass}`} />
                    <div>
                      <div className="text-xs font-semibold text-zinc-100">
                        {meta.titleAr}
                        {isMe ? (
                          <span className="ms-2 rounded-md border border-[#E2B75B]/40 bg-[#E2B75B]/10 px-1.5 py-0.5 text-[10px] text-[#F3D58D]">
                            أنت
                          </span>
                        ) : null}
                      </div>
                      <div className="text-[11px] text-zinc-500">{meta.subtitleAr}</div>
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                      isOnline
                        ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                        : 'border border-white/[0.08] bg-zinc-900 text-zinc-500'
                    }`}
                  >
                    {isOnline ? 'متصل' : 'بانتظار الدخول'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Starting endowments Bento */}
        <div className="grid grid-cols-2 gap-3">
          <div className="iradi-surface rounded-2xl p-4">
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <Wallet size={16} strokeWidth={1.6} className="text-[#E2B75B]" />
              <span>السيولة الافتتاحية</span>
            </div>
            <div className="mt-2 font-mono text-lg font-semibold tabular-nums text-zinc-100">
              {formatSar(STARTING_CASH)}
            </div>
          </div>
          <div className="iradi-surface rounded-2xl p-4">
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <Warehouse size={16} strokeWidth={1.6} className="text-sky-400" />
              <span>سعة المستودع</span>
            </div>
            <div className="mt-2 font-mono text-lg font-semibold tabular-nums text-zinc-100">
              {formatUnits(OWNED_WAREHOUSE_CAPACITY)}
            </div>
          </div>
        </div>

        <div className="iradi-surface-elevated flex items-center gap-3 rounded-2xl p-4">
          <Clock size={18} strokeWidth={1.6} className="shrink-0 animate-pulse text-[#E2B75B]" />
          <p className="text-xs leading-relaxed text-zinc-300">
            بانتظار إشارة المراقب لبدء الجولة الأولى. فور البدء ستفتح لوحة القرارات والمؤشرات اللحظية.
          </p>
        </div>
      </main>

      <div />
    </div>
  );
}
