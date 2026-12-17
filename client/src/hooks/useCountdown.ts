import { useEffect, useState } from 'react';

export interface CountdownState {
  remainingSec: number;
  formatted: string;
  isUrgent: boolean;
}

function computeRemainingSec(phaseEndsAt: number | null, clockOffsetMs: number): number {
  if (!phaseEndsAt) return 0;
  const serverNowApprox = Date.now() + clockOffsetMs;
  return Math.max(0, Math.ceil((phaseEndsAt - serverNowApprox) / 1000));
}

function formatClock(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function useCountdown(
  phaseEndsAt: number | null,
  clockOffsetMs: number
): CountdownState {
  const [remainingSec, setRemainingSec] = useState<number>(() =>
    computeRemainingSec(phaseEndsAt, clockOffsetMs)
  );

  useEffect(() => {
    setRemainingSec(computeRemainingSec(phaseEndsAt, clockOffsetMs));
    if (!phaseEndsAt) return;

    const interval = window.setInterval(() => {
      setRemainingSec(computeRemainingSec(phaseEndsAt, clockOffsetMs));
    }, 250);

    return () => {
      window.clearInterval(interval);
    };
  }, [phaseEndsAt, clockOffsetMs]);

  return {
    remainingSec,
    formatted: formatClock(remainingSec),
    isUrgent: remainingSec > 0 && remainingSec <= 30,
  };
}
