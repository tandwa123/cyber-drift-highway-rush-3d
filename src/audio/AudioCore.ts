/**
 * Singleton Web Audio API context owner so music (AudioManager) and SFX/engine (SynthSfx)
 * share a single AudioContext — eliminating dual-context latency and glitches on Android WebView.
 */
let sharedCtx: AudioContext | null = null;
let sharedNoiseBuffer: AudioBuffer | null = null;

export function getSharedAudioContext(): AudioContext | null {
  try {
    if (sharedCtx) return sharedCtx;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    sharedCtx = new AudioCtx();
    return sharedCtx;
  } catch {
    return null;
  }
}

export function resumeSharedAudioContext(): AudioContext | null {
  const ctx = getSharedAudioContext();
  if (!ctx) return null;
  try {
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
  } catch {
    // Ignore autoplay resume errors
  }
  return ctx;
}

export function suspendSharedAudioContext(): void {
  if (!sharedCtx) return;
  try {
    if (sharedCtx.state === 'running') {
      void sharedCtx.suspend().catch(() => {});
    }
  } catch {
    // Ignore suspend errors
  }
}

export function getSharedNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (sharedNoiseBuffer && sharedNoiseBuffer.sampleRate === ctx.sampleRate) {
    return sharedNoiseBuffer;
  }
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * 1.2);
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const channel = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    channel[i] = Math.random() * 2 - 1;
  }
  sharedNoiseBuffer = buffer;
  return buffer;
}

export function closeSharedAudioContext(): void {
  if (!sharedCtx) return;
  try {
    void sharedCtx.close().catch(() => {});
  } catch {
    // Ignore close errors
  }
  sharedCtx = null;
  sharedNoiseBuffer = null;
}
