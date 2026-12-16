import { useState } from 'react';
import type React from 'react';
import { DEPARTMENT_ORDER, type DepartmentRole } from '@iradi/shared';
import {
  ArrowUpLeft,
  Building2,
  Landmark,
  PackageCheck,
  ShieldCheck,
  TrendingUp,
  Truck,
} from 'lucide-react';
import { DEPT_META } from '../lib/format';
import { IradiLogo } from './ui/IradiLogo';

interface JoinScreenProps {
  connected: boolean;
  joining: boolean;
  errorAr: string | null;
  initialRoomCode?: string;
  onJoin: (params: {
    roomCode: string;
    teamId: string;
    teamName: string;
    role: DepartmentRole;
  }) => void;
  onOpenGm: () => void;
}

const ROLE_ICONS: Record<DepartmentRole, typeof Landmark> = {
  finance: Landmark,
  supplyChain: Truck,
  salesMarketing: TrendingUp,
  procurement: PackageCheck,
};

export function JoinScreen({
  connected,
  joining,
  errorAr,
  initialRoomCode = '',
  onJoin,
  onOpenGm,
}: JoinScreenProps) {
  const [roomCode, setRoomCode] = useState(initialRoomCode.toUpperCase());
  const [teamName, setTeamName] = useState('');
  const [selectedRole, setSelectedRole] = useState<DepartmentRole>('finance');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanRoom = roomCode.trim().toUpperCase();
    const cleanName = teamName.trim();
    if (!cleanRoom || !cleanName) return;
    const teamId = cleanName
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9\u0600-\u06FF_-]/g, '')
      .slice(0, 28) || `team-${Date.now()}`;

    onJoin({
      roomCode: cleanRoom,
      teamId,
      teamName: cleanName,
      role: selectedRole,
    });
  };

  return (
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-2xl flex-col justify-between px-4 py-6 sm:px-6 sm:py-10">
      <header className="flex items-center justify-between">
        <IradiLogo variant="full" size="md" />
        <button
          type="button"
          onClick={onOpenGm}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-white/[0.08] bg-[#111114] px-3.5 text-xs font-medium text-zinc-300 transition-colors hover:border-[#E2B75B]/40 hover:text-[#F3D58D]"
        >
          <ShieldCheck size={16} strokeWidth={1.6} className="text-[#E2B75B]" />
          <span>لوحة المراقب</span>
        </button>
      </header>

      <main className="my-6 space-y-5">
        <section className="iradi-surface rounded-2xl p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3 border-b border-white/[0.07] pb-4">
            <div>
              <h1 className="text-lg font-bold text-zinc-100 sm:text-xl">
                محاكي سلاسل الإمداد والأداء المالي
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                أدر منشأتك التجارية عبر 6 جولات مالية بالتنسيق اللحظي بين الإدارات الأربع.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#18181B] px-2.5 py-1">
              <span
                className={`h-2 w-2 rounded-full ${
                  connected ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              <span className="text-[11px] font-medium text-zinc-300">
                {connected ? 'متصل' : 'جاري الاتصال'}
              </span>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-zinc-300">رمز الغرفة</span>
                <input
                  type="text"
                  required
                  maxLength={12}
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                  placeholder="مثال: IR4821"
                  dir="ltr"
                  className="h-12 w-full rounded-xl border border-white/[0.1] bg-[#09090B] px-3.5 font-mono text-sm font-semibold uppercase tracking-widest text-[#F3D58D] placeholder:text-zinc-600 focus:border-[#E2B75B] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-zinc-300">
                  اسم الشركة / الفريق
                </span>
                <div className="relative">
                  <Building2
                    size={17}
                    strokeWidth={1.6}
                    className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-zinc-500"
                  />
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="مثال: شركة النخبة للتوريد"
                    className="h-12 w-full rounded-xl border border-white/[0.1] bg-[#09090B] pe-3.5 ps-10 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-[#E2B75B] focus:outline-none"
                  />
                </div>
              </label>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-300">اختر منصبك التنفيذي</span>
                <span className="text-[11px] text-zinc-500">مقعد واحد لكل إدارة بالفريق</span>
              </div>

              {/* Asymmetric Bento Role Selector */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                {DEPARTMENT_ORDER.map((role, index) => {
                  const meta = DEPT_META[role];
                  const Icon = ROLE_ICONS[role];
                  const active = selectedRole === role;
                  const colSpan = index === 0 || index === 3 ? 'sm:col-span-7' : 'sm:col-span-5';

                  return (
                    <button
                      key={role}
                      type="button"
                      onClick={() => setSelectedRole(role)}
                      className={`${colSpan} flex min-h-[78px] flex-col justify-between rounded-xl border p-3.5 text-start transition-all ${
                        active
                          ? 'border-[#E2B75B]/70 bg-[#18181B] shadow-[inset_0_1px_0_rgba(226,183,91,0.18)]'
                          : 'border-white/[0.08] bg-[#09090B]/70 hover:border-white/[0.16]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
                          <span className="text-xs font-bold text-zinc-100">{meta.titleAr}</span>
                        </div>
                        <Icon
                          size={18}
                          strokeWidth={1.6}
                          className={active ? 'text-[#E2B75B]' : 'text-zinc-500'}
                        />
                      </div>
                      <p className="mt-1.5 text-[11px] leading-snug text-zinc-400">
                        {meta.subtitleAr}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {errorAr ? (
              <div className="rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-red-300">
                {errorAr}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={!connected || joining || !roomCode.trim() || !teamName.trim()}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#E2B75B] px-5 text-sm font-bold text-[#09090B] transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <span>{joining ? 'جاري الدخول...' : 'دخول إلى غرفة العمليات'}</span>
              <ArrowUpLeft size={18} strokeWidth={1.8} />
            </button>
          </form>
        </section>
      </main>

      <footer className="flex items-center justify-between border-t border-white/[0.07] pt-4 text-[11px] text-zinc-500">
        <span>رأس المال الافتتاحي: 2,000,000 ر.س</span>
        <span className="font-mono tabular-nums">IRADI S&OP v1.0</span>
      </footer>
    </div>
  );
}
