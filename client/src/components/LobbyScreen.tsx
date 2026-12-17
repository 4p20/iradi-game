import { useEffect, useMemo, useRef, useState } from 'react';
import type React from 'react';
import {
  ALLOWED_ROUND_DURATIONS,
  ALLOWED_TOTAL_ROUNDS,
  DEPARTMENT_ORDER,
  DIFFICULTY_CASH_MAP,
  type DepartmentRole,
  type EventIntensity,
  type RoomDifficulty,
  type RoomGameMode,
  type RoomSettings,
  type RoomStatePayload,
  type RoomVisibility,
} from '@iradi/shared';
import {
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Flame,
  LogOut,
  MessageSquare,
  Play,
  Send,
  Settings,
  Shuffle,
  UserCheck,
  UserX,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { DEPT_META, formatNumeric } from '../lib/format';
import { useSoundEngine } from '../utils/soundEngine';
import type { BoardroomCharacterInput } from './boardroom/BoardroomScene3D';
import { BoardroomViewport } from './boardroom/BoardroomViewport';
import { IradiLogo } from './ui/IradiLogo';
import { SegmentedControl } from './ui/SegmentedControl';
import { ToggleSwitch } from './ui/ToggleSwitch';

interface LobbyScreenProps {
  roomState: RoomStatePayload;
  errorAr: string | null;
  onClaimSeat: (teamId: string, role: DepartmentRole) => void;
  onUpdateSettings: (settings: Partial<RoomSettings>) => void;
  onToggleReady: (ready: boolean) => void;
  onKickPlayer: (targetPlayerId: string) => void;
  onShuffleSeats: () => void;
  onTransferHost: (targetPlayerId: string) => void;
  onSendChat: (text: string) => void;
  onStartGame: () => void;
  onLeave: () => void;
}

const CHAT_QUICK_PHRASES = ['جاهزين؟', 'خلطوا المقاعد!', 'ابدأ الجولة!'];

export function LobbyScreen({
  roomState,
  errorAr,
  onClaimSeat,
  onUpdateSettings,
  onToggleReady,
  onKickPlayer,
  onShuffleSeats,
  onTransferHost,
  onSendChat,
  onStartGame,
  onLeave,
}: LobbyScreenProps) {
  const { muted, toggleMute, playChairPop, playPaperRustle, playGavel, playCalcClick } =
    useSoundEngine();

  const [selectedTeamId, setSelectedTeamId] = useState<string>(
    () => roomState.myTeamId ?? roomState.companies[0]?.teamId ?? 'company-1'
  );
  const [copiedLink, setCopiedLink] = useState(false);
  const [chatInput, setChatInput] = useState('');

  const isHost = roomState.myPlayerId === roomState.hostPlayerId;
  const myPlayer = roomState.players.find((p) => p.playerId === roomState.myPlayerId) ?? null;

  useEffect(() => {
    if (roomState.myTeamId && roomState.companies.some((c) => c.teamId === roomState.myTeamId)) {
      setSelectedTeamId(roomState.myTeamId);
    } else if (!roomState.companies.some((c) => c.teamId === selectedTeamId)) {
      setSelectedTeamId(roomState.companies[0]?.teamId ?? 'company-1');
    }
  }, [roomState.myTeamId, roomState.companies, selectedTeamId]);

  const activeCompany =
    roomState.companies.find((c) => c.teamId === selectedTeamId) ?? roomState.companies[0];

  // Play pop sound when a player occupies a seat in the viewed company
  const prevSeatsRef = useRef<string>('');
  useEffect(() => {
    if (!activeCompany) return;
    const sig = DEPARTMENT_ORDER.map((r) => activeCompany.seats[r].playerId ?? '').join('|');
    if (prevSeatsRef.current && prevSeatsRef.current !== sig) {
      playChairPop();
    }
    prevSeatsRef.current = sig;
  }, [activeCompany, playChairPop]);

  const characters = useMemo<BoardroomCharacterInput[]>(() => {
    if (!activeCompany) return [];
    return DEPARTMENT_ORDER.map((role) => {
      const seat = activeCompany.seats[role];
      return {
        role,
        nickname: seat.nickname ?? undefined,
        connected: Boolean(seat.playerId && seat.connected),
        approved: seat.ready && !seat.isBot,
        state: seat.playerId ? 'IDLE' : 'EMPTY_SEAT',
      };
    });
  }, [activeCompany]);

  const handleCopyInvite = async () => {
    const inviteUrl = `${window.location.origin}/?join=${roomState.roomCode}`;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedLink(true);
      playPaperRustle();
      window.setTimeout(() => setCopiedLink(false), 2400);
    } catch {
      window.prompt('انسخ رابط الدعوة:', inviteUrl);
    }
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed) return;
    playPaperRustle();
    onSendChat(trimmed);
    setChatInput('');
  };

  const allHumanSeatsFilled = roomState.companies.every((c) =>
    DEPARTMENT_ORDER.every((r) => {
      const s = c.seats[r];
      return Boolean(s.playerId && !s.isBot && s.connected);
    })
  );
  const canStartNow =
    isHost && (roomState.settings.fillWithBots || allHumanSeatsFilled) && roomState.players.length >= 1;

  const connectedHumans = roomState.players.filter((p) => p.connected);

  return (
    <div className="desk-blotter flex min-h-[100dvh] flex-col text-[#1C1917]">
      {/* Top Bar */}
      <header className="border-b-2 border-[#1C1917] bg-[#FFFDF7] px-3 py-2.5 sm:px-5">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-3">
            <IradiLogo variant="mark" size="sm" />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-sm font-bold tracking-normal text-[#1C1917]">
                  {roomState.settings.roomName}
                </h1>
                <span
                  dir="ltr"
                  className="rounded-md border border-[#1C1917] bg-[#FEF08A] px-2 py-0.5 font-mono text-xs font-bold text-[#1C1917]"
                >
                  {roomState.roomCode}
                </span>
              </div>
              <p className="font-sans text-[11px] font-bold tracking-normal text-[#57534E]">
                اللاعبون المتصلون:{' '}
                <span dir="ltr" className="font-mono tabular-nums">
                  {connectedHumans.length}/{roomState.settings.companyCount * 4}
                </span>{' '}
                •{' '}
                {roomState.settings.gameMode === 'single_table'
                  ? 'طاولة واحدة'
                  : `تنافس ${formatNumeric(roomState.settings.companyCount)} شركات`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopyInvite}
              className="stamp-press inline-flex items-center gap-1.5 rounded-xl border-2 border-[#1C1917] bg-[#FEF08A] px-3 py-1.5 font-sans text-xs font-bold tracking-normal text-[#1C1917] shadow-[2px_2px_0px_#1C1917]"
            >
              {copiedLink ? <Check size={14} /> : <Copy size={14} />}
              <span>{copiedLink ? 'تم نسخ الرابط!' : 'نسخ رابط الدعوة'}</span>
            </button>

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

            <button
              type="button"
              onClick={() => {
                playPaperRustle();
                onLeave();
              }}
              className="stamp-press inline-flex items-center gap-1 rounded-xl border-2 border-[#1C1917] bg-[#FEE2E2] px-3 py-1.5 font-sans text-xs font-bold tracking-normal text-[#991B1B] shadow-[2px_2px_0px_#1C1917]"
            >
              <LogOut size={14} />
              <span>مغادرة</span>
            </button>
          </div>
        </div>
      </header>

      {/* Compact Live 3D Table */}
      <div className="relative h-[24dvh] min-h-[175px] max-h-[245px] shrink-0">
        <BoardroomViewport mode="gm" characters={characters} className="h-full w-full" />
        <div className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center px-3">
          <div className="paper-card-soft rounded-xl px-3.5 py-1 font-sans text-[11px] font-bold tracking-normal text-[#1C1917]">
            {myPlayer?.role
              ? `مقعدك الحالي: ${DEPT_META[myPlayer.role].titleAr} (${activeCompany?.teamName ?? ''})`
              : 'اضغط على أي مقعد فارغ بالأسفل للجلوس'}
          </div>
        </div>
      </div>

      <div className="oak-lip h-2.5 shrink-0" />

      {/* Gartic Phone 2-Column Lobby Body */}
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-4 px-3 py-4 pb-28 sm:px-5">
        {errorAr ? (
          <div className="rounded-xl border-2 border-[#991B1B] bg-[#FEE2E2] px-3.5 py-2.5 font-sans text-xs font-bold tracking-normal text-[#991B1B]">
            {errorAr}
          </div>
        ) : null}

        <div className="grid gap-4 lg:grid-cols-12">
          {/* Left/Right Primary Column: Company Switcher + Seats + Shuffle + Live Chat */}
          <div className="space-y-4 lg:col-span-7">
            {/* Company Selector in multi-company mode */}
            {roomState.companies.length > 1 ? (
              <div className="flex flex-wrap gap-2">
                {roomState.companies.map((c) => {
                  const selected = c.teamId === selectedTeamId;
                  const humanCount = DEPARTMENT_ORDER.filter(
                    (r) => c.seats[r].playerId && !c.seats[r].isBot
                  ).length;
                  return (
                    <button
                      key={c.teamId}
                      type="button"
                      onClick={() => {
                        playCalcClick();
                        setSelectedTeamId(c.teamId);
                      }}
                      className={`stamp-press rounded-xl border-2 border-[#1C1917] px-3.5 py-2 font-display text-xs font-bold tracking-normal shadow-[2px_2px_0px_#1C1917] ${
                        selected ? 'bg-[#FEF08A] text-[#1C1917]' : 'bg-[#FFFDF7] text-[#57534E]'
                      }`}
                    >
                      {c.teamName}{' '}
                      <span dir="ltr" className="font-mono text-[11px] tabular-nums">
                        ({humanCount}/4)
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : null}

            {/* Interactive Seats Grid + Shuffle */}
            <section className="paper-card rounded-2xl p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-sm font-bold tracking-normal text-[#1C1917]">
                    مقاعد الطاولة ({activeCompany?.teamName ?? 'الشركة'})
                  </h2>
                  <p className="font-sans text-[11px] font-bold tracking-normal text-[#57534E]">
                    اختر إدارة للجلوس فيها؛ المقاعد الشاغرة يشغلها المساعد الذكي عند التفعيل
                  </p>
                </div>

                {isHost && roomState.players.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => {
                      playChairPop();
                      onShuffleSeats();
                    }}
                    className="stamp-press inline-flex items-center gap-1.5 rounded-xl border-2 border-[#1C1917] bg-[#FEF08A] px-3 py-1.5 font-sans text-xs font-bold tracking-normal text-[#1C1917] shadow-[2px_2px_0px_#1C1917]"
                  >
                    <Shuffle size={14} strokeWidth={2.2} />
                    <span>خلط المقاعد عشوائياً</span>
                  </button>
                ) : null}
              </div>

              {activeCompany ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {DEPARTMENT_ORDER.map((role) => {
                    const seat = activeCompany.seats[role];
                    const meta = DEPT_META[role];
                    const isMe = seat.playerId === roomState.myPlayerId;
                    const isOccupiedByHuman = Boolean(seat.playerId && !seat.isBot);
                    const canClaim = !isOccupiedByHuman && !isMe;

                    return (
                      <div
                        key={role}
                        className={`rounded-2xl border-2 border-[#1C1917] p-3.5 transition-colors ${
                          isMe
                            ? 'bg-[#FEF08A]/70 shadow-[3px_3px_0px_#1C1917]'
                            : isOccupiedByHuman
                              ? 'bg-[#FFFDF7] shadow-[2px_2px_0px_#1C1917]'
                              : 'bg-[#FAF5E8] shadow-[2px_2px_0px_#1C1917]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className="h-3.5 w-3.5 shrink-0 rounded-full border-2 border-[#1C1917]"
                              style={{ backgroundColor: meta.accentHex }}
                            />
                            <div>
                              <div className="font-display text-sm font-bold tracking-normal text-[#1C1917]">
                                {meta.titleAr}
                              </div>
                              <div className="font-sans text-[11px] font-medium tracking-normal text-[#57534E]">
                                {meta.subtitleAr}
                              </div>
                            </div>
                          </div>

                          {seat.isHost ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-[#1C1917] bg-[#FEF08A] px-2 py-0.5 font-sans text-[10px] font-bold tracking-normal text-[#78350F]">
                              <Crown size={11} />
                              <span>المضيف</span>
                            </span>
                          ) : null}
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-[#1C1917]/20 pt-2.5">
                          {isOccupiedByHuman ? (
                            <>
                              <div className="flex items-center gap-2">
                                <span className="font-sans text-xs font-extrabold tracking-normal text-[#1C1917]">
                                  {seat.nickname}
                                  {isMe ? ' (أنت)' : ''}
                                </span>
                                {seat.ready || seat.isHost ? (
                                  <span className="inline-flex items-center gap-0.5 rounded-md border border-[#1B5E3A] bg-[#E6F2EC] px-1.5 py-0.5 font-sans text-[10px] font-bold tracking-normal text-[#1B5E3A]">
                                    <CheckCircle2 size={10} />
                                    <span>جاهز</span>
                                  </span>
                                ) : (
                                  <span className="rounded-md border border-[#1C1917]/30 bg-[#FAF5E8] px-1.5 py-0.5 font-sans text-[10px] font-bold tracking-normal text-[#78716C]">
                                    ينتظر
                                  </span>
                                )}
                              </div>

                              {isHost && !isMe && seat.playerId ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      playCalcClick();
                                      onTransferHost(seat.playerId!);
                                    }}
                                    title="نقل إدارة الغرفة لهذا اللاعب"
                                    className="stamp-press inline-flex items-center gap-1 rounded-lg border border-[#1C1917] bg-[#FEF08A] px-2 py-1 font-sans text-[10px] font-bold tracking-normal text-[#1C1917]"
                                  >
                                    <UserCheck size={11} />
                                    <span>ترقية</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onKickPlayer(seat.playerId!)}
                                    title="طرد من الجلسة"
                                    className="stamp-press inline-flex items-center gap-1 rounded-lg border border-[#991B1B] bg-[#FEE2E2] px-2 py-1 font-sans text-[10px] font-bold tracking-normal text-[#991B1B]"
                                  >
                                    <UserX size={11} />
                                    <span>طرد</span>
                                  </button>
                                </div>
                              ) : null}
                            </>
                          ) : seat.isBot ? (
                            <>
                              <div className="inline-flex items-center gap-1.5 font-sans text-xs font-bold tracking-normal text-[#1B5E3A]">
                                <Bot size={14} />
                                <span>مساعد ذكي (تلقائي)</span>
                              </div>
                              {canClaim ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    playChairPop();
                                    onClaimSeat(activeCompany.teamId, role);
                                  }}
                                  className="stamp-press rounded-lg border-2 border-[#1C1917] bg-[#FFFDF7] px-2.5 py-1 font-sans text-[11px] font-bold tracking-normal text-[#1C1917] shadow-[2px_2px_0px_#1C1917] hover:bg-[#FEF08A]"
                                >
                                  اجلس هنا
                                </button>
                              ) : null}
                            </>
                          ) : (
                            <>
                              <span className="font-sans text-xs font-bold tracking-normal text-[#78716C]">
                                مقعد شاغر
                              </span>
                              {canClaim ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    playChairPop();
                                    onClaimSeat(activeCompany.teamId, role);
                                  }}
                                  className="stamp-press rounded-lg border-2 border-[#1C1917] bg-[#1B5E3A] px-3 py-1 font-sans text-[11px] font-bold tracking-normal text-[#FFFDF7] shadow-[2px_2px_0px_#1C1917]"
                                >
                                  احجز المقعد
                                </button>
                              ) : null}
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </section>

            {/* Live Lobby Chat Box */}
            <section className="paper-card rounded-2xl p-4">
              <div className="mb-2.5 flex items-center justify-between border-b border-dashed border-[#1C1917]/20 pb-2">
                <div className="flex items-center gap-2">
                  <MessageSquare size={16} strokeWidth={2.2} className="text-[#8B5A2B]" />
                  <h2 className="font-display text-sm font-bold tracking-normal text-[#1C1917]">
                    دردشة الطاولة
                  </h2>
                </div>
                <div className="flex flex-wrap gap-1">
                  {CHAT_QUICK_PHRASES.map((phrase) => (
                    <button
                      key={phrase}
                      type="button"
                      onClick={() => {
                        playPaperRustle();
                        onSendChat(phrase);
                      }}
                      className="rounded-md border border-[#1C1917] bg-[#FAF5E8] px-2 py-0.5 font-sans text-[10px] font-bold tracking-normal text-[#1C1917] hover:bg-[#FEF08A]"
                    >
                      {phrase}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mb-2.5 max-h-36 space-y-1.5 overflow-y-auto rounded-xl border border-[#1C1917]/20 bg-[#FAF5E8] p-2.5">
                {roomState.chatMessages.length === 0 ? (
                  <p className="py-2 text-center font-sans text-[11px] font-bold tracking-normal text-[#78716C]">
                    لا توجد رسائل بعد — رحّب بفريقك قبل بدء الجولة!
                  </p>
                ) : (
                  roomState.chatMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className="rounded-lg bg-[#FFFDF7] px-2.5 py-1.5 font-sans text-xs tracking-normal text-[#1C1917]"
                    >
                      <span className="font-extrabold text-[#8B5A2B]">{msg.nickname}: </span>
                      <span className="font-medium">{msg.text}</span>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleChatSubmit} className="flex gap-2">
                <input
                  type="text"
                  maxLength={180}
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="اكتب رسالة سريعة لأعضاء الغرفة..."
                  className="w-full rounded-xl border-2 border-[#1C1917] bg-[#FFFDF7] px-3 py-2 font-sans text-xs font-bold tracking-normal text-[#1C1917] placeholder:text-[#78716C] focus:outline-none focus:ring-2 focus:ring-[#B8860B]"
                />
                <button
                  type="submit"
                  className="stamp-press inline-flex shrink-0 items-center gap-1 rounded-xl border-2 border-[#1C1917] bg-[#1B5E3A] px-3.5 py-2 font-sans text-xs font-bold tracking-normal text-[#FFFDF7] shadow-[2px_2px_0px_#1C1917]"
                >
                  <Send size={13} />
                  <span>إرسال</span>
                </button>
              </form>
            </section>
          </div>

          {/* Right/Left Secondary Column: Always-Visible Full Lobby Settings (Gartic Phone Style) */}
          <aside className="paper-card space-y-3.5 rounded-2xl p-4 lg:col-span-5">
            <div className="flex items-center justify-between border-b-2 border-dashed border-[#1C1917]/20 pb-2.5">
              <div className="flex items-center gap-2">
                <Settings size={17} strokeWidth={2.2} className="text-[#8B5A2B]" />
                <h2 className="font-display text-sm font-bold tracking-normal text-[#1C1917]">
                  إعدادات اللوبي والقوانين
                </h2>
              </div>
              <span
                className={`rounded-md border border-[#1C1917] px-2 py-0.5 font-sans text-[10px] font-bold tracking-normal ${
                  isHost ? 'bg-[#FEF08A] text-[#1C1917]' : 'bg-[#FAF5E8] text-[#57534E]'
                }`}
              >
                {isHost ? 'أنت المضيف — قابل للتعديل' : 'للعرض فقط (يديرها المضيف)'}
              </span>
            </div>

            {isHost ? (
              <div className="space-y-3.5">
                {/* Quick Presets */}
                <div className="grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      playCalcClick();
                      onUpdateSettings({
                        gameMode: 'single_table',
                        companyCount: 1,
                        roundDurationMinutes: 4,
                        totalRounds: 6,
                        difficulty: 'balanced',
                        eventIntensity: 'normal',
                      });
                    }}
                    className="stamp-press rounded-lg border-2 border-[#1C1917] bg-[#FAF5E8] px-1.5 py-1.5 font-sans text-[11px] font-bold tracking-normal text-[#1C1917] hover:bg-[#FEF08A]"
                  >
                    كلاسيكي
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playCalcClick();
                      onUpdateSettings({
                        gameMode: 'single_table',
                        companyCount: 1,
                        roundDurationMinutes: 2,
                        totalRounds: 3,
                        difficulty: 'balanced',
                        eventIntensity: 'normal',
                      });
                    }}
                    className="stamp-press rounded-lg border-2 border-[#1C1917] bg-[#FAF5E8] px-1.5 py-1.5 font-sans text-[11px] font-bold tracking-normal text-[#1C1917] hover:bg-[#FEF08A]"
                  >
                    سريع
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playCalcClick();
                      onUpdateSettings({
                        gameMode: 'multi_company',
                        companyCount: 2,
                        roundDurationMinutes: 4,
                        totalRounds: 6,
                        difficulty: 'balanced',
                        eventIntensity: 'normal',
                      });
                    }}
                    className="stamp-press rounded-lg border-2 border-[#1C1917] bg-[#FAF5E8] px-1.5 py-1.5 font-sans text-[11px] font-bold tracking-normal text-[#1C1917] hover:bg-[#FEF08A]"
                  >
                    تنافسي
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playCalcClick();
                      onUpdateSettings({
                        gameMode: 'single_table',
                        companyCount: 1,
                        roundDurationMinutes: 3,
                        totalRounds: 5,
                        difficulty: 'challenge',
                        eventIntensity: 'chaotic',
                      });
                    }}
                    className="stamp-press rounded-lg border-2 border-[#1C1917] bg-[#FAF5E8] px-1.5 py-1.5 font-sans text-[11px] font-bold tracking-normal text-[#1C1917] hover:bg-[#FEF08A]"
                  >
                    فوضى
                  </button>
                </div>

                <div>
                  <span className="mb-1 block font-sans text-[11px] font-bold tracking-normal text-[#57534E]">
                    الظهور في اللوبيات العامة
                  </span>
                  <SegmentedControl<RoomVisibility>
                    value={roomState.settings.visibility}
                    onChange={(v) => onUpdateSettings({ visibility: v })}
                    options={[
                      { value: 'public', label: 'عامة (للجميع)' },
                      { value: 'private', label: 'خاصة (بالرابط فقط)' },
                    ]}
                  />
                </div>

                <div>
                  <span className="mb-1 block font-sans text-[11px] font-bold tracking-normal text-[#57534E]">
                    نمط اللعب
                  </span>
                  <SegmentedControl<RoomGameMode>
                    value={roomState.settings.gameMode}
                    onChange={(v) =>
                      onUpdateSettings({
                        gameMode: v,
                        companyCount:
                          v === 'single_table' ? 1 : Math.max(2, roomState.settings.companyCount),
                      })
                    }
                    options={[
                      { value: 'single_table', label: 'طاولة واحدة (4 مقاعد)' },
                      { value: 'multi_company', label: 'تنافس شركات' },
                    ]}
                  />
                </div>

                {roomState.settings.gameMode === 'multi_company' ? (
                  <div>
                    <span className="mb-1 block font-sans text-[11px] font-bold tracking-normal text-[#57534E]">
                      عدد الشركات المتنافسة
                    </span>
                    <SegmentedControl
                      value={String(roomState.settings.companyCount)}
                      onChange={(v) => onUpdateSettings({ companyCount: Number(v) })}
                      options={[
                        { value: '2', label: 'شركتان' },
                        { value: '3', label: '3 شركات' },
                        { value: '4', label: '4 شركات' },
                      ]}
                    />
                  </div>
                ) : null}

                <ToggleSwitch
                  checked={roomState.settings.fillWithBots}
                  onChange={(v) => onUpdateSettings({ fillWithBots: v })}
                  label="ملء المقاعد الفارغة بالذكاء الاصطناعي"
                  description="عند الإغلاق يلزم جلوس 4 لاعبين حقيقيين بكل شركة"
                />

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <span className="mb-1 block font-sans text-[11px] font-bold tracking-normal text-[#57534E]">
                      مدة الجولة (دقائق)
                    </span>
                    <SegmentedControl
                      value={String(roomState.settings.roundDurationMinutes)}
                      onChange={(v) =>
                        onUpdateSettings({
                          roundDurationMinutes: Number(v) as 2 | 3 | 4 | 6 | 8,
                        })
                      }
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
                      value={String(roomState.settings.totalRounds)}
                      onChange={(v) =>
                        onUpdateSettings({ totalRounds: Number(v) as 3 | 5 | 6 | 8 })
                      }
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
                  <SegmentedControl<RoomDifficulty>
                    value={roomState.settings.difficulty}
                    onChange={(v) => onUpdateSettings({ difficulty: v })}
                    options={[
                      {
                        value: 'easy',
                        label: 'سهل',
                        sublabel: formatNumeric(DIFFICULTY_CASH_MAP.easy),
                      },
                      {
                        value: 'balanced',
                        label: 'متوازن',
                        sublabel: formatNumeric(DIFFICULTY_CASH_MAP.balanced),
                      },
                      {
                        value: 'challenge',
                        label: 'تحدي',
                        sublabel: formatNumeric(DIFFICULTY_CASH_MAP.challenge),
                      },
                    ]}
                  />
                </div>

                <div>
                  <span className="mb-1 block font-sans text-[11px] font-bold tracking-normal text-[#57534E]">
                    الأحداث السوقية العشوائية
                  </span>
                  <SegmentedControl<EventIntensity>
                    value={roomState.settings.eventIntensity ?? 'normal'}
                    onChange={(v) => onUpdateSettings({ eventIntensity: v })}
                    options={[
                      { value: 'calm', label: 'هادئ' },
                      { value: 'normal', label: 'طبيعي' },
                      { value: 'chaotic', label: 'عاصف' },
                    ]}
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-2.5 font-sans text-xs font-bold tracking-normal">
                <div className="flex items-center justify-between rounded-xl border border-[#1C1917]/20 bg-[#FAF5E8] px-3 py-2">
                  <span className="text-[#57534E]">الخصوصية</span>
                  <span>{roomState.settings.visibility === 'public' ? 'جلسة عامة' : 'خاصة بالرابط'}</span>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-[#1C1917]/20 bg-[#FAF5E8] px-3 py-2">
                  <span className="text-[#57534E]">النمط</span>
                  <span>
                    {roomState.settings.gameMode === 'single_table'
                      ? 'طاولة واحدة'
                      : `تنافس ${formatNumeric(roomState.settings.companyCount)} شركات`}
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-[#1C1917]/20 bg-[#FAF5E8] px-3 py-2">
                  <span className="text-[#57534E]">الجولات والوقت</span>
                  <span dir="ltr" className="font-mono tabular-nums">
                    {roomState.settings.totalRounds} × {roomState.settings.roundDurationMinutes} min
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-[#1C1917]/20 bg-[#FAF5E8] px-3 py-2">
                  <span className="text-[#57534E]">رأس المال الافتتاحي</span>
                  <span dir="ltr" className="font-mono tabular-nums">
                    {formatNumeric(DIFFICULTY_CASH_MAP[roomState.settings.difficulty])} SAR
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-[#1C1917]/20 bg-[#FAF5E8] px-3 py-2">
                  <span className="text-[#57534E]">شدة الأحداث السوقية</span>
                  <span className="inline-flex items-center gap-1 text-[#78350F]">
                    <Flame size={13} />
                    {roomState.settings.eventIntensity === 'calm'
                      ? 'هادئ'
                      : roomState.settings.eventIntensity === 'chaotic'
                        ? 'عاصف'
                        : 'طبيعي'}
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-[#1C1917]/20 bg-[#FAF5E8] px-3 py-2">
                  <span className="text-[#57534E]">المقاعد الشاغرة</span>
                  <span>
                    {roomState.settings.fillWithBots ? 'مساعد ذكي تلقائي' : 'لاعبون فقط'}
                  </span>
                </div>
              </div>
            )}
          </aside>
        </div>
      </main>

      {/* Bottom Launch / Ready Dock */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-[#1C1917] bg-[#F3E7CE] px-3 py-3 sm:px-5">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2.5">
          {isHost ? (
            <>
              <div className="font-sans text-xs font-bold tracking-normal text-[#1C1917]">
                {canStartNow
                  ? 'الجميع جاهز — اضغط ابدأ اللعبة لإطلاق الجولة الأولى'
                  : 'أكمل جلوس اللاعبين أو فعّل خيار المساعد الذكي لبدء اللعب'}
              </div>
              <button
                type="button"
                disabled={!canStartNow}
                onClick={() => {
                  playGavel();
                  onStartGame();
                }}
                className="stamp-press inline-flex items-center gap-2 rounded-xl border-2 border-[#1C1917] bg-[#1B5E3A] px-6 py-2.5 font-display text-sm font-bold tracking-normal text-[#FFFDF7] shadow-[3px_3px_0px_#1C1917] hover:bg-[#14472B] disabled:opacity-50"
              >
                <Play size={16} fill="currentColor" />
                <span>ابدأ اللعبة الآن</span>
              </button>
            </>
          ) : (
            <>
              <div className="font-sans text-xs font-bold tracking-normal text-[#57534E]">
                بانتظار صاحب الجلسة لبدء الجولة الأولى...
              </div>
              <button
                type="button"
                onClick={() => {
                  playCalcClick();
                  onToggleReady(!myPlayer?.ready);
                }}
                className={`stamp-press inline-flex items-center gap-2 rounded-xl border-2 border-[#1C1917] px-6 py-2.5 font-display text-sm font-bold tracking-normal shadow-[3px_3px_0px_#1C1917] ${
                  myPlayer?.ready ? 'bg-[#FEF08A] text-[#1C1917]' : 'bg-[#1B5E3A] text-[#FFFDF7]'
                }`}
              >
                <CheckCircle2 size={16} />
                <span>{myPlayer?.ready ? 'أنا جاهز (اضغط للإلغاء)' : 'تأكيد الجاهزية'}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
