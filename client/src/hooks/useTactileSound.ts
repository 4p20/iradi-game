import { useCallback } from 'react';
import { useSoundEngine } from '../utils/soundEngine';

export function useTactileSound() {
  const sound = useSoundEngine();

  const playTick = useCallback(() => {
    sound.playCalcClick();
  }, [sound]);

  const playConsensusChime = useCallback(() => {
    sound.playCashRegister();
  }, [sound]);

  const playAlertPulse = useCallback(() => {
    sound.playObjectionPop();
  }, [sound]);

  return {
    ...sound,
    playTick,
    playConsensusChime,
    playAlertPulse,
  };
}
