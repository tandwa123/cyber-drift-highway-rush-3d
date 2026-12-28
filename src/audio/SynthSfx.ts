import {
  getSharedAudioContext,
  getSharedNoiseBuffer,
  resumeSharedAudioContext,
} from './AudioCore';

/**
 * Procedural Web Audio API synthesizer for engine RPM, drift screech, nitro burst,
 * coin pickup, near-miss chime, crash impact, and UI clicks.
 * Shares the single AudioCore AudioContext with AudioManager for low-latency mobile audio.
 */
export class SynthSfx {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private driftFilter: BiquadFilterNode | null = null;
  private driftGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private userMuted = false;
  private hiddenMuted = false;
  private volume = 0.85;
  private lastHornTimeMs = -10000;

  constructor() {
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  public unlock(): void {
    try {
      const ctx = this.ensureContext();
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
    } catch {
      // Never throw when audio is blocked
    }
  }

  public setMuted(muted: boolean): void {
    this.userMuted = muted;
    this.applyMasterGain();
  }

  public isMuted(): boolean {
    return this.userMuted;
  }

  public setVolume(volume: number): void {
    this.volume = volume < 0 ? 0 : volume > 1 ? 1 : volume;
    this.applyMasterGain();
  }

  public getVolume(): number {
    return this.volume;
  }

  public updateEngine(speedRatio: number, isDrifting: boolean, isNitro: boolean): void {
    try {
      if (
        !this.ctx ||
        !this.engineOsc ||
        !this.engineSubOsc ||
        !this.engineFilter ||
        !this.engineGain ||
        !this.driftFilter ||
        !this.driftGain
      ) {
        return;
      }
      if (this.ctx.state !== 'running') return;

      const now = this.ctx.currentTime;
      const clampedRatio = speedRatio < 0 ? 0 : speedRatio > 1.5 ? 1.5 : speedRatio;

      if (clampedRatio <= 0.01) {
        this.engineGain.gain.setTargetAtTime(0, now, 0.06);
        this.driftGain.gain.setTargetAtTime(0, now, 0.04);
        return;
      }

      const baseFreq = 58 + clampedRatio * 125 + (isNitro ? 48 : 0);
      this.engineOsc.frequency.setTargetAtTime(baseFreq, now, 0.05);
      this.engineSubOsc.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.05);
      this.engineFilter.frequency.setTargetAtTime(
        340 + clampedRatio * 950 + (isNitro ? 700 : 0),
        now,
        0.06
      );
      this.engineGain.gain.setTargetAtTime(
        0.06 + clampedRatio * 0.05 + (isNitro ? 0.035 : 0),
        now,
        0.06
      );

      const driftLevel = isDrifting && clampedRatio > 0.2 ? 0.075 : 0;
      this.driftFilter.frequency.setTargetAtTime(1250 + clampedRatio * 420, now, 0.05);
      this.driftGain.gain.setTargetAtTime(driftLevel, now, 0.04);
    } catch {
      // Ignore Web Audio runtime errors
    }
  }

