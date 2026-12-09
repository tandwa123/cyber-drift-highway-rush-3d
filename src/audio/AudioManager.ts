// Driving 120 BPM 16-step synthwave progression (A minor -> F -> G -> E minor)
const BASS_PROGRESSION = [
  110.0, 110.0, 110.0, 110.0, 110.0, 110.0, 110.0, 110.0,
  87.31, 87.31, 87.31, 87.31, 87.31, 87.31, 87.31, 87.31,
  98.0, 98.0, 98.0, 98.0, 98.0, 98.0, 98.0, 98.0,
  82.41, 82.41, 82.41, 82.41, 98.0, 98.0, 98.0, 98.0,
] as const;

const ARP_PROGRESSION = [
  440.0, 523.25, 659.25, 523.25, 440.0, 523.25, 659.25, 880.0,
  349.23, 440.0, 523.25, 440.0, 349.23, 440.0, 523.25, 698.46,
  392.0, 493.88, 587.33, 493.88, 392.0, 493.88, 587.33, 783.99,
  329.63, 392.0, 493.88, 392.0, 392.0, 493.88, 587.33, 783.99,
] as const;

const STEP_SECONDS = 0.125; // 120 BPM 16th-note grid

/**
 * Lightweight procedural Web Audio API Synthwave music loop with independent
 * volume control and automatic mute/pause when app goes to background.
 */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private timerId: number | null = null;
  private stepIndex = 0;
  private nextNoteTime = 0;
  private playing = false;
  private musicVolume = 0.55;
  private muted = false;
  private hiddenMuted = false;

  constructor() {
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  public setMusicVolume(volume: number): void {
    this.musicVolume = volume < 0 ? 0 : volume > 1 ? 1 : volume;
    this.applyGain();
  }

  public getMusicVolume(): number {
    return this.musicVolume;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyGain();
  }

  public startMusic(): void {
    try {
      const ctx = this.ensureContext();
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      if (this.playing) return;

      this.playing = true;
      this.nextNoteTime = ctx.currentTime + 0.05;
      this.timerId = window.setInterval(this.scheduleTick, 50);
      this.applyGain();
    } catch {
      // Never throw if AudioContext is blocked
    }
  }

  public stopMusic(): void {
    this.playing = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    try {
      if (this.ctx && this.musicGain) {
        this.musicGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
      }
    } catch {
      // Ignore gain fade errors
    }
  }

  public dispose(): void {
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.stopMusic();
    try {
      if (this.ctx) {
        void this.ctx.close().catch(() => {});
      }
    } catch {
      // Ignore dispose errors
    }
    this.ctx = null;
    this.musicGain = null;
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    const musicGain = ctx.createGain();
    musicGain.gain.value = this.muted || this.hiddenMuted ? 0 : this.musicVolume * 0.45;
    musicGain.connect(ctx.destination);

    this.ctx = ctx;
    this.musicGain = musicGain;
    return ctx;
  }

  private readonly scheduleTick = (): void => {
    if (!this.playing || !this.ctx || !this.musicGain) return;
    if (this.ctx.state !== 'running') return;
    if (this.muted || this.hiddenMuted || this.musicVolume <= 0.001) {
      this.nextNoteTime = this.ctx.currentTime + 0.05;
      return;
    }

    const lookahead = this.ctx.currentTime + 0.16;
    while (this.nextNoteTime < lookahead) {
      this.triggerStep(this.stepIndex, this.nextNoteTime);
      this.nextNoteTime += STEP_SECONDS;
      this.stepIndex = (this.stepIndex + 1) % BASS_PROGRESSION.length;
    }
  };

  private triggerStep(step: number, time: number): void {
    if (!this.ctx || !this.musicGain) return;

    // Punchy driving 8th-note synthwave bassline
    if (step % 2 === 0) {
      const bassFreq = BASS_PROGRESSION[step] ?? 110;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(bassFreq, time);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(620, time);
      filter.frequency.exponentialRampToValueAtTime(190, time + 0.18);

      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(0.24, time + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.22);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      osc.start(time);
      osc.stop(time + 0.23);
    }

    // Crisp 16th-note synth arp melody
    const arpFreq = ARP_PROGRESSION[step] ?? 440;
    const arpOsc = this.ctx.createOscillator();
    const arpGain = this.ctx.createGain();

    arpOsc.type = 'triangle';
    arpOsc.frequency.setValueAtTime(arpFreq, time);

    arpGain.gain.setValueAtTime(0.001, time);
    arpGain.gain.linearRampToValueAtTime(0.09, time + 0.01);
    arpGain.gain.exponentialRampToValueAtTime(0.001, time + 0.11);

    arpOsc.connect(arpGain);
    arpGain.connect(this.musicGain);
    arpOsc.start(time);
    arpOsc.stop(time + 0.12);

    // Subtle synthetic kick on quarter beats
    if (step % 4 === 0) {
      const kickOsc = this.ctx.createOscillator();
      const kickGain = this.ctx.createGain();
      kickOsc.type = 'sine';
      kickOsc.frequency.setValueAtTime(128, time);
      kickOsc.frequency.exponentialRampToValueAtTime(42, time + 0.09);

      kickGain.gain.setValueAtTime(0.001, time);
      kickGain.gain.linearRampToValueAtTime(0.28, time + 0.006);
      kickGain.gain.exponentialRampToValueAtTime(0.001, time + 0.11);

      kickOsc.connect(kickGain);
      kickGain.connect(this.musicGain);
      kickOsc.start(time);
      kickOsc.stop(time + 0.12);
    }
  }

  private applyGain(): void {
    try {
      if (!this.ctx || !this.musicGain) return;
      const target = this.muted || this.hiddenMuted ? 0 : this.musicVolume * 0.45;
      this.musicGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.04);
    } catch {
      // Ignore gain update errors
    }
  }

  private readonly handleVisibilityChange = (): void => {
    this.hiddenMuted = document.hidden;
    this.applyGain();
    if (!document.hidden && this.playing && this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  };
}
