import { useEffect, useState } from 'react';
import type React from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Cpu,
  FastForward,
  FlaskConical,
  LogOut,
  Maximize2,
  Play,
  QrCode,
  RefreshCw,
  Server,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { type SpawnedSoloInfo, useGmSocket } from '../../hooks/useGmSocket';
import { BottomSheet } from '../ui/BottomSheet';
import { IradiLogo } from '../ui/IradiLogo';
import { BreakingNewsTicker } from './BreakingNewsTicker';
import { FinalDebriefView } from './FinalDebriefView';
import { GmAuthGate } from './GmAuthGate';
import { LeaderboardPanel } from './LeaderboardPanel';
import { ReadinessMatrix } from './ReadinessMatrix';
import { SoloTestOverlay } from './SoloTestOverlay';

interface GmDashboardProps {
  onBackToPlayer: () => void;
}

const PHASE_BADGES: Record<string, string> = {
  LOBBY: 'غرفة الانتظار (LOBBY)',
  PLANNING: 'التخطيط والتفاوض (PLANNING)',
  AI_PROCESSING: 'تسوية الذكاء الاصطناعي...',
  ROUND_RESULTS: 'نتائج الجولة (RESULTS)',
  FINAL_DEBRIEF: 'الحصاد الختامي (DEBRIEF)',
};

