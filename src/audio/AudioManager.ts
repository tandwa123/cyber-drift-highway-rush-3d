import type { ZoneId } from '../config/zones';
import { getSharedAudioContext, resumeSharedAudioContext } from './AudioCore';

// Driving 16-step synthwave progression (A minor -> F -> G -> E minor)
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

const BOSS_BASS_OVERRIDE = [
  110.0, 110.0, 130.81, 110.0, 110.0, 110.0, 146.83, 130.81,
  87.31, 87.31, 103.83, 87.31, 87.31, 87.31, 116.54, 103.83,
  98.0, 98.0, 116.54, 98.0, 98.0, 98.0, 130.81, 116.54,
  82.41, 82.41, 98.0, 82.41, 98.0, 110.0, 123.47, 130.81,
] as const;

interface ZoneMusicMood {
  bpm: number;
  bassCutoff: number;
  arpLevel: number;
  kickLevel: number;
  doubleKick: boolean;
  bossBass: boolean;
}

const ZONE_MOODS: Record<ZoneId | string, ZoneMusicMood> = {
  night_city: {
    bpm: 120,
    bassCutoff: 620,
    arpLevel: 0.09,
    kickLevel: 0.28,
    doubleKick: false,
    bossBass: false,
  },
  rainy_highway: {
    bpm: 114,
    bassCutoff: 460,
    arpLevel: 0.075,
    kickLevel: 0.24,
    doubleKick: false,
    bossBass: false,
  },
  neon_tunnel: {
    bpm: 128,
    bassCutoff: 780,
    arpLevel: 0.11,
    kickLevel: 0.31,
    doubleKick: false,
    bossBass: false,
  },
  sunset_bridge: {
    bpm: 118,
    bassCutoff: 580,
    arpLevel: 0.1,
    kickLevel: 0.25,
    doubleKick: false,
    bossBass: false,
  },
  cyber_boss: {
    bpm: 134,
    bassCutoff: 960,
    arpLevel: 0.12,
    kickLevel: 0.34,
    doubleKick: true,
    bossBass: true,
  },
};

/**
 * Lightweight procedural Web Audio API Synthwave music loop sharing the single AudioCore context,
 * with zone-reactive tempo/intensity, pause ducking, and auto-mute on backgrounding.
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
  private pausedDuck = false;
  private hiddenMuted = false;
  private currentMood: ZoneMusicMood = ZONE_MOODS.night_city!;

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

  public setPausedDuck(ducked: boolean): void {
    this.pausedDuck = ducked;
    this.applyGain();
  }

  public setZoneMood(zoneId: string): void {
    this.currentMood = ZONE_MOODS[zoneId] ?? ZONE_MOODS.night_city!;
  }

  public startMusic(): void {
    try {
      const ctx = this.ensureContext();
      if (!ctx) return;
      resumeSharedAudioContext();
      if (this.playing) return;

      this.playing = true;
      this.nextNoteTime = ctx.currentTime + 0.05;
      this.timerId = window.setInterval(this.scheduleTick, 45);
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
    this.musicGain?.disconnect();
    this.musicGain = null;
    this.ctx = null;
  }

  private ensureContext(): AudioContext | null {
    const ctx = getSharedAudioContext();
    if (!ctx) return null;
    if (this.ctx === ctx && this.musicGain) return ctx;

    const musicGain = ctx.createGain();
    musicGain.gain.value = this.targetGain();
    musicGain.connect(ctx.destination);

    this.ctx = ctx;
    this.musicGain = musicGain;
    return ctx;
  }

  private targetGain(): number {
    if (this.muted || this.hiddenMuted) return 0;
    const duckFactor = this.pausedDuck ? 0.35 : 1.0;
    return this.musicVolume * 0.45 * duckFactor;
  }

  private readonly scheduleTick = (): void => {
    if (!this.playing || !this.ctx || !this.musicGain) return;
    if (this.ctx.state !== 'running') return;
    if (this.muted || this.hiddenMuted || this.musicVolume <= 0.001) {
      this.nextNoteTime = this.ctx.currentTime + 0.05;
      return;
    }

    const stepSeconds = 15 / this.currentMood.bpm; // 16th-note grid for current zone BPM
    const lookahead = this.ctx.currentTime + 0.16;
    while (this.nextNoteTime < lookahead) {
      this.triggerStep(this.stepIndex, this.nextNoteTime);
      this.nextNoteTime += stepSeconds;
      this.stepIndex = (this.stepIndex + 1) % BASS_PROGRESSION.length;
    }
  };

  private triggerStep(step: number, time: number): void {
    if (!this.ctx || !this.musicGain) return;
    const mood = this.currentMood;

    // Punchy driving synthwave bassline
    if (step % 2 === 0 || mood.bossBass) {
      const sourceArr = mood.bossBass ? BOSS_BASS_OVERRIDE : BASS_PROGRESSION;
      const bassFreq = sourceArr[step] ?? 110;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(bassFreq, time);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(mood.bassCutoff, time);
      filter.frequency.exponentialRampToValueAtTime(190, time + 0.16);

      const peak = mood.bossBass && step % 2 === 1 ? 0.15 : 0.24;
      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(peak, time + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.19);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      osc.start(time);
      osc.stop(time + 0.2);
    }

    // Crisp 16th-note synth arp melody
    const arpFreq = ARP_PROGRESSION[step] ?? 440;
    const arpOsc = this.ctx.createOscillator();
    const arpGain = this.ctx.createGain();

    arpOsc.type = 'triangle';
    arpOsc.frequency.setValueAtTime(arpFreq, time);

    arpGain.gain.setValueAtTime(0.001, time);
    arpGain.gain.linearRampToValueAtTime(mood.arpLevel, time + 0.01);
    arpGain.gain.exponentialRampToValueAtTime(0.001, time + 0.1);

    arpOsc.connect(arpGain);
    arpGain.connect(this.musicGain);
    arpOsc.start(time);
    arpOsc.stop(time + 0.11);

    // Synthetic kick (extra syncopated kick during Cyber Boss chase)
    if (step % 4 === 0 || (mood.doubleKick && step % 8 === 6)) {
      const kickOsc = this.ctx.createOscillator();
      const kickGain = this.ctx.createGain();
      kickOsc.type = 'sine';
      kickOsc.frequency.setValueAtTime(132, time);
      kickOsc.frequency.exponentialRampToValueAtTime(42, time + 0.09);

      kickGain.gain.setValueAtTime(0.001, time);
      kickGain.gain.linearRampToValueAtTime(mood.kickLevel, time + 0.006);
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
      this.musicGain.gain.setTargetAtTime(this.targetGain(), this.ctx.currentTime, 0.05);
    } catch {
      // Ignore gain update errors
    }
  }

  private readonly handleVisibilityChange = (): void => {
    this.hiddenMuted = document.hidden;
    this.applyGain();
    if (!document.hidden && this.playing) {
      resumeSharedAudioContext();
    }
  };
}