  public playCoin(): void {
    try {
      const ctx = this.ensureReadyContext();
      if (!ctx || !this.masterGain) return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1046.5, now);
      osc.frequency.setValueAtTime(1567.98, now + 0.055);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.2);
    } catch {
      // Ignore Web Audio errors
    }
  }

  public playNearMiss(combo = 1): void {
    try {
      const ctx = this.ensureReadyContext();
      if (!ctx || !this.masterGain) return;

      const safeCombo = Math.max(1, Math.min(6, combo));
      const pitch = 1 + (safeCombo - 1) * 0.14;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(580 * pitch, now);
      osc.frequency.exponentialRampToValueAtTime(1180 * pitch, now + 0.13);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.16, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.26);
    } catch {
      // Ignore Web Audio errors
    }
  }

  public playNitroBurst(): void {
    try {
      const ctx = this.ensureReadyContext();
      if (!ctx || !this.masterGain) return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(130, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.26);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.31);

      if (this.noiseBuffer) {
        const noise = ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(400, now);
        filter.frequency.exponentialRampToValueAtTime(2600, now + 0.28);
        filter.Q.value = 1.6;

        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.001, now);
        nGain.gain.linearRampToValueAtTime(0.16, now + 0.03);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

        noise.connect(filter);
        filter.connect(nGain);
        nGain.connect(this.masterGain);
        noise.start(now);
        noise.stop(now + 0.33);
      }
    } catch {
      // Ignore Web Audio errors
    }
  }

  public playCrash(): void {
    try {
      const ctx = this.ensureReadyContext();
      if (!ctx || !this.masterGain) return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.exponentialRampToValueAtTime(26, now + 0.38);

      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.44);

      if (this.noiseBuffer) {
        const noise = ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1400, now);
        filter.frequency.exponentialRampToValueAtTime(180, now + 0.4);

        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.26, now);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

        noise.connect(filter);
        filter.connect(nGain);
        nGain.connect(this.masterGain);
        noise.start(now);
        noise.stop(now + 0.44);
      }
    } catch {
      // Ignore Web Audio errors
    }
  }

  public playClick(): void {
    try {
      const ctx = this.ensureReadyContext();
      if (!ctx || !this.masterGain) return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(680, now);
      osc.frequency.exponentialRampToValueAtTime(920, now + 0.04);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.06);
    } catch {
      // Ignore Web Audio errors
    }
  }

  /**
   * Aerodynamic rush sweep for close-call passes, pitched slightly by combo.
   */
  public playWhoosh(combo = 1): void {
    try {
      const ctx = this.ensureReadyContext();
      if (!ctx || !this.masterGain || !this.noiseBuffer) return;

      const now = ctx.currentTime;
      const safeCombo = combo < 1 ? 1 : combo > 6 ? 6 : combo;
      const pitchBoost = 1 + (safeCombo - 1) * 0.1;

      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 1.8;
      filter.frequency.setValueAtTime(420 * pitchBoost, now);
      filter.frequency.exponentialRampToValueAtTime(2200 * pitchBoost, now + 0.09);
      filter.frequency.exponentialRampToValueAtTime(340, now + 0.27);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      noise.start(now);
      noise.stop(now + 0.29);
    } catch {
      // Ignore Web Audio errors
    }
  }

  /**
   * Subtle realistic dual-tone car horn with built-in cooldown to avoid audio spam.
   */
  public playHorn(): void {
    try {
      const nowMs = performance.now();
      if (nowMs - this.lastHornTimeMs < 1100) return;
      this.lastHornTimeMs = nowMs;

      const ctx = this.ensureReadyContext();
      if (!ctx || !this.masterGain) return;

      const now = ctx.currentTime;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1450, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.02);
      gain.gain.setValueAtTime(0.1, now + 0.15);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);

      const oscA = ctx.createOscillator();
      oscA.type = 'sawtooth';
      oscA.frequency.setValueAtTime(415, now);

      const oscB = ctx.createOscillator();
      oscB.type = 'sawtooth';
      oscB.frequency.setValueAtTime(523.25, now);

      oscA.connect(filter);
      oscB.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      oscA.start(now);
      oscB.start(now);
      oscA.stop(now + 0.24);
      oscB.stop(now + 0.24);
    } catch {
      // Ignore Web Audio errors
    }
  }

  /**
   * Uplifting synth arpeggio chime when collecting Magnet or Shield power-ups.
   */
  public playPowerup(): void {
    try {
      const ctx = this.ensureReadyContext();
      if (!ctx || !this.masterGain) return;

      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      for (let i = 0; i < notes.length; i++) {
        const freq = notes[i]!;
        const t = now + i * 0.045;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);

        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.13, t + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);

        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.15);
      }
    } catch {
      // Ignore Web Audio errors
    }
  }

  /**
   * Energy shield absorption/shatter sweep when saving the car from a crash.
   */
  public playShieldBreak(): void {
    try {
      const ctx = this.ensureReadyContext();
      if (!ctx || !this.masterGain) return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(920, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.32);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.2, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.35);

      if (this.noiseBuffer) {
        const noise = ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.setValueAtTime(1200, now);
        filter.frequency.exponentialRampToValueAtTime(280, now + 0.28);

        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.16, now);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

        noise.connect(filter);
        filter.connect(nGain);
        nGain.connect(this.masterGain);
        noise.start(now);
        noise.stop(now + 0.31);
      }
    } catch {
      // Ignore Web Audio errors
    }
  }

  /**
   * Upward aerodynamic whoosh + bright harmonic launch tone for Jump Ramps.
   */
  public playJump(): void {
    try {
      const ctx = this.ensureReadyContext();
      if (!ctx || !this.masterGain) return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.24);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.16, now + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.32);

      if (this.noiseBuffer) {
        const noise = ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.Q.value = 1.4;
        filter.frequency.setValueAtTime(320, now);
        filter.frequency.exponentialRampToValueAtTime(2400, now + 0.25);

        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.001, now);
        nGain.gain.linearRampToValueAtTime(0.16, now + 0.03);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

        noise.connect(filter);
        filter.connect(nGain);
        nGain.connect(this.masterGain);
        noise.start(now);
        noise.stop(now + 0.29);
      }
    } catch {
      // Ignore Web Audio errors
    }
  }

  /**
   * Crisp race-start countdown beep (bright chord on GO!).
   */
  public playCountdown(isGo: boolean): void {
    try {
      const ctx = this.ensureReadyContext();
      if (!ctx || !this.masterGain) return;

      const now = ctx.currentTime;
      const freqs = isGo ? [523.25, 659.25, 1046.5] : [440];
      const dur = isGo ? 0.34 : 0.16;
      for (let i = 0; i < freqs.length; i++) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = isGo ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freqs[i]!, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(isGo ? 0.14 : 0.16, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + dur + 0.02);
      }
    } catch {
      // Ignore Web Audio errors
    }
  }

  /**
   * Celebratory synthwave arpeggio when clearing a Stage.
   */
  public playStageClear(): void {
    try {
      const ctx = this.ensureReadyContext();
      if (!ctx || !this.masterGain) return;

      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
      for (let i = 0; i < notes.length; i++) {
        const t = now + i * 0.075;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(notes[i]!, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.15, t + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.36);
      }
    } catch {
      // Ignore Web Audio errors
    }
  }

  /**
   * Explosive hyper-boost activation chord for Mega Turbo pickup.
   */
  public playMegaTurbo(): void {
    try {
      const ctx = this.ensureReadyContext();
      if (!ctx || !this.masterGain) return;

      const now = ctx.currentTime;
      const freqs = [220, 440, 880];
      for (let i = 0; i < freqs.length; i++) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freqs[i]!, now);
        osc.frequency.exponentialRampToValueAtTime(freqs[i]! * 2.1, now + 0.36);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.09, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.44);
      }
    } catch {
      // Ignore Web Audio errors
    }
  }

  /**
   * Crunchy rising synth hit for Nitro Takedown / Cyber Ram combat.
   */
  public playTakedown(combo = 1): void {
    try {
      const ctx = this.ensureReadyContext();
      if (!ctx || !this.masterGain) return;

      const safeCombo = Math.max(1, Math.min(6, combo));
      const pitch = 1 + (safeCombo - 1) * 0.1;
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(160 * pitch, now);
      osc.frequency.exponentialRampToValueAtTime(420 * pitch, now + 0.08);
      osc.frequency.exponentialRampToValueAtTime(62, now + 0.28);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.2, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.31);

      // Rising metallic reward ping
      const ping = ctx.createOscillator();
      const pGain = ctx.createGain();
      ping.type = 'triangle';
      ping.frequency.setValueAtTime(523.25 * pitch, now + 0.04);
      ping.frequency.exponentialRampToValueAtTime(1046.5 * pitch, now + 0.19);
      pGain.gain.setValueAtTime(0.001, now + 0.04);
      pGain.gain.linearRampToValueAtTime(0.14, now + 0.06);
      pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      ping.connect(pGain);
      pGain.connect(this.masterGain);
      ping.start(now + 0.04);
      ping.stop(now + 0.26);
    } catch {
      // Ignore Web Audio errors
    }
  }

  /**
   * Satisfying suspension landing thud + bright recharge chime for Jump Ramp landings.
   */
  public playJumpLand(): void {
    try {
      const ctx = this.ensureReadyContext();
      if (!ctx || !this.masterGain) return;

      const now = ctx.currentTime;
      const thud = ctx.createOscillator();
      const tGain = ctx.createGain();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(125, now);
      thud.frequency.exponentialRampToValueAtTime(42, now + 0.18);
      tGain.gain.setValueAtTime(0.22, now);
      tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      thud.connect(tGain);
      tGain.connect(this.masterGain);
      thud.start(now);
      thud.stop(now + 0.21);

      const chime = ctx.createOscillator();
      const cGain = ctx.createGain();
      chime.type = 'triangle';
      chime.frequency.setValueAtTime(659.25, now + 0.04);
      chime.frequency.setValueAtTime(987.77, now + 0.1);
      cGain.gain.setValueAtTime(0.001, now + 0.04);
      cGain.gain.linearRampToValueAtTime(0.13, now + 0.06);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      chime.connect(cGain);
      cGain.connect(this.masterGain);
      chime.start(now + 0.04);
      chime.stop(now + 0.27);
    } catch {
      // Ignore Web Audio errors
    }
  }

  public dispose(): void {
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    try {
      this.engineOsc?.stop();
      this.engineSubOsc?.stop();
      this.masterGain?.disconnect();
    } catch {
      // Ignore dispose errors
    }
    this.ctx = null;
    this.masterGain = null;
  }

  private ensureReadyContext(): AudioContext | null {
    const ctx = this.ensureContext();
    if (!ctx) return null;
    resumeSharedAudioContext();
    return ctx;
  }

  private ensureContext(): AudioContext | null {
    const ctx = getSharedAudioContext();
    if (!ctx) return null;
    if (this.ctx === ctx && this.masterGain) return ctx;

    const masterGain = ctx.createGain();
    masterGain.gain.value = this.userMuted || this.hiddenMuted ? 0 : this.volume;
    masterGain.connect(ctx.destination);

    // Reuse single shared looping white noise buffer
    const buffer = getSharedNoiseBuffer(ctx);

    // Continuous engine hum nodes (gain = 0 when idle)
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 340;
    engineFilter.Q.value = 2.2;

    const engineGain = ctx.createGain();
    engineGain.gain.value = 0;

    const engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 60;

    const engineSubOsc = ctx.createOscillator();
    engineSubOsc.type = 'triangle';
    engineSubOsc.frequency.value = 30;

    engineOsc.connect(engineFilter);
    engineSubOsc.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(masterGain);
    engineOsc.start();
    engineSubOsc.start();

    // Continuous drift tire screech nodes (gain = 0 when not drifting)
    const driftSource = ctx.createBufferSource();
    driftSource.buffer = buffer;
    driftSource.loop = true;

    const driftFilter = ctx.createBiquadFilter();
    driftFilter.type = 'bandpass';
    driftFilter.frequency.value = 1450;
    driftFilter.Q.value = 4.5;

    const driftGain = ctx.createGain();
    driftGain.gain.value = 0;

    driftSource.connect(driftFilter);
    driftFilter.connect(driftGain);
    driftGain.connect(masterGain);
    driftSource.start();

    this.ctx = ctx;
    this.masterGain = masterGain;
    this.noiseBuffer = buffer;
    this.engineOsc = engineOsc;
    this.engineSubOsc = engineSubOsc;
    this.engineFilter = engineFilter;
    this.engineGain = engineGain;
    this.driftFilter = driftFilter;
    this.driftGain = driftGain;

    return ctx;
  }

  private applyMasterGain(): void {
    try {
      if (!this.ctx || !this.masterGain) return;
      const target = this.userMuted || this.hiddenMuted ? 0 : this.volume;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.03);
    } catch {
      // Ignore gain update errors
    }
  }

  private readonly handleVisibilityChange = (): void => {
    this.hiddenMuted = document.hidden;
    this.applyMasterGain();
  };
}
