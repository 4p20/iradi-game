import { useEffect, useState } from 'react';
import { JoinScreen } from './components/JoinScreen';
import { PlayerWorkspace } from './components/PlayerWorkspace';
import { GmDashboard } from './components/gm/GmDashboard';
import { useIradiSocket } from './hooks/useIradiSocket';

function getInitialRoute(): 'player' | 'gm' {
  if (typeof window !== 'undefined' && window.location.pathname.startsWith('/gm')) {
    return 'gm';
  }
  return 'player';
}

function getQueryRoomCode(): string {
  if (typeof window === 'undefined') return '';
  const params = new URLSearchParams(window.location.search);
  return params.get('room')?.trim().toUpperCase() ?? '';
}

export function App() {
  const [route, setRoute] = useState<'player' | 'gm'>(getInitialRoute);
  const {
    connected,
    joining,
    joinErrorAr,
    approvalErrorAr,
    sessionInfo,
    roomState,
    draft,
    preview,
    pulsingMetrics,
    joinRoom,
    updateDepartmentDraft,
    toggleApproval,
    switchSoloRole,
    leaveSession,
  } = useIradiSocket();

  useEffect(() => {
    const onPopState = () => {
      setRoute(getInitialRoute());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateTo = (target: 'player' | 'gm') => {
    setRoute(target);
    if (typeof window !== 'undefined') {
      const nextUrl = target === 'gm' ? '/gm' : '/';
      window.history.pushState({}, '', nextUrl);
    }
  };

  if (route === 'gm') {
    return (
      <div className="iradi-canvas">
        <div className="iradi-grain" />
        <div className="relative z-10">
          <GmDashboard onBackToPlayer={() => navigateTo('player')} />
        </div>
      </div>
    );
  }

  return (
    <div className="iradi-canvas">
      <div className="iradi-grain" />
      <div className="relative z-10">
        {roomState && sessionInfo && draft && preview ? (
          <PlayerWorkspace
            roomState={roomState}
            activeRole={sessionInfo.role}
            draft={draft}
            preview={preview}
            approvalErrorAr={approvalErrorAr}
            pulsingMetrics={pulsingMetrics}
            onPatchDepartment={updateDepartmentDraft}
            onToggleApproval={toggleApproval}
            onSwitchSoloRole={switchSoloRole}
            onLeave={leaveSession}
          />
        ) : (
          <JoinScreen
            connected={connected}
            joining={joining}
            errorAr={joinErrorAr}
            initialRoomCode={getQueryRoomCode()}
            onJoin={joinRoom}
            onOpenGm={() => navigateTo('gm')}
          />
        )}
      </div>
    </div>
  );
}

export default App;
