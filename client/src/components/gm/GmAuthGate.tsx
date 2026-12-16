import { useState } from 'react';
import type React from 'react';
import { ArrowRight, KeyRound, ShieldCheck } from 'lucide-react';
import { IradiLogo } from '../ui/IradiLogo';
import { SegmentedControl } from '../ui/SegmentedControl';

interface GmAuthGateProps {
  connected: boolean;
  busy: boolean;
  errorAr: string | null;
  onCreateRoom: (pin: string, roomCode?: string) => void;
  onAuthRoom: (roomCode: string, pin: string) => void;
  onBackToPlayer: () => void;
}

export function GmAuthGate({
  connected,
  busy,
  errorAr,
  onCreateRoom,
  onAuthRoom,
  onBackToPlayer,
}: GmAuthGateProps) {
  const [mode, setMode] = useState<'create' | 'join'>('create');
  const [roomCode, setRoomCode] = useState('');
  const [pin, setPin] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPin = pin.trim();
    if (cleanPin.length < 3) return;
    if (mode === 'create') {
      onCreateRoom(cleanPin, roomCode.trim() || undefined);
    } else {
      if (!roomCode.trim()) return;
      onAuthRoom(roomCode.trim(), cleanPin);
    }
  };

  return (
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-lg flex-col justify-between px-5 py-8">
      <header className="flex items-center justify-between">
        <IradiLogo variant="full" size="md" />
        <button
          type="button"
          onClick={onBackToPlayer}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#111114] px-3.5 text-xs font-medium text-zinc-300 hover:border-white/20"
        >
          <ArrowRight size={15} strokeWidth={1.6} />
          <span>شاشة اللاعبين</span>
        </button>
      </header>

      <main className="my-8">
        <div className="iradi-surface rounded-2xl p-6">
          <div className="mb-5 flex items-center justify-between border-b border-white/[0.07] pb-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2B75B]/35 bg-[#E2B75B]/10 text-[#E2B75B]">
                <ShieldCheck size={20} strokeWidth={1.6} />
              </div>
              <div>
                <h1 className="text-base font-bold text-zinc-100">لوحة المراقب التنفيذية (GM)</h1>
                <p className="text-[11px] text-zinc-400">
                  شاشة البروجكتر وإدارة الجولات والموجه الاقتصادي
                </p>
              </div>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#18181B] px-2.5 py-1 text-[11px] ${
                connected ? 'text-emerald-300' : 'text-amber-300'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  connected ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              {connected ? 'متصل' : 'جاري الاتصال'}
            </span>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <SegmentedControl
              value={mode}
              onChange={setMode}
              options={[
                { value: 'create', label: 'إنشاء غرفة جديدة' },
                { value: 'join', label: 'فتح غرفة قائمة' },
              ]}
            />

            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-zinc-300">
                {mode === 'create' ? 'رمز الغرفة (اختياري — يولّد تلقائياً)' : 'رمز الغرفة'}
              </span>
              <input
                type="text"
                required={mode === 'join'}
                maxLength={12}
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                placeholder={mode === 'create' ? 'اتركه فارغاً للتوليد التلقائي' : 'مثال: IR4821'}
                dir="ltr"
                className="h-12 w-full rounded-xl border border-white/[0.1] bg-[#09090B] px-3.5 font-mono text-sm font-semibold uppercase tracking-widest text-[#F3D58D] placeholder:text-zinc-600 focus:border-[#E2B75B] focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-zinc-300">
                الرقم السري للمراقب (PIN)
              </span>
              <div className="relative">
                <KeyRound
                  size={16}
                  strokeWidth={1.6}
                  className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-zinc-500"
                />
                <input
                  type="password"
                  required
                  minLength={3}
                  maxLength={12}
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="أدخل 4 إلى 12 خانة"
                  dir="ltr"
                  className="h-12 w-full rounded-xl border border-white/[0.1] bg-[#09090B] pe-3.5 ps-10 font-mono text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-[#E2B75B] focus:outline-none"
                />
              </div>
            </label>

            {errorAr ? (
              <div className="rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-red-300">
                {errorAr}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={!connected || busy || pin.trim().length < 3}
              className="h-12 w-full rounded-xl bg-[#E2B75B] text-sm font-bold text-[#09090B] transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {busy
                ? 'جاري التنفيذ...'
                : mode === 'create'
                  ? 'إنشاء وفتح لوحة البروجكتر'
                  : 'دخول إلى لوحة الغرفة'}
            </button>
          </form>
        </div>
      </main>

      <div className="text-center font-mono text-[11px] text-zinc-500">
        IRADI EXECUTIVE PROJECTOR CONSOLE
      </div>
    </div>
  );
}
