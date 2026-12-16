let audioCtx: AudioContext | null = null;
let mutedState = false;

try {
  const saved = window.localStorage.getItem('vistula_ledger_muted');
  if (saved === 'true') {
    mutedState = true;
  }
} catch {
  // Ignore storage restrictions
}

function getContext(): AudioContext | null {
  if (mutedState || typeof window === 'undefined') {
    return null;
  }
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    return null;
  }
  if (!audioCtx) {
    try {
      audioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const channel = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    channel[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

export function setMuted(muted: boolean): void {
  mutedState = muted;
  try {
    window.localStorage.setItem('vistula_ledger_muted', String(muted));
  } catch {
    // Ignore storage restrictions
  }
}

export function isMuted(): boolean {
  return mutedState;
}

export function playPaperRustle(): void {
  const ctx = getContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const duration = 0.16;
    const noise = ctx.createBufferSource();
    noise.buffer = createNoiseBuffer(ctx, duration);

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.setValueAtTime(1750, now);
    bandpass.frequency.exponentialRampToValueAtTime(980, now + duration);
    bandpass.Q.setValueAtTime(1.4, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.045, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    noise.connect(bandpass);
    bandpass.connect(gain);
    gain.connect(ctx.destination);

    noise.start(now);
    noise.stop(now + duration);
  } catch {
    // Ignore audio synthesis errors
  }
}

export function playTypewriterTick(): void {
  const ctx = getContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1250 + Math.random() * 220, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.025);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.04, now);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.03);

    const clickNoise = ctx.createBufferSource();
    clickNoise.buffer = createNoiseBuffer(ctx, 0.02);
    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.setValueAtTime(2400, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.02, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.02);

    clickNoise.connect(highpass);
    highpass.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    clickNoise.start(now);
    clickNoise.stop(now + 0.02);
  } catch {
    // Ignore audio synthesis errors
  }
}

export function playWaxSealStamp(): void {
  const ctx = getContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;

    const thud = ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(155, now);
    thud.frequency.exponentialRampToValueAtTime(48, now + 0.14);

    const thudGain = ctx.createGain();
    thudGain.gain.setValueAtTime(0.11, now);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    thud.connect(thudGain);
    thudGain.connect(ctx.destination);
    thud.start(now);
    thud.stop(now + 0.17);

    const pressNoise = ctx.createBufferSource();
    pressNoise.buffer = createNoiseBuffer(ctx, 0.08);
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(620, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.035, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);

    pressNoise.connect(lowpass);
    lowpass.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    pressNoise.start(now);
    pressNoise.stop(now + 0.08);
  } catch {
    // Ignore audio synthesis errors
  }
}

export function playTurnBell(): void {
  const ctx = getContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const partials = [
      { freq: 528, gain: 0.055, decay: 0.75 },
      { freq: 1056, gain: 0.024, decay: 0.45 },
      { freq: 1588, gain: 0.012, decay: 0.3 },
    ];

    for (const partial of partials) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(partial.freq, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(partial.gain, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + partial.decay);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + partial.decay + 0.02);
    }
  } catch {
    // Ignore audio synthesis errors
  }
}