export function GmDashboard({ onBackToPlayer }: GmDashboardProps) {
  const {
    connected,
    busy,
    errorAr,
    gmState,
    lastAiTest,
    createRoom,
    authenticate,
    startGame,
    settleRound,
    nextRound,
    updateAiUrl,
    testAiConnection,
    spawnSoloTest,
    logout,
  } = useGmSocket();

  const [aiUrlDraft, setAiUrlDraft] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [soloInfo, setSoloInfo] = useState<SpawnedSoloInfo | null>(null);

  useEffect(() => {
    if (gmState?.aiDirectorUrl !== undefined) {
      setAiUrlDraft(gmState.aiDirectorUrl);
    }
  }, [gmState?.aiDirectorUrl]);

  if (!gmState) {
    return (
      <GmAuthGate
        connected={connected}
        busy={busy}
        errorAr={errorAr}
        onCreateRoom={createRoom}
        onAuthRoom={authenticate}
        onBackToPlayer={onBackToPlayer}
      />
    );
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const joinUrl = `${origin}/?room=${gmState.roomCode}`;

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSaveAiUrl = (e: React.FormEvent) => {
    e.preventDefault();
    updateAiUrl(aiUrlDraft);
  };

  const handleLaunchSoloTest = async () => {
    const info = await spawnSoloTest('فريق الاختبار الفردي');
    if (info) {
      setSoloInfo(info);
    }
  };

  return (
    <div className="mx-auto min-h-[100dvh] w-full max-w-7xl space-y-5 px-4 py-5 sm:px-6 lg:px-8">
      {/* Top Projector Command Header */}
      <header className="iradi-surface flex flex-col gap-4 rounded-2xl p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-4">
          <IradiLogo variant="full" size="md" />

          <div className="h-9 w-px bg-white/[0.08] hidden sm:block" />

          <div>
            <div className="text-[11px] font-medium text-zinc-400">رمز الغرفة للانضمام</div>
            <div className="font-mono text-3xl font-bold tracking-[0.18em] tabular-nums text-[#F3D58D]">
              {gmState.roomCode}
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#18181B] px-3.5 py-2">
            <div className="text-[10px] text-zinc-400">الجولة الحالية</div>
            <div className="font-mono text-lg font-bold tabular-nums text-zinc-100">
              {gmState.round} / {gmState.totalRounds}
            </div>
          </div>

          <span className="rounded-full border border-[#E2B75B]/35 bg-[#E2B75B]/10 px-3 py-1.5 text-xs font-semibold text-[#F3D58D]">
            {PHASE_BADGES[gmState.phase] ?? gmState.phase}
          </span>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2 font-mono text-[11px] tabular-nums text-zinc-400">
            <Server size={14} strokeWidth={1.6} className="text-emerald-400" />
            <span>{gmState.serverStats.activeSockets} متصل</span>
            <span>•</span>
            <span>{gmState.serverStats.heapUsedMb} MB</span>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={handleLaunchSoloTest}
            className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#E2B75B]/45 bg-[#E2B75B]/10 px-3.5 text-xs font-bold text-[#F3D58D] hover:bg-[#E2B75B]/20 disabled:opacity-50"
          >
            <FlaskConical size={16} strokeWidth={1.7} />
            <span>اختبار فردي (4 تبويبات)</span>
          </button>

          {gmState.phase === 'LOBBY' ? (
            <button
              type="button"
              disabled={busy}
              onClick={startGame}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#E2B75B] px-5 text-xs font-bold text-[#09090B] hover:opacity-95 disabled:opacity-50"
            >
              <Play size={16} strokeWidth={1.8} />
              <span>بدء الجولة الأولى</span>
            </button>
          ) : null}

          {gmState.phase === 'PLANNING' ? (
            <button
              type="button"
              disabled={busy}
              onClick={settleRound}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-emerald-500 px-5 text-xs font-bold text-[#09090B] hover:opacity-95 disabled:opacity-50"
            >
              <FastForward size={16} strokeWidth={1.8} />
              <span>إغلاق وتسوية الجولة {gmState.round}</span>
            </button>
          ) : null}

          {gmState.phase === 'AI_PROCESSING' ? (
            <button
              type="button"
              disabled
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#E2B75B]/40 bg-[#18181B] px-5 text-xs font-bold text-[#F3D58D]"
            >
              <RefreshCw size={15} strokeWidth={1.7} className="animate-spin" />
              <span>جاري التحليل...</span>
            </button>
          ) : null}

          {gmState.phase === 'ROUND_RESULTS' ? (
            <button
              type="button"
              disabled={busy}
              onClick={nextRound}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#E2B75B] px-5 text-xs font-bold text-[#09090B] hover:opacity-95 disabled:opacity-50"
            >
              <FastForward size={16} strokeWidth={1.8} />
              <span>
                {gmState.round >= gmState.totalRounds
                  ? 'عرض التقرير الختامي'
                  : `بدء الجولة ${gmState.round + 1}`}
              </span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={onBackToPlayer}
            aria-label="شاشة اللاعبين"
            className="flex h-11 items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#18181B] px-3 text-xs text-zinc-300 hover:border-white/20"
          >
            <ArrowRight size={15} strokeWidth={1.6} />
            <span className="hidden sm:inline">شاشة اللاعبين</span>
          </button>

          <button
            type="button"
            onClick={logout}
            aria-label="إغلاق جلسة المراقب"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.08] bg-[#18181B] text-zinc-400 hover:border-red-500/40 hover:text-red-300"
          >
            <LogOut size={16} strokeWidth={1.6} />
          </button>
        </div>
      </header>

      {/* Breaking News Ticker */}
      <BreakingNewsTicker headlines={gmState.breakingNews} />

      {/* Asymmetric Bento Top Strip: QR Code + Live AI Director Connector */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* QR & Join Card */}
        <section className="iradi-surface flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center lg:col-span-5">
          <div className="flex shrink-0 items-center justify-center rounded-2xl border border-[#E2B75B]/30 bg-[#09090B] p-3">
            <QRCodeSVG
              value={joinUrl}
              size={112}
              bgColor="#09090B"
              fgColor="#F3D58D"
              level="M"
            />
          </div>

          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-zinc-100">
              <QrCode size={16} strokeWidth={1.6} className="text-[#E2B75B]" />
              <span>انضمام اللاعبين السريع</span>
            </div>
            <div
              dir="ltr"
              className="truncate rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2 font-mono text-xs text-zinc-300"
            >
              {joinUrl}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleCopyUrl}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#18181B] px-3 text-xs font-medium text-zinc-200 hover:border-white/25"
              >
                {copiedUrl ? (
                  <>
                    <Check size={14} strokeWidth={1.8} className="text-emerald-400" />
                    <span>تم النسخ</span>
                  </>
                ) : (
                  <>
                    <Copy size={14} strokeWidth={1.6} />
                    <span>نسخ الرابط</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setQrModalOpen(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2B75B]/35 bg-[#E2B75B]/10 px-3 text-xs font-medium text-[#F3D58D]"
              >
                <Maximize2 size={14} strokeWidth={1.6} />
                <span>تكبير للبروجكتر</span>
              </button>
            </div>
          </div>
        </section>

        {/* Live AI Director Connector Card */}
        <section className="iradi-surface flex flex-col justify-between gap-3 rounded-2xl p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Cpu size={18} strokeWidth={1.6} className="text-[#E2B75B]" />
              <h2 className="text-sm font-bold text-zinc-100">
                الموجه الاقتصادي المحلي (Colab Ollama AI_DIRECTOR_URL)
              </h2>
            </div>

            <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-[#09090B] px-3 py-1 text-[11px]">
              <span
                className={`h-2 w-2 rounded-full ${
                  gmState.aiStatus.connected ? 'bg-emerald-400' : 'bg-[#E2B75B]'
                }`}
              />
              <span className="font-medium text-zinc-200">
                {gmState.aiStatus.connected ? 'Colab متصل' : 'وضع Fallback التلقائي'}
              </span>
              {gmState.aiStatus.lastLatencyMs !== null ? (
                <span className="font-mono text-zinc-500">
                  {gmState.aiStatus.lastLatencyMs}ms
                </span>
              ) : null}
            </div>
          </div>

          <form onSubmit={handleSaveAiUrl} className="flex flex-col gap-2 sm:flex-row">
            <input
              type="url"
              dir="ltr"
              value={aiUrlDraft}
              onChange={(e) => setAiUrlDraft(e.target.value)}
              placeholder="https://xxxx-xxxx.trycloudflare.com"
              className="h-11 flex-1 rounded-xl border border-white/[0.1] bg-[#09090B] px-3.5 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-[#E2B75B] focus:outline-none"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={busy}
                className="h-11 rounded-xl border border-white/[0.12] bg-[#18181B] px-4 text-xs font-semibold text-zinc-100 hover:border-white/25 disabled:opacity-50"
              >
                حفظ الرابط
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={testAiConnection}
                className="h-11 rounded-xl bg-[#E2B75B] px-4 text-xs font-bold text-[#09090B] hover:opacity-95 disabled:opacity-50"
              >
                فحص الاتصال
              </button>
            </div>
          </form>

          <p className="text-xs text-zinc-400">
            {lastAiTest?.messageAr ?? gmState.aiStatus.messageAr}
          </p>
        </section>
      </div>

      {errorAr ? (
        <div className="rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs font-medium text-red-300">
          {errorAr}
        </div>
      ) : null}

      {/* Main Projector Body */}
      {gmState.phase === 'FINAL_DEBRIEF' ? (
        <FinalDebriefView
          leaderboard={gmState.leaderboard}
          awards={gmState.departmentAwards}
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <div className="xl:col-span-8">
            <ReadinessMatrix teams={gmState.teams} />
          </div>
          <div className="xl:col-span-4">
            <LeaderboardPanel
              leaderboard={gmState.leaderboard}
              awards={gmState.departmentAwards}
            />
          </div>
        </div>
      )}

      {/* Fullscreen Projector QR Modal */}
      <BottomSheet
        open={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        title={`امسح للانضمام — الغرفة ${gmState.roomCode}`}
        subtitle="موجه لشاشة العرض (واضح حتى مسافة 15 متراً)"
      >
        <div className="flex flex-col items-center py-4 text-center">
          <div className="rounded-3xl border border-[#E2B75B]/45 bg-[#09090B] p-6">
            <QRCodeSVG
              value={joinUrl}
              size={280}
              bgColor="#09090B"
              fgColor="#F3D58D"
              level="M"
            />
          </div>
          <div className="mt-5 font-mono text-4xl font-bold tracking-[0.22em] text-[#F3D58D]">
            {gmState.roomCode}
          </div>
          <div dir="ltr" className="mt-2 font-mono text-xs text-zinc-400">
            {joinUrl}
          </div>
        </div>
      </BottomSheet>

      {/* Embedded 4-Tab Solo Test Overlay */}
      {soloInfo ? (
        <SoloTestOverlay
          soloInfo={soloInfo}
          gmPhase={gmState.phase}
          gmBusy={busy}
          onStartGame={startGame}
          onSettleRound={settleRound}
          onNextRound={nextRound}
          onClose={() => setSoloInfo(null)}
        />
      ) : null}
    </div>
  );
}
