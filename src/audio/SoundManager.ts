import { GAME_CONSTANTS } from '../game/constants';

/**
 * Zero-dependency Web Audio API procedural sound synthesizer for BAVA BOUNCE!
 * Produces cheerful marimba/arcade SFX and an optional light coastal groove.
 */
export class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted: boolean = false;
  private bgmTimer: number | null = null;
  private bgmStep: number = 0;
  private isPlayingBgm: boolean = false;

  constructor() {
    try {
      this.muted = localStorage.getItem(GAME_CONSTANTS.STORAGE_MUTED) === 'true';
    } catch {
      this.muted = false;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      localStorage.setItem(GAME_CONSTANTS.STORAGE_MUTED, String(this.muted));
    } catch {
      // Ignore storage failures
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.45, this.ctx.currentTime, 0.03);
    }
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.45;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().then(() => {
        if (this.ctx && this.ctx.state === 'running') {
          try {
            // Silent 1-sample buffer ensures iOS Safari unlocks audio output immediately
            const buf = this.ctx.createBuffer(1, 1, 22050);
            const src = this.ctx.createBufferSource();
            src.buffer = buf;
            src.connect(this.ctx.destination);
            src.start(0);
          } catch {
            // Ignore buffer unlock errors
          }
        }
      });
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume: number = 0.25,
    delay: number = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.02, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playButtonClick(): void {
    this.playTone(540, 720, 0.055, 'sine', 0.12);
  }

  public playTitleChime(): void {
    // Cheerful coastal tropical arpeggio
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 1.01, 0.18, 'triangle', 0.18, idx * 0.075);
    });
  }

  public playStreak(streak: number): void {
    const base = Math.min(880, 440 + streak * 32);
    this.playTone(base, base * 1.25, 0.11, 'triangle', 0.16, 0);
    this.playTone(base * 1.25, base * 1.5, 0.13, 'sine', 0.14, 0.06);
  }

  public playNewBest(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, idx) => {
      this.playTone(n, n, 0.16, 'triangle', 0.18, idx * 0.065);
    });
  }

  public playLanding(isAccurate: boolean = false): void {
    // Soft punchy wooden thud
    this.playTone(155, 72, 0.09, 'triangle', 0.24);
    if (isAccurate) {
      this.playTone(740, 987, 0.12, 'sine', 0.14, 0.04);
    }
  }

  public playBounce(): void {
    this.playTone(230, 520, 0.14, 'sine', 0.24);
    this.playTone(345, 680, 0.1, 'triangle', 0.1, 0.015);
  }

  public playSpring(): void {
    this.playTone(260, 880, 0.26, 'sine', 0.28);
    this.playTone(390, 1180, 0.24, 'triangle', 0.18, 0.04);
    this.playTone(1046, 1318, 0.16, 'sine', 0.14, 0.14);
  }

  public playCrumble(): void {
    this.playTone(210, 75, 0.16, 'sawtooth', 0.12);
    this.playTone(140, 58, 0.18, 'square', 0.08, 0.04);
  }

  public playSlip(): void {
    this.playTone(620, 290, 0.18, 'sine', 0.2);
    this.playTone(320, 540, 0.14, 'sine', 0.15, 0.12);
  }

  public playReward(): void {
    this.playTone(659.25, 659.25, 0.09, 'triangle', 0.18, 0);
    this.playTone(880, 880, 0.11, 'triangle', 0.18, 0.07);
    this.playTone(1174.66, 1174.66, 0.16, 'sine', 0.16, 0.14);
  }

  public playNearMiss(): void {
    this.playTone(440, 780, 0.11, 'triangle', 0.18);
    this.playTone(880, 1046, 0.13, 'sine', 0.16, 0.08);
  }

  public playHazardWarning(): void {
    this.playTone(720, 720, 0.06, 'sine', 0.08);
  }

  public playCollision(): void {
    // Funny cartoon bonk
    this.playTone(340, 95, 0.18, 'sawtooth', 0.24);
    this.playTone(180, 65, 0.24, 'triangle', 0.25, 0.03);
  }

  public playGameOver(): void {
    const notes = [440, 392, 349.23, 261.63];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 0.92, 0.22, 'triangle', 0.2, idx * 0.12);
    });
  }

  public startBgm(): void {
    if (this.isPlayingBgm) return;
    this.isPlayingBgm = true;
    this.bgmStep = 0;

    // Gentle sunny coastal marimba-style groove (very subtle volume)
    const melody = [523.25, 0, 659.25, 783.99, 659.25, 0, 587.33, 523.25, 440, 0, 523.25, 659.25, 587.33, 0, 392, 0];
    const bass = [130.81, 0, 0, 130.81, 164.81, 0, 196, 0, 174.61, 0, 0, 174.61, 196, 0, 146.83, 0];

    this.bgmTimer = window.setInterval(() => {
      if (!this.isPlayingBgm || this.muted) return;
      const step = this.bgmStep % melody.length;
      const m = melody[step];
      const b = bass[step];
      if (m > 0) {
        this.playTone(m, m, 0.13, 'sine', 0.045);
      }
      if (b > 0) {
        this.playTone(b, b * 0.98, 0.18, 'triangle', 0.045);
      }
      this.bgmStep++;
    }, 185);
  }

  public stopBgm(): void {
    this.isPlayingBgm = false;
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }
}
