import { useMemo, useState } from 'react';
import type React from 'react';
import {
  ALLOWED_ROUND_DURATIONS,
  ALLOWED_TOTAL_ROUNDS,
  DEPARTMENT_ORDER,
  DIFFICULTY_CASH_MAP,
  type EventIntensity,
  type PublicRoomListing,
  type RoomDifficulty,
  type RoomGameMode,
  type RoomSettings,
  type RoomVisibility,
} from '@iradi/shared';
import {
  ArrowUpLeft,
  Bot,
  Clock,
  Dices,
  Flame,
  Globe,
  KeyRound,
  PlusCircle,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { formatNumeric } from '../lib/format';
import { loadTabNickname, saveTabNickname } from '../lib/tabSession';
import { useSoundEngine } from '../utils/soundEngine';
import type { BoardroomCharacterInput } from './boardroom/BoardroomScene3D';
import { BoardroomViewport } from './boardroom/BoardroomViewport';
import { IradiLogo } from './ui/IradiLogo';
import { SegmentedControl } from './ui/SegmentedControl';
import { ToggleSwitch } from './ui/ToggleSwitch';

interface HomeHubScreenProps {
  connected: boolean;
  busy: boolean;
  errorAr: string | null;
  publicRooms: PublicRoomListing[];
  pendingInviteCode?: string | null;
  onCreateRoom: (nickname: string, settings: RoomSettings) => Promise<boolean>;
  onJoinRoom: (roomCode: string, nickname: string) => Promise<boolean>;
  onQuickPlay: (nickname: string) => Promise<boolean>;
  onClearError: () => void;
}

const RANDOM_NICKNAMES_AR = [
  'تاجر الكراتين',
  'مدير السيولة',
  'سلطان المستودع',
  'خبير الجمارك',
  'محاسب الطوارئ',
  'صقر المبيعات',
  'أمين الخزنة',
  'ملك التوريد',
  'قائد الأسطول',
  'عميد الصفقات',
];

const DIFFICULTY_LABELS: Record<RoomDifficulty, { titleAr: string; subAr: string }> = {
  easy: { titleAr: 'سهل', subAr: '3M' },
  balanced: { titleAr: 'متوازن', subAr: '2M' },
  challenge: { titleAr: 'تحدي', subAr: '1.2M' },
};

const INTENSITY_LABELS: Record<EventIntensity, string> = {
  calm: 'هادئ',
  normal: 'طبيعي',
  chaotic: 'عاصف',
};

interface PresetDef {
  id: string;
  labelAr: string;
  settings: Omit<RoomSettings, 'roomName' | 'visibility'>;
}

const QUICK_PRESETS: PresetDef[] = [
  {
    id: 'classic',
    labelAr: 'كلاسيكي',
    settings: {
      gameMode: 'single_table',
      companyCount: 1,
      fillWithBots: true,
      roundDurationMinutes: 4,
      totalRounds: 6,
      difficulty: 'balanced',
      eventIntensity: 'normal',
    },
  },
  {
    id: 'blitz',
    labelAr: 'سريع',
    settings: {
      gameMode: 'single_table',
      companyCount: 1,
      fillWithBots: true,
      roundDurationMinutes: 2,
      totalRounds: 3,
      difficulty: 'balanced',
      eventIntensity: 'normal',
    },
  },
  {
    id: 'clash',
    labelAr: 'تنافسي',
    settings: {
      gameMode: 'multi_company',
      companyCount: 2,
      fillWithBots: true,
      roundDurationMinutes: 4,
      totalRounds: 6,
      difficulty: 'balanced',
      eventIntensity: 'normal',
    },
  },
  {
    id: 'chaos',
    labelAr: 'فوضى السوق',
    settings: {
      gameMode: 'single_table',
      companyCount: 1,
      fillWithBots: true,
      roundDurationMinutes: 3,
      totalRounds: 5,
      difficulty: 'challenge',
      eventIntensity: 'chaotic',
    },
  },
];

export function HomeHubScreen({
  connected,
  busy,
  errorAr,
  publicRooms,
  pendingInviteCode = null,
  onCreateRoom,
  onJoinRoom,
  onQuickPlay,
  onClearError,
}: HomeHubScreenProps) {
  const { muted, toggleMute, playCalcClick, playPaperRustle, playGavel } = useSoundEngine();

  const [nickname, setNickname] = useState<string>(() => loadTabNickname());
  const [localErrorAr, setLocalErrorAr] = useState<string | null>(null);
  const [roomCodeInput, setRoomCodeInput] = useState<string>(
    () => pendingInviteCode?.toUpperCase() ?? ''
  );

  // Create room settings state
  const [roomName, setRoomName] = useState('طاولة التجار');
  const [visibility, setVisibility] = useState<RoomVisibility>('public');
  const [gameMode, setGameMode] = useState<RoomGameMode>('single_table');
  const [companyCount, setCompanyCount] = useState<number>(2);
  const [fillWithBots, setFillWithBots] = useState<boolean>(true);
  const [roundDurationMinutes, setRoundDurationMinutes] = useState<2 | 3 | 4 | 6 | 8>(4);
  const [totalRounds, setTotalRounds] = useState<3 | 5 | 6 | 8>(6);
  const [difficulty, setDifficulty] = useState<RoomDifficulty>('balanced');
  const [eventIntensity, setEventIntensity] = useState<EventIntensity>('normal');

  const entryCharacters = useMemo<BoardroomCharacterInput[]>(
    () =>
      DEPARTMENT_ORDER.map((role) => ({
        role,
        connected: true,
        approved: false,
        state: 'IDLE',
      })),
    []
  );

  const validateNickname = (): string | null => {
    const clean = nickname.trim();
    if (clean.length < 2) {
      setLocalErrorAr('اكتب اسمك المستعار أولاً (حرفان على الأقل) أو اضغط زر الاسم العشوائي.');
      return null;
    }
    if (clean.length > 16) {
      setLocalErrorAr('الاسم يجب أن لا يتجاوز 16 حرفاً.');
      return null;
    }
    setLocalErrorAr(null);
    onClearError();
    saveTabNickname(clean);
    return clean;
  };

  const handleRollNickname = () => {
    playCalcClick();
    const candidates = RANDOM_NICKNAMES_AR.filter((n) => n !== nickname.trim());
    const chosen =
      candidates[Math.floor(Math.random() * candidates.length)] ?? RANDOM_NICKNAMES_AR[0]!;
    setNickname(chosen);
    saveTabNickname(chosen);
    setLocalErrorAr(null);
    onClearError();
  };

  const handleQuickPlay = async () => {
    const nick = validateNickname();
    if (!nick) return;
    playGavel();
    await onQuickPlay(nick);
  };

  const handleJoinPublicRoom = async (code: string) => {
    const nick = validateNickname();
    if (!nick) return;
    playPaperRustle();
    await onJoinRoom(code, nick);
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const nick = validateNickname();
    if (!nick) return;
    const cleanCode = roomCodeInput.trim().toUpperCase();
    if (cleanCode.length < 4) {
      setLocalErrorAr('أدخل رمز الجلسة المكون من 6 أحرف.');
      return;
    }
    playPaperRustle();
    await onJoinRoom(cleanCode, nick);
  };

  const handleApplyPreset = (preset: PresetDef) => {
    playCalcClick();
    setGameMode(preset.settings.gameMode);
    setCompanyCount(preset.settings.companyCount);
    setFillWithBots(preset.settings.fillWithBots);
    setRoundDurationMinutes(preset.settings.roundDurationMinutes);
    setTotalRounds(preset.settings.totalRounds);
    setDifficulty(preset.settings.difficulty);
    setEventIntensity(preset.settings.eventIntensity);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nick = validateNickname();
    if (!nick) return;
    const cleanRoomName = roomName.trim() || `طاولة ${nick}`;
    playGavel();
    await onCreateRoom(nick, {
      roomName: cleanRoomName,
      visibility,
      gameMode,
      companyCount: gameMode === 'single_table' ? 1 : companyCount,
      fillWithBots,
      roundDurationMinutes,
      totalRounds,
      difficulty,
      eventIntensity,
    });
  };

  const shownError = localErrorAr ?? errorAr;

  return (
    <div className="relative min-h-[100dvh] overflow-x-hidden bg-[#C7BAA4] text-[#1C1917]">
      {/* Live 3D sunlit boardroom scene behind the multiplayer hub */}
      <BoardroomViewport
        mode="gm"
        characters={entryCharacters}
        className="fixed inset-0 h-full w-full"
      />
      <div className="pointer-events-none fixed inset-0 bg-gradient-to-b from-[#ECE4D5]/72 via-[#ECE4D5]/55 to-[#ECE4D5]/88" />

      <div className="relative z-10 mx-auto max-w-6xl px-3 py-4 sm:px-6 sm:py-6">
        {/* Top Bar: Bespoke Logo + Nickname Identity + Quick Play */}
        <header className="manila-folder mb-4 rounded-2xl p-3.5 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <IradiLogo size="md" />

            <div className="flex items-center gap-2">
              <div
                className={`inline-flex items-center gap-1.5 rounded-full border-2 border-[#1C1917] px-3 py-1 font-sans text-xs font-bold tracking-normal ${
                  connected ? 'bg-[#E6F2EC] text-[#1B5E3A]' : 'bg-[#FEF08A] text-[#78350F]'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    connected ? 'bg-[#15803D]' : 'animate-pulse bg-[#B45309]'
                  }`}
                />
                <span>{connected ? 'متصل بالخادم' : 'جاري الاتصال...'}</span>
              </div>

              <button
                type="button"
                onClick={() => {
                  playCalcClick();
                  toggleMute();
                }}
                aria-label={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
                className="paper-card-soft stamp-press flex h-9 w-9 items-center justify-center rounded-xl text-[#1C1917]"
              >
                {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
              </button>
            </div>
          </div>

          {/* Player Name & One-Click Quick Play Bar */}
          <div className="mt-3.5 grid gap-2.5 border-t-2 border-dashed border-[#1C1917]/20 pt-3.5 sm:grid-cols-12 sm:items-end">
            <div className="sm:col-span-7">
              <label className="mb-1 block font-display text-xs font-bold tracking-normal text-[#1C1917]">
                اسمك على طاولة مجلس الإدارة
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={16}
                  value={nickname}
                  onChange={(e) => {
                    setNickname(e.target.value);
                    saveTabNickname(e.target.value);
                    setLocalErrorAr(null);
                  }}
                  placeholder="مثال: سلطان أو أبو فيصل"
                  className="w-full rounded-xl border-2 border-[#1C1917] bg-[#FFFDF7] px-3.5 py-2.5 font-sans text-sm font-bold tracking-normal text-[#1C1917] placeholder:text-[#78716C] focus:outline-none focus:ring-2 focus:ring-[#B8860B]"
                />
                <button
                  type="button"
                  onClick={handleRollNickname}
                  title="اسم عشوائي"
                  className="paper-card-soft stamp-press inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#FEF08A] px-3 py-2.5 font-sans text-xs font-bold tracking-normal text-[#1C1917]"
                >
                  <Dices size={16} strokeWidth={2.2} />
                  <span className="hidden sm:inline">اسم عشوائي</span>
                </button>
              </div>
            </div>

            <div className="sm:col-span-5">
              <button
                type="button"
                disabled={!connected || busy}
                onClick={handleQuickPlay}
                className="stamp-press flex w-full items-center justify-center gap-2 rounded-xl border-2 border-[#1C1917] bg-[#1B5E3A] px-4 py-2.5 font-display text-sm font-bold tracking-normal text-[#FFFDF7] shadow-[3px_3px_0px_#1C1917] hover:bg-[#14472B] disabled:opacity-50"
              >
                <Zap size={17} strokeWidth={2.4} />
                <span>{busy ? 'جاري الدخول...' : 'لعب سريع (أدخلني فوراً)'}</span>
              </button>
            </div>
          </div>

          {shownError ? (
            <div className="mt-3 rounded-xl border-2 border-[#991B1B] bg-[#FEE2E2] px-3 py-2 font-sans text-xs font-bold tracking-normal text-[#991B1B]">
              {shownError}
            </div>
          ) : null}
        </header>

        {/* Invite link callout when arriving from /?join=CODE or /room/CODE */}
        {pendingInviteCode ? (
          <div className="sticky-note mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3">
            <div className="font-sans text-xs font-bold tracking-normal text-[#1C1917]">
              تمت دعوتك للانضمام إلى الجلسة{' '}
              <span dir="ltr" className="font-mono font-bold">
                {pendingInviteCode}
              </span>{' '}
              — اكتب اسمك ثم اضغط دخول!
            </div>
            <button
              type="button"
              disabled={!connected || busy}
              onClick={() => void handleJoinPublicRoom(pendingInviteCode)}
              className="stamp-press rounded-xl border-2 border-[#1C1917] bg-[#1B5E3A] px-4 py-1.5 font-display text-xs font-bold tracking-normal text-[#FFFDF7] shadow-[2px_2px_0px_#1C1917]"
            >
              دخول للجلسة
            </button>
          </div>
        ) : null}

        {/* Gartic Phone Style 2-Column Public Multiplayer Hub */}
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Primary Column: Live Public Lobbies Browser (Always Visible) */}
          <section className="paper-card rounded-2xl p-4 sm:p-5 lg:col-span-7">
            <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 border-b-2 border-dashed border-[#1C1917]/20 pb-3">
              <div className="flex items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#1C1917] bg-[#E6F2EC] text-[#1B5E3A]">
                  <Globe size={18} strokeWidth={2.3} />
                </span>
                <div>
                  <h2 className="font-display text-base font-bold tracking-normal text-[#1C1917]">
                    اللوبيات العامة المفتوحة
                  </h2>
                  <p className="font-sans text-[11px] font-bold tracking-normal text-[#57534E]">
                    اختر أي طاولة للانضمام فوراً أو ادعُ أصدقاءك داخل اللوبي
                  </p>
                </div>
              </div>
              <span className="rounded-lg border-2 border-[#1C1917] bg-[#FAF5E8] px-2.5 py-1 font-sans text-xs font-bold tracking-normal text-[#1C1917]">
                <span dir="ltr" className="font-mono tabular-nums">
                  {formatNumeric(publicRooms.length)}
                </span>{' '}
                جلسات متاحة
              </span>
            </div>

            {publicRooms.length === 0 ? (
              <div className="rounded-2xl border-2 border-dashed border-[#1C1917]/25 bg-[#FAF5E8] px-4 py-10 text-center">
                <Sparkles size={26} className="mx-auto text-[#B8860B]" strokeWidth={2.2} />
                <p className="mt-2 font-display text-sm font-bold tracking-normal text-[#1C1917]">
                  جاري تحميل الطاولات العامة...
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {publicRooms.map((room) => {
                  const full = room.humanCount >= room.maxPlayers;
                  return (
                    <div
                      key={room.roomCode}
                      className="rounded-2xl border-2 border-[#1C1917] bg-[#FAF5E8] p-3.5 shadow-[2px_2px_0px_#1C1917]"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="font-display text-sm font-bold tracking-normal text-[#1C1917]">
                              {room.roomName}
                            </h3>
                            {room.isFeatured ? (
                              <span className="rounded-md border border-[#1C1917] bg-[#FEF08A] px-1.5 py-0.5 font-sans text-[10px] font-bold tracking-normal text-[#1C1917]">
                                طاولة مفتوحة
                              </span>
                            ) : null}
                            <span
                              dir="ltr"
                              className="rounded-md border border-[#1C1917]/40 bg-[#FFFDF7] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#57534E]"
                            >
                              {room.roomCode}
                            </span>
                          </div>
                          <p className="mt-0.5 font-sans text-[11px] font-bold tracking-normal text-[#57534E]">
                            {room.humanCount === 0
                              ? 'متاحة الآن — أول من ينضم يدير الغرفة'
                              : `بقيادة: ${room.hostNickname}`}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={!connected || busy || full}
                          onClick={() => void handleJoinPublicRoom(room.roomCode)}
                          className="stamp-press inline-flex shrink-0 items-center gap-1.5 rounded-xl border-2 border-[#1C1917] bg-[#1B5E3A] px-4 py-2 font-display text-xs font-bold tracking-normal text-[#FFFDF7] shadow-[2px_2px_0px_#1C1917] hover:bg-[#14472B] disabled:opacity-50"
                        >
                          <span>{full ? 'مكتمل' : 'انضم للطاولة'}</span>
                          <ArrowUpLeft size={14} strokeWidth={2.5} />
                        </button>
                      </div>

                      {/* Badges & Seat Occupancy Pips */}
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#1C1917]/15 pt-2.5">
                        <div className="flex flex-wrap items-center gap-1.5 font-sans text-[11px] font-bold tracking-normal">
                          <span className="inline-flex items-center gap-1 rounded-md border border-[#1C1917]/40 bg-[#FFFDF7] px-2 py-0.5 text-[#1C1917]">
                            <Users size={11} />
                            {room.gameMode === 'single_table'
                              ? 'طاولة واحدة'
                              : `${formatNumeric(room.companyCount)} شركات`}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-md border border-[#1C1917]/40 bg-[#FFFDF7] px-2 py-0.5 text-[#1C1917]">
                            <Clock size={11} />
                            <span dir="ltr" className="font-mono tabular-nums">
                              {room.totalRounds}×{room.roundDurationMinutes}m
                            </span>
                          </span>
                          <span className="rounded-md border border-[#1C1917]/40 bg-[#FFFDF7] px-2 py-0.5 text-[#57534E]">
                            {DIFFICULTY_LABELS[room.difficulty].titleAr} (
                            <span dir="ltr" className="font-mono tabular-nums">
                              {DIFFICULTY_LABELS[room.difficulty].subAr}
                            </span>
                            )
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-md border border-[#1C1917]/40 bg-[#FFFDF7] px-2 py-0.5 text-[#78350F]">
                            <Flame size={11} />
                            {INTENSITY_LABELS[room.eventIntensity ?? 'normal']}
                          </span>
                          {room.fillWithBots ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-[#1C1917]/40 bg-[#E6F2EC] px-2 py-0.5 text-[#1B5E3A]">
                              <Bot size={11} />
                              <span>بوتات</span>
                            </span>
                          ) : null}
                        </div>

                        {/* Seat occupancy visual pips */}
                        <div className="flex items-center gap-1">
                          {Array.from({ length: Math.min(8, room.maxPlayers) }).map((_, i) => (
                            <span
                              key={i}
                              className={`h-2.5 w-2.5 rounded-full border border-[#1C1917] ${
                                i < room.humanCount
                                  ? 'bg-[#1B5E3A]'
                                  : room.fillWithBots
                                    ? 'bg-[#FEF08A]'
                                    : 'bg-[#FFFDF7]'
                              }`}
                            />
                          ))}
                          <span
                            dir="ltr"
                            className="mr-1 font-mono text-[11px] font-bold tabular-nums text-[#1C1917]"
                          >
                            {room.humanCount}/{room.maxPlayers}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Secondary Column: Direct Code Entry + Create New Lobby with Presets */}
          <div className="space-y-4 lg:col-span-5">
            {/* Join By Room Code */}
            <form onSubmit={handleJoinByCode} className="paper-card rounded-2xl p-4">
              <div className="mb-2.5 flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl border-2 border-[#1C1917] bg-[#EFF6FF] text-[#1D4ED8]">
                  <KeyRound size={16} strokeWidth={2.2} />
                </span>
                <h2 className="font-display text-sm font-bold tracking-normal text-[#1C1917]">
                  دخول سريع برمز الغرفة
                </h2>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  dir="ltr"
                  maxLength={10}
                  value={roomCodeInput}
                  onChange={(e) => {
                    setRoomCodeInput(e.target.value.toUpperCase());
                    setLocalErrorAr(null);
                  }}
                  placeholder="IR4X9B"
                  className="w-full rounded-xl border-2 border-[#1C1917] bg-[#FFFDF7] px-3 py-2 text-center font-mono text-base font-bold uppercase tracking-[0.16em] text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                />
                <button
                  type="submit"
                  disabled={!connected || busy}
                  className="stamp-press shrink-0 rounded-xl border-2 border-[#1C1917] bg-[#1D4ED8] px-4 py-2 font-display text-xs font-bold tracking-normal text-[#FFFDF7] shadow-[2px_2px_0px_#1C1917] hover:bg-[#1E40AF] disabled:opacity-50"
                >
                  دخول
                </button>
              </div>
            </form>

            {/* Create Custom Lobby Card */}
            <form onSubmit={handleCreateSubmit} className="paper-card space-y-3.5 rounded-2xl p-4">
              <div className="flex items-center justify-between border-b-2 border-dashed border-[#1C1917]/20 pb-2.5">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl border-2 border-[#1C1917] bg-[#FDF6E3] text-[#B8860B]">
                    <PlusCircle size={16} strokeWidth={2.2} />
                  </span>
                  <h2 className="font-display text-sm font-bold tracking-normal text-[#1C1917]">
                    إنشاء لوبي جديد وإعداداته
                  </h2>
                </div>
              </div>

              {/* 4 One-Click Game Presets */}
              <div>
                <span className="mb-1 block font-sans text-[11px] font-bold tracking-normal text-[#57534E]">
                  أنماط جاهزة سريعة
                </span>
                <div className="grid grid-cols-4 gap-1.5">
                  {QUICK_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleApplyPreset(preset)}
                      className="stamp-press rounded-lg border-2 border-[#1C1917] bg-[#FAF5E8] px-1.5 py-1.5 font-sans text-[11px] font-bold tracking-normal text-[#1C1917] hover:bg-[#FEF08A]"
                    >
                      {preset.labelAr}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block font-sans text-xs font-bold tracking-normal text-[#1C1917]">
                  اسم الجلسة
                </label>
                <input
                  type="text"
                  maxLength={36}
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  className="w-full rounded-xl border-2 border-[#1C1917] bg-[#FFFDF7] px-3 py-2 font-sans text-xs font-bold tracking-normal text-[#1C1917] focus:outline-none focus:ring-2 focus:ring-[#B8860B]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <span className="mb-1 block font-sans text-[11px] font-bold tracking-normal text-[#57534E]">
                    الخصوصية
                  </span>
                  <SegmentedControl
                    value={visibility}
                    onChange={(v) => {
                      playCalcClick();
                      setVisibility(v);
                    }}
                    options={[
                      { value: 'public', label: 'عامة' },
                      { value: 'private', label: 'خاصة' },
                    ]}
                  />
                </div>
                <div>
                  <span className="mb-1 block font-sans text-[11px] font-bold tracking-normal text-[#57534E]">
                    النمط
                  </span>
                  <SegmentedControl
                    value={gameMode}
                    onChange={(v) => {
                      playCalcClick();
                      setGameMode(v);
                    }}
                    options={[
                      { value: 'single_table', label: 'طاولة' },
                      { value: 'multi_company', label: 'شركات' },
                    ]}
                  />
                </div>
              </div>

              {gameMode === 'multi_company' ? (
                <div>
                  <span className="mb-1 block font-sans text-[11px] font-bold tracking-normal text-[#57534E]">
                    عدد الشركات المتنافسة
                  </span>
                  <SegmentedControl
                    value={String(companyCount)}
                    onChange={(v) => {
                      playCalcClick();
                      setCompanyCount(Number(v));
                    }}
                    options={[
                      { value: '2', label: 'شركتان (8)' },
                      { value: '3', label: '3 شركات' },
                      { value: '4', label: '4 شركات' },
                    ]}
                  />
                </div>
              ) : null}

              <ToggleSwitch
                checked={fillWithBots}
                onChange={(v) => {
                  playCalcClick();
                  setFillWithBots(v);
                }}
                label="ملء المقاعد الفارغة بذكاء اصطناعي"
                description="يتيح اللعب بأي عدد لاعبين دون انتظار اكتمال الأربعة"
              />

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <span className="mb-1 block font-sans text-[11px] font-bold tracking-normal text-[#57534E]">
                    مدة الجولة (دقائق)
                  </span>
                  <SegmentedControl
                    value={String(roundDurationMinutes)}
                    onChange={(v) => {
                      playCalcClick();
                      setRoundDurationMinutes(Number(v) as 2 | 3 | 4 | 6 | 8);
                    }}
                    options={ALLOWED_ROUND_DURATIONS.map((m) => ({
                      value: String(m),
                      label: String(m),
                    }))}
                  />
                </div>
                <div>
                  <span className="mb-1 block font-sans text-[11px] font-bold tracking-normal text-[#57534E]">
                    عدد الجولات
                  </span>
                  <SegmentedControl
                    value={String(totalRounds)}
                    onChange={(v) => {
                      playCalcClick();
                      setTotalRounds(Number(v) as 3 | 5 | 6 | 8);
                    }}
                    options={ALLOWED_TOTAL_ROUNDS.map((r) => ({
                      value: String(r),
                      label: String(r),
                    }))}
                  />
                </div>
              </div>

              <div>
                <span className="mb-1 block font-sans text-[11px] font-bold tracking-normal text-[#57534E]">
                  رأس المال الافتتاحي
                </span>
                <SegmentedControl
                  value={difficulty}
                  onChange={(v) => {
                    playCalcClick();
                    setDifficulty(v);
                  }}
                  options={[
                    {
                      value: 'easy',
                      label: 'سهل 3M',
                      sublabel: formatNumeric(DIFFICULTY_CASH_MAP.easy),
                    },
                    {
                      value: 'balanced',
                      label: 'متوازن 2M',
                      sublabel: formatNumeric(DIFFICULTY_CASH_MAP.balanced),
                    },
                    {
                      value: 'challenge',
                      label: 'تحدي 1.2M',
                      sublabel: formatNumeric(DIFFICULTY_CASH_MAP.challenge),
                    },
                  ]}
                />
              </div>

              <div>
                <span className="mb-1 block font-sans text-[11px] font-bold tracking-normal text-[#57534E]">
                  شدة الأحداث السوقية العشوائية
                </span>
                <SegmentedControl
                  value={eventIntensity}
                  onChange={(v) => {
                    playCalcClick();
                    setEventIntensity(v);
                  }}
                  options={[
                    { value: 'calm', label: 'هادئ' },
                    { value: 'normal', label: 'طبيعي' },
                    { value: 'chaotic', label: 'عاصف' },
                  ]}
                />
              </div>

              <button
                type="submit"
                disabled={!connected || busy}
                className="stamp-press w-full rounded-xl border-2 border-[#1C1917] bg-[#8B5A2B] px-5 py-3 font-display text-sm font-bold tracking-normal text-[#FFFDF7] shadow-[3px_3px_0px_#1C1917] hover:bg-[#704620] disabled:opacity-50"
              >
                {busy ? 'جاري فتح الطاولة...' : 'إنشاء الجلسة ودخول اللوبي'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
