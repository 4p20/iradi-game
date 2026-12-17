import { useEffect, useState } from 'react';

const MUTE_KEY = 'iradi_sound_muted_v1';

type MuteListener = (muted: boolean) => void;

class FoleySoundEngine {
  private ctx: AudioContext | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;
  private muted: boolean;
  private listeners = new Set<MuteListener>();
  private lastCalcClickAt = 0;
  private unlockBound = false;

  constructor() {
    this.muted = this.readInitialMuted();
    this.bindGlobalUnlock();
  }

  private readInitialMuted(): boolean {
    try {
      return typeof localStorage !== 'undefined' && localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      return false;
    }
  }

  private bindGlobalUnlock(): void {
    if (this.unlockBound || typeof window === 'undefined') return;
    this.unlockBound = true;
    const unlock = () => {
      if (this.muted) return;
      const ctx = this.ensureContext();
      if (ctx && ctx.state === 'suspended') {
        void ctx.resume();
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.buildNoiseBuffers(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private buildNoiseBuffers(ctx: AudioContext): void {
    const length = Math.floor(ctx.sampleRate * 0.8);

    const white = ctx.createBuffer(1, length, ctx.sampleRate);
    const whiteData = white.getChannelData(0);
    for (let i = 0; i < length; i++) {
      whiteData[i] = Math.random() * 2 - 1;
    }
    this.whiteNoiseBuffer = white;

    const pink = ctx.createBuffer(1, length, ctx.sampleRate);
    const pinkData = pink.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      pinkData[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
    this.pinkNoiseBuffer = pink;
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(next: boolean): void {
    this.muted = next;
    try {
      localStorage.setItem(MUTE_KEY, next ? '1' : '0');
    } catch {
      // ignore storage errors
    }
    for (const listener of this.listeners) {
      listener(this.muted);
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  subscribe(listener: MuteListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Filtered pink/white noise burst simulating crisp paper flipping. */
  playPaperRustle(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.pinkNoiseBuffer) return;
    try {
      const t = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.pinkNoiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1600, t);
      filter.frequency.exponentialRampToValueAtTime(3400, t + 0.09);
      filter.frequency.exponentialRampToValueAtTime(1100, t + 0.18);
      filter.Q.value = 1.4;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(t, Math.random() * 0.2, 0.2);
    } catch {
      // ignore restricted device audio error
    }
  }

  /** Short scratch micro-sound for scribbling / drafting. */
  playPenScratch(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.whiteNoiseBuffer) return;
    try {
      const t = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.whiteNoiseBuffer;

      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(2800, t);
      hp.frequency.linearRampToValueAtTime(4200, t + 0.05);
      hp.Q.value = 3.2;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.045, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);

      src.connect(hp);
      hp.connect(gain);
      gain.connect(ctx.destination);
      src.start(t, Math.random() * 0.25, 0.07);
    } catch {
      // ignore
    }
  }

  /** Soft mechanical calculator key click on slider ticks. */
  playCalcClick(): void {
    const now = performance.now();
    if (now - this.lastCalcClickAt < 28) return;
    this.lastCalcClickAt = now;

    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1450, t);
      osc.frequency.exponentialRampToValueAtTime(480, t + 0.018);

      gain.gain.setValueAtTime(0.036, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.022);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.024);
    } catch {
      // ignore
    }
  }

  /** Deep punchy wooden thud (85Hz pitch-drop + wood-box bandpass noise burst + cup rattle). */
  playTableSlam(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const t = ctx.currentTime;

      // Low woody thump
      const thump = ctx.createOscillator();
      const thumpGain = ctx.createGain();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(98, t);
      thump.frequency.exponentialRampToValueAtTime(36, t + 0.14);

      thumpGain.gain.setValueAtTime(0.32, t);
      thumpGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);

      thump.connect(thumpGain);
      thumpGain.connect(ctx.destination);
      thump.start(t);
      thump.stop(t + 0.24);

      // Wood box transient slap
      if (this.pinkNoiseBuffer) {
        const slap = ctx.createBufferSource();
        slap.buffer = this.pinkNoiseBuffer;

        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(260, t);
        bp.Q.value = 1.8;

        const slapGain = ctx.createGain();
        slapGain.gain.setValueAtTime(0.28, t);
        slapGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);

        slap.connect(bp);
        bp.connect(slapGain);
        slapGain.connect(ctx.destination);
        slap.start(t, 0, 0.14);
      }

      // Tiny ceramic mug clink 55ms later
      const clink = ctx.createOscillator();
      const clinkGain = ctx.createGain();
      clink.type = 'sine';
      clink.frequency.setValueAtTime(2350, t + 0.055);
      clinkGain.gain.setValueAtTime(0.03, t + 0.055);
      clinkGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      clink.connect(clinkGain);
      clinkGain.connect(ctx.destination);
      clink.start(t + 0.055);
      clink.stop(t + 0.15);
    } catch {
      // ignore
    }
  }

  /** Heavy two-part "KA-THUNK" mechanical office rubber stamp sound. */
  playRubberStamp(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const t = ctx.currentTime;

      // Part 1: "KA-" mechanical spring snap
      const snap = ctx.createOscillator();
      const snapGain = ctx.createGain();
      snap.type = 'square';
      snap.frequency.setValueAtTime(420, t);
      snap.frequency.exponentialRampToValueAtTime(160, t + 0.035);
      snapGain.gain.setValueAtTime(0.06, t);
      snapGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
      snap.connect(snapGain);
      snapGain.connect(ctx.destination);
      snap.start(t);
      snap.stop(t + 0.045);

      // Part 2: "-THUNK" heavy rubber-on-paper impact
      const t2 = t + 0.055;
      const thunk = ctx.createOscillator();
      const thunkGain = ctx.createGain();
      thunk.type = 'triangle';
      thunk.frequency.setValueAtTime(155, t2);
      thunk.frequency.exponentialRampToValueAtTime(52, t2 + 0.09);
      thunkGain.gain.setValueAtTime(0.24, t2);
      thunkGain.gain.exponentialRampToValueAtTime(0.0001, t2 + 0.12);
      thunk.connect(thunkGain);
      thunkGain.connect(ctx.destination);
      thunk.start(t2);
      thunk.stop(t2 + 0.13);

      if (this.whiteNoiseBuffer) {
        const inkPress = ctx.createBufferSource();
        inkPress.buffer = this.whiteNoiseBuffer;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(950, t2);
        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.11, t2);
        nGain.gain.exponentialRampToValueAtTime(0.0001, t2 + 0.065);
        inkPress.connect(lp);
        lp.connect(nGain);
        nGain.connect(ctx.destination);
        inkPress.start(t2, 0, 0.07);
      }
    } catch {
      // ignore
    }
  }

  /** Crisp comedic courtroom pop tone for "اعترض!" emote. */
  playObjectionPop(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340, t);
      osc.frequency.exponentialRampToValueAtTime(780, t + 0.065);
      osc.frequency.setValueAtTime(920, t + 0.075);

      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.23);
    } catch {
      // ignore
    }
  }

  /** Quick 3-tap finger/pencil desk knock for "استعجلوا" emote. */
  playHurryTap(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const offsets = [0, 0.085, 0.17];
      offsets.forEach((offset, idx) => {
        const t = ctx.currentTime + offset;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(420 + idx * 55, t);
        osc.frequency.exponentialRampToValueAtTime(190, t + 0.035);
        gain.gain.setValueAtTime(0.09, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.05);
      });
    } catch {
      // ignore
    }
  }

  /** Warm metallic cash-register chime on positive net profit or 4/4 approval. */
  playCashRegister(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const t = ctx.currentTime;
      // Mechanical drawer latch click
      const click = ctx.createOscillator();
      const clickGain = ctx.createGain();
      click.type = 'square';
      click.frequency.setValueAtTime(700, t);
      click.frequency.exponentialRampToValueAtTime(220, t + 0.03);
      clickGain.gain.setValueAtTime(0.04, t);
      clickGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
      click.connect(clickGain);
      clickGain.connect(ctx.destination);
      click.start(t);
      click.stop(t + 0.04);

      // Bell chime notes
      const notes = [1046.5, 1318.51, 1567.98, 2093.0];
      notes.forEach((freq, idx) => {
        const nt = t + 0.04 + idx * 0.055;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, nt);
        gain.gain.setValueAtTime(0.0001, nt);
        gain.gain.linearRampToValueAtTime(0.06, nt + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, nt + 0.52);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(nt);
        osc.stop(nt + 0.55);
      });
    } catch {
      // ignore
    }
  }

  /** Heavy wooden courtroom gavel double-knock on round start or crisis. */
  playGavel(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      [0, 0.175].forEach((offset, idx) => {
        const t = ctx.currentTime + offset;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(idx === 0 ? 220 : 205, t);
        osc.frequency.exponentialRampToValueAtTime(68, t + 0.09);

        gain.gain.setValueAtTime(0.22, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.16);

        if (this.pinkNoiseBuffer) {
          const knock = ctx.createBufferSource();
          knock.buffer = this.pinkNoiseBuffer;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(720, t);
          bp.Q.value = 2.6;
          const nGain = ctx.createGain();
          nGain.gain.setValueAtTime(0.18, t);
          nGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
          knock.connect(bp);
          bp.connect(nGain);
          nGain.connect(ctx.destination);
          knock.start(t, 0, 0.08);
        }
      });
    } catch {
      // ignore
    }
  }

  /** Cartoon spring pop when a character drops into an empty chair. */
  playChairPop(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(190, t);
      osc.frequency.exponentialRampToValueAtTime(520, t + 0.09);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.12);
    } catch {
      // ignore
    }
  }
}

export const soundEngine = new FoleySoundEngine();

export function useSoundEngine() {
  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());

  useEffect(() => {
    return soundEngine.subscribe(setMuted);
  }, []);

  return {
    muted,
    toggleMute: () => soundEngine.toggleMute(),
    playPaperRustle: () => soundEngine.playPaperRustle(),
    playPenScratch: () => soundEngine.playPenScratch(),
    playCalcClick: () => soundEngine.playCalcClick(),
    playTableSlam: () => soundEngine.playTableSlam(),
    playRubberStamp: () => soundEngine.playRubberStamp(),
    playObjectionPop: () => soundEngine.playObjectionPop(),
    playHurryTap: () => soundEngine.playHurryTap(),
    playCashRegister: () => soundEngine.playCashRegister(),
    playGavel: () => soundEngine.playGavel(),
    playChairPop: () => soundEngine.playChairPop(),
  };
}
