import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { HomeHubScreen } from './components/HomeHubScreen';
import { LobbyScreen } from './components/LobbyScreen';
import { PlayerWorkspace } from './components/PlayerWorkspace';
import { useIradiSocket } from './hooks/useIradiSocket';
import { loadTabNickname } from './lib/tabSession';

function parseInviteRoomCodeFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const { pathname, search } = window.location;

  // Redirect any legacy /gm route cleanly to /
  if (pathname === '/gm' || pathname.startsWith('/gm/')) {
    window.history.replaceState({}, '', '/');
    return null;
  }

  const roomMatch = /^\/room\/([A-Za-z0-9_-]{4,12})\/?$/.exec(pathname);
  if (roomMatch?.[1]) {
    return roomMatch[1].toUpperCase();
  }

  const params = new URLSearchParams(search);
  const queryCode = params.get('join') ?? params.get('room');
  return queryCode ? queryCode.trim().toUpperCase() : null;
}

export function App() {
  const {
    connected,
    busy,
    errorAr,
    approvalErrorAr,
    publicRooms,
    roomState,
    draft,
    preview,
    clockOffsetMs,
    pulsingMetrics,
    lastEmote,
    writingRole,
    notice,
    clearError,
    createRoom,
    joinRoom,
    quickPlay,
    claimSeat,
    updateSettings,
    toggleReady,
    kickPlayer,
    shuffleSeats,
    transferHost,
    sendChatMessage,
    startGame,
    playAgain,
    leaveRoom,
    updateDepartmentDraft,
    toggleApproval,
    sendEmote,
  } = useIradiSocket();

  const [pendingInviteCode, setPendingInviteCode] = useState<string | null>(() =>
    parseInviteRoomCodeFromUrl()
  );
  const inviteAutoJoinedRef = useRef(false);

  // Sync URL cleanly to /room/:code when inside a room and / when back at Hub
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (roomState) {
      const targetPath = `/room/${roomState.roomCode}`;
      if (window.location.pathname !== targetPath) {
        window.history.replaceState({}, '', targetPath);
      }
      setPendingInviteCode(null);
    } else if (!pendingInviteCode && window.location.pathname !== '/') {
      window.history.replaceState({}, '', '/');
    }
  }, [roomState, pendingInviteCode]);

  // If tab already has a saved nickname and opened a direct invite URL, auto-join once connected
  useEffect(() => {
    if (!connected || roomState || !pendingInviteCode || inviteAutoJoinedRef.current) return;
    const savedNick = loadTabNickname().trim();
    if (savedNick.length >= 2) {
      inviteAutoJoinedRef.current = true;
      void joinRoom(pendingInviteCode, savedNick);
    }
  }, [connected, roomState, pendingInviteCode, joinRoom]);

  const handleLeaveToHome = () => {
    setPendingInviteCode(null);
    inviteAutoJoinedRef.current = false;
    leaveRoom();
    if (typeof window !== 'undefined') {
      window.history.replaceState({}, '', '/');
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#ECE4D5] text-[#1C1917]">
      {/* Global Sticky-Note Room Notice Toast (Host migration, Joins, Leaves) */}
      <div className="pointer-events-none fixed inset-x-0 top-3 z-50 flex justify-center px-4">
        <AnimatePresence>
          {notice ? (
            <motion.div
              key={notice.id}
              initial={{ y: -20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -16, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              className="sticky-note rounded-xl px-4 py-2 font-sans text-xs font-bold tracking-normal text-[#1C1917]"
            >
              {notice.messageAr}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      {!roomState ? (
        <HomeHubScreen
          connected={connected}
          busy={busy}
          errorAr={errorAr}
          publicRooms={publicRooms}
          pendingInviteCode={pendingInviteCode}
          onCreateRoom={createRoom}
          onJoinRoom={joinRoom}
          onQuickPlay={quickPlay}
          onClearError={clearError}
        />
      ) : roomState.phase === 'LOBBY' ? (
        <LobbyScreen
          roomState={roomState}
          errorAr={errorAr}
          onClaimSeat={claimSeat}
          onUpdateSettings={updateSettings}
          onToggleReady={toggleReady}
          onKickPlayer={kickPlayer}
          onShuffleSeats={shuffleSeats}
          onTransferHost={transferHost}
          onSendChat={sendChatMessage}
          onStartGame={startGame}
          onLeave={handleLeaveToHome}
        />
      ) : roomState.team && draft && preview && roomState.myRole ? (
        <PlayerWorkspace
          roomState={roomState}
          activeRole={roomState.myRole}
          draft={draft}
          preview={preview}
          clockOffsetMs={clockOffsetMs}
          approvalErrorAr={approvalErrorAr}
          pulsingMetrics={pulsingMetrics}
          lastEmote={lastEmote}
          writingRole={writingRole}
          onPatchDepartment={updateDepartmentDraft}
          onToggleApproval={toggleApproval}
          onToggleReady={toggleReady}
          onPlayAgain={playAgain}
          onSendEmote={sendEmote}
          onLeave={handleLeaveToHome}
        />
      ) : (
        <div className="desk-blotter flex min-h-[100dvh] items-center justify-center px-6 text-center">
          <div className="paper-card max-w-sm rounded-2xl p-6">
            <p className="font-display text-sm font-bold tracking-normal text-[#1C1917]">
              جاري مزامنة بيانات طاولتك...
            </p>
            <button
              type="button"
              onClick={handleLeaveToHome}
              className="stamp-press mt-4 h-10 rounded-xl border-2 border-[#1C1917] bg-[#FEF08A] px-4 font-sans text-xs font-bold tracking-normal text-[#1C1917]"
            >
              عودة للرئيسية
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
