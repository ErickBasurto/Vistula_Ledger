export type MusicStyle = 'nocturne' | 'chiptune' | 'archive' | 'off';

export interface AudioSettings {
  muted: boolean;
  masterVolume: number;
  sfxVolume: number;
  musicVolume: number;
  musicStyle: MusicStyle;
  musicPlaying: boolean;
}

const STORAGE_KEY = 'vistula_ledger_audio_v2';
const LEGACY_MUTE_KEY = 'vistula_ledger_muted';
const CROSSFADE_SEC = 0.45;

const DEFAULT_SETTINGS: AudioSettings = {
  muted: false,
  masterVolume: 0.75,
  sfxVolume: 0.85,
  musicVolume: 0.45,
  musicStyle: 'nocturne',
  musicPlaying: true,
};

const VALID_STYLES: ReadonlySet<MusicStyle> = new Set([
  'nocturne',
  'chiptune',
  'archive',
  'off',
]);

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function isMusicStyle(value: unknown): value is MusicStyle {
  return typeof value === 'string' && VALID_STYLES.has(value as MusicStyle);
}

function loadInitialSettings(): AudioSettings {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_SETTINGS };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Record<keyof AudioSettings, unknown>>;
      return {
        muted: typeof parsed.muted === 'boolean' ? parsed.muted : DEFAULT_SETTINGS.muted,
        masterVolume:
          typeof parsed.masterVolume === 'number'
            ? clamp01(parsed.masterVolume)
            : DEFAULT_SETTINGS.masterVolume,
        sfxVolume:
          typeof parsed.sfxVolume === 'number'
            ? clamp01(parsed.sfxVolume)
            : DEFAULT_SETTINGS.sfxVolume,
        musicVolume:
          typeof parsed.musicVolume === 'number'
            ? clamp01(parsed.musicVolume)
            : DEFAULT_SETTINGS.musicVolume,
        musicStyle: isMusicStyle(parsed.musicStyle)
          ? parsed.musicStyle
          : DEFAULT_SETTINGS.musicStyle,
        musicPlaying:
          typeof parsed.musicPlaying === 'boolean'
            ? parsed.musicPlaying
            : DEFAULT_SETTINGS.musicPlaying,
      };
    }

    const legacyMuted = window.localStorage.getItem(LEGACY_MUTE_KEY);
    if (legacyMuted === 'true') {
      return { ...DEFAULT_SETTINGS, muted: true };
    }
  } catch {
    // Ignore storage restrictions
  }
  return { ...DEFAULT_SETTINGS };
}

let settings: AudioSettings = Object.freeze(loadInitialSettings());
const subscribers = new Set<(next: AudioSettings) => void>();

function persistSettings(next: AudioSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.localStorage.setItem(LEGACY_MUTE_KEY, String(next.muted));
  } catch {
    // Ignore storage restrictions
  }
}

function updateSettings(patch: Partial<AudioSettings>): void {
  const next: AudioSettings = Object.freeze({
    ...settings,
    ...patch,
  });

  if (
    next.muted === settings.muted &&
    next.masterVolume === settings.masterVolume &&
    next.sfxVolume === settings.sfxVolume &&
    next.musicVolume === settings.musicVolume &&
    next.musicStyle === settings.musicStyle &&
    next.musicPlaying === settings.musicPlaying
  ) {
    return;
  }

  settings = next;
  persistSettings(next);
  applyBusGains();
  syncMusicEngine();

  for (const listener of subscribers) {
    try {
      listener(next);
    } catch {
      // Ignore subscriber errors
    }
  }
}

// ============================================================================
// Web Audio Master Graph: [sfxGain, musicGain] -> masterGain -> compressor -> dest
// ============================================================================

interface AudioGraph {
  ctx: AudioContext;
  sfxGain: GainNode;
  musicGain: GainNode;
  masterGain: GainNode;
  compressor: DynamicsCompressorNode;
}

let graph: AudioGraph | null = null;
let audioUnlocked = false;
let unlockListenersAttached = false;
const testSequenceTimeouts = new Set<number>();

function computeMasterGainValue(): number {
  if (settings.muted || settings.masterVolume <= 0.001) return 0;
  return Math.pow(settings.masterVolume, 1.15) * 1.18;
}

function computeSfxGainValue(): number {
  if (settings.sfxVolume <= 0.001) return 0;
  return Math.pow(settings.sfxVolume, 1.2) * 1.15;
}

function computeMusicGainValue(): number {
  if (settings.musicVolume <= 0.001) return 0;
  return Math.pow(settings.musicVolume, 1.25) * 0.95;
}

function ensureAudioGraph(): AudioGraph | null {
  if (typeof window === 'undefined') return null;
  if (graph) return graph;

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  try {
    const ctx = new AudioCtx();
    const sfxGain = ctx.createGain();
    const musicGain = ctx.createGain();
    const masterGain = ctx.createGain();
    const compressor = ctx.createDynamicsCompressor();

    compressor.threshold.setValueAtTime(-10, ctx.currentTime);
    compressor.knee.setValueAtTime(12, ctx.currentTime);
    compressor.ratio.setValueAtTime(4, ctx.currentTime);
    compressor.attack.setValueAtTime(0.005, ctx.currentTime);
    compressor.release.setValueAtTime(0.14, ctx.currentTime);

    sfxGain.gain.setValueAtTime(computeSfxGainValue(), ctx.currentTime);
    musicGain.gain.setValueAtTime(computeMusicGainValue(), ctx.currentTime);
    masterGain.gain.setValueAtTime(computeMasterGainValue(), ctx.currentTime);

    sfxGain.connect(masterGain);
    musicGain.connect(masterGain);
    masterGain.connect(compressor);
    compressor.connect(ctx.destination);

    graph = { ctx, sfxGain, musicGain, masterGain, compressor };
    return graph;
  } catch {
    return null;
  }
}

function applyBusGains(): void {
  if (!graph) return;
  try {
    const now = graph.ctx.currentTime;
    graph.masterGain.gain.setTargetAtTime(computeMasterGainValue(), now, 0.025);
    graph.sfxGain.gain.setTargetAtTime(computeSfxGainValue(), now, 0.025);
    graph.musicGain.gain.setTargetAtTime(computeMusicGainValue(), now, 0.03);
  } catch {
    // Ignore parameter scheduling errors
  }
}

function detachUnlockListeners(): void {
  if (!unlockListenersAttached || typeof window === 'undefined') return;
  unlockListenersAttached = false;
  window.removeEventListener('pointerdown', handleFirstInteraction, true);
  window.removeEventListener('keydown', handleFirstInteraction, true);
}

function handleFirstInteraction(): void {
  unlockAudio();
}

function attachUnlockListeners(): void {
  if (unlockListenersAttached || typeof window === 'undefined') return;
  unlockListenersAttached = true;
  window.addEventListener('pointerdown', handleFirstInteraction, { capture: true, passive: true });
  window.addEventListener('keydown', handleFirstInteraction, { capture: true, passive: true });
}

export function unlockAudio(): void {
  const g = ensureAudioGraph();
  if (!g) return;

  const onReady = () => {
    audioUnlocked = true;
    detachUnlockListeners();
    applyBusGains();
    syncMusicEngine(0.65);
  };

  if (g.ctx.state === 'running') {
    if (!audioUnlocked) {
      onReady();
    } else {
      syncMusicEngine();
    }
    return;
  }

  try {
    void g.ctx
      .resume()
      .then(() => {
        if (g.ctx.state === 'running') {
          onReady();
        }
      })
      .catch(() => {
        // Browser still requires an explicit user gesture
      });
  } catch {
    // Ignore autoplay restrictions
  }
}

attachUnlockListeners();

// ============================================================================
// Shared Synthesis Helpers
// ============================================================================

const noiseBufferCache = new WeakMap<AudioContext, Map<string, AudioBuffer>>();

function getWhiteNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const key = `w_${durationSec.toFixed(2)}`;
  let cache = noiseBufferCache.get(ctx);
  if (!cache) {
    cache = new Map<string, AudioBuffer>();
    noiseBufferCache.set(ctx, cache);
  }
  const existing = cache.get(key);
  if (existing) return existing;

  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  cache.set(key, buffer);
  return buffer;
}

function createBrownNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let lastOut = 0;
  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1;
    lastOut = (lastOut + 0.02 * white) / 1.02;
    data[i] = lastOut * 3.2;
  }
  // Smooth loop seam at boundaries
  const fadeSamples = Math.min(2048, Math.floor(length / 10));
  for (let i = 0; i < fadeSamples; i += 1) {
    const t = i / fadeSamples;
    const endIdx = length - fadeSamples + i;
    data[i] = data[i] * t + data[endIdx] * (1 - t);
  }
  return buffer;
}

function getReadySfxGraph(): AudioGraph | null {
  if (settings.muted || settings.masterVolume <= 0.001 || settings.sfxVolume <= 0.001) {
    return null;
  }
  const g = ensureAudioGraph();
  if (!g) return null;
  if (g.ctx.state === 'suspended') {
    void g.ctx.resume().catch(() => {});
  }
  return g;
}

// ============================================================================
// Procedural Music Engine (3 Styles + Off, ~450ms Crossfade, Zero Leaks)
// ============================================================================

interface ActiveMusicLayer {
  style: Exclude<MusicStyle, 'off'>;
  layerGain: GainNode;
  stopSequencing: () => void;
  dispose: () => void;
}

let activeMusicLayer: ActiveMusicLayer | null = null;
const fadingOutLayers = new Set<ActiveMusicLayer>();

function fadeOutAndDisposeLayer(layer: ActiveMusicLayer, fadeSec: number): void {
  layer.stopSequencing();
  fadingOutLayers.add(layer);

  const g = graph;
  if (!g) {
    layer.dispose();
    fadingOutLayers.delete(layer);
    return;
  }

  try {
    const now = g.ctx.currentTime;
    const currentGain = Math.max(0.0001, layer.layerGain.gain.value);
    layer.layerGain.gain.cancelScheduledValues(now);
    layer.layerGain.gain.setValueAtTime(currentGain, now);
    layer.layerGain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
  } catch {
    // Ignore gain ramp errors
  }

  window.setTimeout(() => {
    layer.dispose();
    fadingOutLayers.delete(layer);
  }, Math.ceil(fadeSec * 1000) + 60);
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// ---- Style 1: Nocturno de Cámara (Felt Piano + Filtered Cello Pad in D minor) ----
function createNocturneLayer(g: AudioGraph, fadeInSec: number): ActiveMusicLayer {
  const { ctx, musicGain } = g;
  const now = ctx.currentTime;

  const layerGain = ctx.createGain();
  layerGain.gain.setValueAtTime(0.0001, now);
  layerGain.gain.linearRampToValueAtTime(1, now + fadeInSec);
  layerGain.connect(musicGain);

  // Subtle room echo bus for felt piano
  const dryBus = ctx.createGain();
  dryBus.gain.setValueAtTime(0.85, now);
  dryBus.connect(layerGain);

  const delayNode = ctx.createDelay(1.0);
  delayNode.delayTime.setValueAtTime(0.36, now);
  const delayFilter = ctx.createBiquadFilter();
  delayFilter.type = 'lowpass';
  delayFilter.frequency.setValueAtTime(1350, now);
  const delayFeedback = ctx.createGain();
  delayFeedback.gain.setValueAtTime(0.3, now);
  const wetBus = ctx.createGain();
  wetBus.gain.setValueAtTime(0.28, now);

  delayNode.connect(delayFilter);
  delayFilter.connect(delayFeedback);
  delayFeedback.connect(delayNode);
  delayFilter.connect(wetBus);
  wetBus.connect(layerGain);

  // Dm -> Bb -> Gm -> A7 -> Dm -> F -> C -> A7 (8 bars, 8 eighth-notes per bar = 64 steps)
  const bars: ReadonlyArray<{
    celloMidi: number;
    arp: readonly number[];
    melody: ReadonlyArray<number | null>;
  }> = [
    // Bar 0: Dm
    { celloMidi: 38, arp: [50, 57, 62, 57, 50, 57, 65, 57], melody: [69, null, 72, null, 70, 69, 65, null] },
    // Bar 1: Bb
    { celloMidi: 34, arp: [46, 53, 58, 53, 46, 53, 62, 53], melody: [67, null, 69, null, 70, null, 65, null] },
    // Bar 2: Gm
    { celloMidi: 31, arp: [43, 50, 55, 50, 43, 50, 58, 50], melody: [67, null, 70, null, 69, 67, 65, null] },
    // Bar 3: A7
    { celloMidi: 33, arp: [45, 52, 55, 52, 45, 52, 61, 52], melody: [64, null, 67, null, 69, null, 61, null] },
    // Bar 4: Dm
    { celloMidi: 38, arp: [50, 57, 62, 57, 50, 57, 65, 57], melody: [62, null, 69, null, 74, null, 72, 70] },
    // Bar 5: F
    { celloMidi: 41, arp: [48, 53, 57, 53, 48, 53, 60, 53], melody: [69, null, 72, null, 77, null, 76, 72] },
    // Bar 6: C
    { celloMidi: 36, arp: [48, 55, 60, 55, 48, 55, 64, 55], melody: [72, null, 74, null, 72, 70, 67, null] },
    // Bar 7: A7
    { celloMidi: 33, arp: [45, 52, 57, 52, 45, 52, 61, 55], melody: [69, null, 67, 65, 64, null, 61, null] },
  ];

  let stepIndex = 0;
  let stopped = false;

  const playFeltPianoNote = (midi: number, velocity: number, durationSec: number) => {
    if (stopped) return;
    const t = ctx.currentTime + 0.015;
    const freq = midiToFreq(midi);

    const tri = ctx.createOscillator();
    tri.type = 'triangle';
    tri.frequency.setValueAtTime(freq, t);

    const sine = ctx.createOscillator();
    sine.type = 'sine';
    sine.frequency.setValueAtTime(freq * 1.0018, t);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(2200, freq * 2.8 + 450), t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(380, freq * 1.25), t + durationSec);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(velocity, t + 0.022);
    env.gain.exponentialRampToValueAtTime(velocity * 0.35, t + durationSec * 0.35);
    env.gain.exponentialRampToValueAtTime(0.0001, t + durationSec);

    tri.connect(filter);
    sine.connect(filter);
    filter.connect(env);
    env.connect(dryBus);
    env.connect(delayNode);

    tri.start(t);
    sine.start(t);
    tri.stop(t + durationSec + 0.05);
    sine.stop(t + durationSec + 0.05);
  };

  const playCelloPad = (midi: number, durationSec: number) => {
    if (stopped) return;
    const t = ctx.currentTime + 0.015;
    const freq = midiToFreq(midi);

    const saw = ctx.createOscillator();
    saw.type = 'sawtooth';
    saw.frequency.setValueAtTime(freq, t);

    const sub = ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(freq * 2, t);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(260, t);
    filter.frequency.linearRampToValueAtTime(360, t + durationSec * 0.45);
    filter.frequency.linearRampToValueAtTime(240, t + durationSec);
    filter.Q.setValueAtTime(1.1, t);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.13, t + 0.75);
    env.gain.setValueAtTime(0.115, t + durationSec - 0.75);
    env.gain.exponentialRampToValueAtTime(0.0001, t + durationSec + 0.15);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.35, t);

    saw.connect(filter);
    sub.connect(subGain);
    subGain.connect(filter);
    filter.connect(env);
    env.connect(layerGain);

    saw.start(t);
    sub.start(t);
    saw.stop(t + durationSec + 0.22);
    sub.stop(t + durationSec + 0.22);
  };

  const stepDurationMs = 450; // ~66.7 BPM eighth notes

  const tick = () => {
    if (stopped || ctx.state !== 'running') return;
    try {
      const barIdx = Math.floor(stepIndex / 8) % bars.length;
      const beatInBar = stepIndex % 8;
      const bar = bars[barIdx];

      if (beatInBar === 0) {
        playCelloPad(bar.celloMidi, (stepDurationMs * 8) / 1000);
      }

      const arpNote = bar.arp[beatInBar];
      const arpVel = beatInBar === 0 ? 0.135 : beatInBar === 4 ? 0.11 : 0.08;
      playFeltPianoNote(arpNote, arpVel, 1.35);

      const melNote = bar.melody[beatInBar];
      if (melNote !== null) {
        playFeltPianoNote(melNote, 0.15, 1.85);
      }

      stepIndex = (stepIndex + 1) % (bars.length * 8);
    } catch {
      // Ignore step scheduling errors
    }
  };

  tick();
  const intervalId = window.setInterval(tick, stepDurationMs);

  return {
    style: 'nocturne',
    layerGain,
    stopSequencing: () => {
      stopped = true;
      window.clearInterval(intervalId);
    },
    dispose: () => {
      stopped = true;
      window.clearInterval(intervalId);
      try {
        delayFeedback.disconnect();
        delayFilter.disconnect();
        delayNode.disconnect();
        wetBus.disconnect();
        dryBus.disconnect();
        layerGain.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    },
  };
}

// ---- Style 2: Crónica de 8-Bits (Melancholic Nocturnal Retro Strategy in D minor) ----
function createChiptuneLayer(g: AudioGraph, fadeInSec: number): ActiveMusicLayer {
  const { ctx, musicGain } = g;
  const now = ctx.currentTime;

  const layerGain = ctx.createGain();
  layerGain.gain.setValueAtTime(0.0001, now);
  layerGain.gain.linearRampToValueAtTime(1, now + fadeInSec);
  layerGain.connect(musicGain);

  // Master warm low-pass for chiptune so square waves are cozy, never shrill
  const chipFilter = ctx.createBiquadFilter();
  chipFilter.type = 'lowpass';
  chipFilter.frequency.setValueAtTime(1800, now);
  chipFilter.Q.setValueAtTime(0.85, now);
  chipFilter.connect(layerGain);

  // 8-bar progression (16 steps per bar = 128 sixteenth-note steps)
  const chords: ReadonlyArray<{
    bass: number;
    arp: readonly [number, number, number, number];
    lead: ReadonlyArray<number | null>;
  }> = [
    // Dm
    {
      bass: 38,
      arp: [50, 53, 57, 62],
      lead: [69, null, null, null, 72, null, 70, null, 69, null, 65, null, 62, null, null, null],
    },
    // Bb
    {
      bass: 34,
      arp: [46, 50, 53, 58],
      lead: [65, null, null, null, 69, null, 70, null, 69, null, 65, null, 62, null, null, null],
    },
    // C
    {
      bass: 36,
      arp: [48, 52, 55, 60],
      lead: [64, null, null, null, 67, null, 72, null, 70, null, 67, null, 64, null, null, null],
    },
    // A7
    {
      bass: 33,
      arp: [45, 49, 52, 55],
      lead: [69, null, 67, null, 64, null, 61, null, 64, null, null, null, null, null, null, null],
    },
    // Dm
    {
      bass: 38,
      arp: [50, 53, 57, 62],
      lead: [74, null, null, null, 72, null, 70, null, 69, null, 65, null, 69, null, null, null],
    },
    // Gm
    {
      bass: 31,
      arp: [43, 46, 50, 55],
      lead: [70, null, null, null, 69, null, 67, null, 65, null, 62, null, 67, null, null, null],
    },
    // Bb
    {
      bass: 34,
      arp: [46, 50, 53, 58],
      lead: [65, null, 67, null, 69, null, 70, null, 69, null, 65, null, 64, null, null, null],
    },
    // A7
    {
      bass: 33,
      arp: [45, 49, 52, 57],
      lead: [64, null, null, null, 61, null, 64, null, 69, null, null, null, 61, null, null, null],
    },
  ];

  let step = 0;
  let stopped = false;

  const playSquareLead = (midi: number, durationSec: number) => {
    const t = ctx.currentTime + 0.01;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(midiToFreq(midi), t);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.095, t + 0.012);
    env.gain.exponentialRampToValueAtTime(0.045, t + durationSec * 0.45);
    env.gain.exponentialRampToValueAtTime(0.0001, t + durationSec);

    osc.connect(env);
    env.connect(chipFilter);
    osc.start(t);
    osc.stop(t + durationSec + 0.02);
  };

  const playTriangleArp = (midi: number, durationSec: number) => {
    const t = ctx.currentTime + 0.01;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(midiToFreq(midi), t);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.075, t + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, t + durationSec);

    osc.connect(env);
    env.connect(chipFilter);
    osc.start(t);
    osc.stop(t + durationSec + 0.02);
  };

  const playRetroBass = (midi: number, durationSec: number) => {
    const t = ctx.currentTime + 0.01;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(midiToFreq(midi), t);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.18, t + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, t + durationSec);

    osc.connect(env);
    env.connect(chipFilter);
    osc.start(t);
    osc.stop(t + durationSec + 0.02);
  };

  const playMusicBoxTick = (accent: boolean) => {
    const t = ctx.currentTime + 0.01;
    const src = ctx.createBufferSource();
    src.buffer = getWhiteNoiseBuffer(ctx, 0.025);

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(accent ? 5400 : 6800, t);

    const env = ctx.createGain();
    env.gain.setValueAtTime(accent ? 0.032 : 0.016, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.022);

    src.connect(hp);
    hp.connect(env);
    env.connect(layerGain);
    src.start(t);
    src.stop(t + 0.025);
  };

  const stepMs = 155; // ~97 BPM sixteenth-note grid

  const tick = () => {
    if (stopped || ctx.state !== 'running') return;
    try {
      const barIdx = Math.floor(step / 16) % chords.length;
      const pos = step % 16;
      const chord = chords[barIdx];

      // Fast soft music-box arpeggio in triangle wave
      const arpNote = chord.arp[pos % 4];
      playTriangleArp(arpNote, 0.14);

      // Retro bass pulse
      if (pos === 0 || pos === 6 || pos === 8 || pos === 14) {
        const bassMidi = pos === 8 ? chord.bass + 7 : chord.bass;
        playRetroBass(bassMidi, 0.28);
      }

      // Square-wave melancholic lead
      const leadMidi = chord.lead[pos];
      if (leadMidi !== null) {
        playSquareLead(leadMidi, 0.34);
      }

      // Gentle 8-bit rhythm tick
      if (pos % 4 === 2) {
        playMusicBoxTick(pos === 6 || pos === 14);
      }

      step = (step + 1) % (chords.length * 16);
    } catch {
      // Ignore step errors
    }
  };

  tick();
  const intervalId = window.setInterval(tick, stepMs);

  return {
    style: 'chiptune',
    layerGain,
    stopSequencing: () => {
      stopped = true;
      window.clearInterval(intervalId);
    },
    dispose: () => {
      stopped = true;
      window.clearInterval(intervalId);
      try {
        chipFilter.disconnect();
        layerGain.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    },
  };
}

// ---- Style 3: Archivo de Medianoche (Warm LFO Drones + River/Vinyl Murmur + Pendulum) ----
function createArchiveLayer(g: AudioGraph, fadeInSec: number): ActiveMusicLayer {
  const { ctx, musicGain } = g;
  const now = ctx.currentTime;

  const layerGain = ctx.createGain();
  layerGain.gain.setValueAtTime(0.0001, now);
  layerGain.gain.linearRampToValueAtTime(1, now + fadeInSec);
  layerGain.connect(musicGain);

  // Warm slow-modulated low drones (D2 + A2 + soft F3)
  const droneFilter = ctx.createBiquadFilter();
  droneFilter.type = 'lowpass';
  droneFilter.frequency.setValueAtTime(240, now);
  droneFilter.Q.setValueAtTime(1.4, now);

  const droneBus = ctx.createGain();
  droneBus.gain.setValueAtTime(0.16, now);
  droneFilter.connect(droneBus);
  droneBus.connect(layerGain);

  const oscD2 = ctx.createOscillator();
  oscD2.type = 'sine';
  oscD2.frequency.setValueAtTime(73.42, now);

  const oscA2 = ctx.createOscillator();
  oscA2.type = 'triangle';
  oscA2.frequency.setValueAtTime(110.0, now);
  const a2Gain = ctx.createGain();
  a2Gain.gain.setValueAtTime(0.45, now);

  const oscF3 = ctx.createOscillator();
  oscF3.type = 'sine';
  oscF3.frequency.setValueAtTime(174.61, now);
  const f3Gain = ctx.createGain();
  f3Gain.gain.setValueAtTime(0.16, now);

  oscD2.connect(droneFilter);
  oscA2.connect(a2Gain);
  a2Gain.connect(droneFilter);
  oscF3.connect(f3Gain);
  f3Gain.connect(droneFilter);

  // Slow LFO modulating drone filter cutoff
  const filterLfo = ctx.createOscillator();
  filterLfo.type = 'sine';
  filterLfo.frequency.setValueAtTime(0.065, now);
  const filterLfoDepth = ctx.createGain();
  filterLfoDepth.gain.setValueAtTime(95, now);
  filterLfo.connect(filterLfoDepth);
  filterLfoDepth.connect(droneFilter.frequency);

  // Slow breathing LFO on drone volume
  const ampLfo = ctx.createOscillator();
  ampLfo.type = 'sine';
  ampLfo.frequency.setValueAtTime(0.045, now);
  const ampLfoDepth = ctx.createGain();
  ampLfoDepth.gain.setValueAtTime(0.04, now);
  ampLfo.connect(ampLfoDepth);
  ampLfoDepth.connect(droneBus.gain);

  // Filtered river / vinyl room murmur (seamless looping brown noise)
  const murmurSrc = ctx.createBufferSource();
  murmurSrc.buffer = createBrownNoiseBuffer(ctx, 4.5);
  murmurSrc.loop = true;

  const murmurBand = ctx.createBiquadFilter();
  murmurBand.type = 'bandpass';
  murmurBand.frequency.setValueAtTime(420, now);
  murmurBand.Q.setValueAtTime(0.65, now);

  const murmurLfo = ctx.createOscillator();
  murmurLfo.type = 'sine';
  murmurLfo.frequency.setValueAtTime(0.09, now);
  const murmurLfoDepth = ctx.createGain();
  murmurLfoDepth.gain.setValueAtTime(130, now);
  murmurLfo.connect(murmurLfoDepth);
  murmurLfoDepth.connect(murmurBand.frequency);

  const murmurGain = ctx.createGain();
  murmurGain.gain.setValueAtTime(0.16, now);

  murmurSrc.connect(murmurBand);
  murmurBand.connect(murmurGain);
  murmurGain.connect(layerGain);

  oscD2.start(now);
  oscA2.start(now);
  oscF3.start(now);
  filterLfo.start(now);
  ampLfo.start(now);
  murmurLfo.start(now);
  murmurSrc.start(now);

  // Discreet pendulum clock tick every 1200ms
  let tickCount = 0;
  let stopped = false;

  const playPendulum = () => {
    if (stopped || ctx.state !== 'running') return;
    try {
      const t = ctx.currentTime + 0.015;
      const isTick = tickCount % 2 === 0;

      const wood = ctx.createOscillator();
      wood.type = 'triangle';
      const baseFreq = isTick ? 960 : 790;
      wood.frequency.setValueAtTime(baseFreq, t);
      wood.frequency.exponentialRampToValueAtTime(baseFreq * 0.42, t + 0.028);

      const woodFilter = ctx.createBiquadFilter();
      woodFilter.type = 'bandpass';
      woodFilter.frequency.setValueAtTime(isTick ? 1150 : 920, t);
      woodFilter.Q.setValueAtTime(2.4, t);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(isTick ? 0.055 : 0.044, t + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);

      wood.connect(woodFilter);
      woodFilter.connect(env);
      env.connect(layerGain);
      wood.start(t);
      wood.stop(t + 0.055);

      // Faint distant harmonic resonance every 16 pendulum ticks
      if (tickCount > 0 && tickCount % 16 === 0) {
        const chime = ctx.createOscillator();
        chime.type = 'sine';
        chime.frequency.setValueAtTime(587.33, t); // D5
        const chimeGain = ctx.createGain();
        chimeGain.gain.setValueAtTime(0.0001, t);
        chimeGain.gain.linearRampToValueAtTime(0.032, t + 0.04);
        chimeGain.gain.exponentialRampToValueAtTime(0.0001, t + 2.1);
        chime.connect(chimeGain);
        chimeGain.connect(layerGain);
        chime.start(t);
        chime.stop(t + 2.2);
      }

      tickCount += 1;
    } catch {
      // Ignore pendulum tick errors
    }
  };

  const intervalId = window.setInterval(playPendulum, 1200);

  return {
    style: 'archive',
    layerGain,
    stopSequencing: () => {
      stopped = true;
      window.clearInterval(intervalId);
    },
    dispose: () => {
      stopped = true;
      window.clearInterval(intervalId);
      const stopNode = (node: AudioScheduledSourceNode) => {
        try {
          node.stop();
        } catch {
          // Ignore already stopped
        }
        try {
          node.disconnect();
        } catch {
          // Ignore disconnect errors
        }
      };
      stopNode(oscD2);
      stopNode(oscA2);
      stopNode(oscF3);
      stopNode(filterLfo);
      stopNode(ampLfo);
      stopNode(murmurLfo);
      stopNode(murmurSrc);
      for (const n of [
        a2Gain,
        f3Gain,
        filterLfoDepth,
        ampLfoDepth,
        murmurLfoDepth,
        murmurBand,
        murmurGain,
        droneFilter,
        droneBus,
        layerGain,
      ]) {
        try {
          n.disconnect();
        } catch {
          // Ignore disconnect errors
        }
      }
    },
  };
}

function createMusicLayerForStyle(
  style: Exclude<MusicStyle, 'off'>,
  g: AudioGraph,
  fadeInSec: number,
): ActiveMusicLayer {
  switch (style) {
    case 'nocturne':
      return createNocturneLayer(g, fadeInSec);
    case 'chiptune':
      return createChiptuneLayer(g, fadeInSec);
    case 'archive':
      return createArchiveLayer(g, fadeInSec);
  }
}

function syncMusicEngine(fadeSec: number = CROSSFADE_SEC): void {
  const shouldPlay =
    audioUnlocked &&
    graph !== null &&
    graph.ctx.state === 'running' &&
    !settings.muted &&
    settings.musicPlaying &&
    settings.musicStyle !== 'off';

  if (!shouldPlay) {
    if (activeMusicLayer) {
      const oldLayer = activeMusicLayer;
      activeMusicLayer = null;
      fadeOutAndDisposeLayer(oldLayer, fadeSec);
    }
    return;
  }

  const targetStyle = settings.musicStyle as Exclude<MusicStyle, 'off'>;
  if (activeMusicLayer && activeMusicLayer.style === targetStyle) {
    return;
  }

  if (activeMusicLayer) {
    const oldLayer = activeMusicLayer;
    activeMusicLayer = null;
    fadeOutAndDisposeLayer(oldLayer, fadeSec);
  }

  if (!graph) return;
  try {
    activeMusicLayer = createMusicLayerForStyle(targetStyle, graph, fadeSec);
  } catch {
    activeMusicLayer = null;
  }
}

// ============================================================================
// Public Settings & Reactivity API
// ============================================================================

export function getAudioSettings(): AudioSettings {
  return settings;
}

export function isMuted(): boolean {
  return settings.muted;
}

export function setMuted(muted: boolean): void {
  if (!muted) {
    unlockAudio();
  }
  updateSettings({ muted });
}

export function setMasterVolume(volume: number): void {
  updateSettings({ masterVolume: clamp01(volume) });
}

export function setSfxVolume(volume: number): void {
  updateSettings({ sfxVolume: clamp01(volume) });
}

export function setMusicVolume(volume: number): void {
  updateSettings({ musicVolume: clamp01(volume) });
}

export function setMusicStyle(style: MusicStyle): void {
  if (!isMusicStyle(style)) return;
  if (style !== 'off') {
    unlockAudio();
  }
  updateSettings({ musicStyle: style });
}

export function setMusicPlaying(playing: boolean): void {
  if (playing) {
    unlockAudio();
  }
  updateSettings({ musicPlaying: playing });
}

export function toggleMusicPlayback(): void {
  if (settings.musicStyle === 'off') {
    unlockAudio();
    updateSettings({ musicStyle: 'nocturne', musicPlaying: true });
    return;
  }
  setMusicPlaying(!settings.musicPlaying);
}

export function subscribeAudio(fn: (next: AudioSettings) => void): () => void {
  subscribers.add(fn);
  return () => {
    subscribers.delete(fn);
  };
}

// ============================================================================
// Synthesized SFX Catalog (Routed through sfxGain -> masterGain -> compressor)
// ============================================================================

/** Toque mecánico muy sutil y breve para hover sobre controles clave */
export function playUiHover(): void {
  const g = getReadySfxGraph();
  if (!g) return;
  try {
    const { ctx, sfxGain } = g;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(2150, now);
    osc.frequency.exponentialRampToValueAtTime(1080, now + 0.018);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.07, now + 0.003);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);

    osc.connect(env);
    env.connect(sfxGain);
    osc.start(now);
    osc.stop(now + 0.026);
  } catch {
    // Ignore audio synthesis errors
  }
}

/** Clic nítido de tecla o interruptor de latón */
export function playUiClick(): void {
  const g = getReadySfxGraph();
  if (!g) return;
  try {
    const { ctx, sfxGain } = g;
    const now = ctx.currentTime;

    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(760, now);
    body.frequency.exponentialRampToValueAtTime(210, now + 0.032);

    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.0001, now);
    bodyGain.gain.linearRampToValueAtTime(0.22, now + 0.003);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.038);

    body.connect(bodyGain);
    bodyGain.connect(sfxGain);
    body.start(now);
    body.stop(now + 0.042);

    const snap = ctx.createBufferSource();
    snap.buffer = getWhiteNoiseBuffer(ctx, 0.025);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(3000, now);

    const snapGain = ctx.createGain();
    snapGain.gain.setValueAtTime(0.14, now);
    snapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);

    snap.connect(hp);
    hp.connect(snapGain);
    snapGain.connect(sfxGain);
    snap.start(now);
    snap.stop(now + 0.025);
  } catch {
    // Ignore audio synthesis errors
  }
}

/** Crujido natural de hoja de expediente (ruido filtrado en 2 bandas) */
export function playPaperFlip(): void {
  const g = getReadySfxGraph();
  if (!g) return;
  try {
    const { ctx, sfxGain } = g;
    const now = ctx.currentTime;
    const duration = 0.2;

    // Banda alta: fibra crujiente del papel
    const highSrc = ctx.createBufferSource();
    highSrc.buffer = getWhiteNoiseBuffer(ctx, duration);
    const highBand = ctx.createBiquadFilter();
    highBand.type = 'bandpass';
    highBand.frequency.setValueAtTime(2450, now);
    highBand.frequency.exponentialRampToValueAtTime(1200, now + duration);
    highBand.Q.setValueAtTime(1.5, now);

    const highGain = ctx.createGain();
    highGain.gain.setValueAtTime(0.0001, now);
    highGain.gain.linearRampToValueAtTime(0.26, now + 0.028);
    highGain.gain.linearRampToValueAtTime(0.18, now + 0.085);
    highGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    highSrc.connect(highBand);
    highBand.connect(highGain);
    highGain.connect(sfxGain);
    highSrc.start(now);
    highSrc.stop(now + duration);

    // Banda media-baja: cuerpo de la hoja al doblarse
    const lowSrc = ctx.createBufferSource();
    lowSrc.buffer = getWhiteNoiseBuffer(ctx, duration);
    const lowBand = ctx.createBiquadFilter();
    lowBand.type = 'bandpass';
    lowBand.frequency.setValueAtTime(840, now);
    lowBand.frequency.exponentialRampToValueAtTime(480, now + duration);
    lowBand.Q.setValueAtTime(1.1, now);

    const lowGain = ctx.createGain();
    lowGain.gain.setValueAtTime(0.0001, now);
    lowGain.gain.linearRampToValueAtTime(0.22, now + 0.045);
    lowGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    lowSrc.connect(lowBand);
    lowBand.connect(lowGain);
    lowGain.connect(sfxGain);
    lowSrc.start(now);
    lowSrc.stop(now + duration);
  } catch {
    // Ignore audio synthesis errors
  }
}

/** Deslizamiento cálido de carpeta o cajón de archivador */
export function playDrawerToggle(): void {
  const g = getReadySfxGraph();
  if (!g) return;
  try {
    const { ctx, sfxGain } = g;
    const now = ctx.currentTime;
    const duration = 0.22;

    const slide = ctx.createBufferSource();
    slide.buffer = getWhiteNoiseBuffer(ctx, duration);
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.setValueAtTime(340, now);
    band.frequency.exponentialRampToValueAtTime(920, now + 0.09);
    band.frequency.exponentialRampToValueAtTime(420, now + duration);
    band.Q.setValueAtTime(1.8, now);

    const slideGain = ctx.createGain();
    slideGain.gain.setValueAtTime(0.0001, now);
    slideGain.gain.linearRampToValueAtTime(0.24, now + 0.05);
    slideGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    slide.connect(band);
    band.connect(slideGain);
    slideGain.connect(sfxGain);
    slide.start(now);
    slide.stop(now + duration);

    // Tope de madera cálido al asentarse
    const thud = ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(145, now + 0.06);
    thud.frequency.exponentialRampToValueAtTime(68, now + 0.19);

    const thudGain = ctx.createGain();
    thudGain.gain.setValueAtTime(0.0001, now + 0.06);
    thudGain.gain.linearRampToValueAtTime(0.2, now + 0.072);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);

    thud.connect(thudGain);
    thudGain.connect(sfxGain);
    thud.start(now + 0.06);
    thud.stop(now + 0.21);
  } catch {
    // Ignore audio synthesis errors
  }
}

/** Golpe madera/latón sutil de ficha sobre mapa o retrato */
export function playDistrictSelect(): void {
  const g = getReadySfxGraph();
  if (!g) return;
  try {
    const { ctx, sfxGain } = g;
    const now = ctx.currentTime;

    const wood = ctx.createOscillator();
    wood.type = 'triangle';
    wood.frequency.setValueAtTime(360, now);
    wood.frequency.exponentialRampToValueAtTime(132, now + 0.065);

    const woodGain = ctx.createGain();
    woodGain.gain.setValueAtTime(0.0001, now);
    woodGain.gain.linearRampToValueAtTime(0.32, now + 0.005);
    woodGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);

    wood.connect(woodGain);
    woodGain.connect(sfxGain);
    wood.start(now);
    wood.stop(now + 0.09);

    const brass = ctx.createOscillator();
    brass.type = 'sine';
    brass.frequency.setValueAtTime(1318.5, now);

    const brassGain = ctx.createGain();
    brassGain.gain.setValueAtTime(0.0001, now);
    brassGain.gain.linearRampToValueAtTime(0.11, now + 0.004);
    brassGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    brass.connect(brassGain);
    brassGain.connect(sfxGain);
    brass.start(now);
    brass.stop(now + 0.12);
  } catch {
    // Ignore audio synthesis errors
  }
}

/** Golpe seco grave de sello de lacre (170 -> 42 Hz) + presión de cera y chasquido */
export function playWaxSeal(): void {
  const g = getReadySfxGraph();
  if (!g) return;
  try {
    const { ctx, sfxGain } = g;
    const now = ctx.currentTime;

    const thud = ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(170, now);
    thud.frequency.exponentialRampToValueAtTime(42, now + 0.16);

    const thudGain = ctx.createGain();
    thudGain.gain.setValueAtTime(0.0001, now);
    thudGain.gain.linearRampToValueAtTime(0.55, now + 0.008);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.21);

    thud.connect(thudGain);
    thudGain.connect(sfxGain);
    thud.start(now);
    thud.stop(now + 0.23);

    // Impacto de cuerpo del cuño
    const punch = ctx.createOscillator();
    punch.type = 'triangle';
    punch.frequency.setValueAtTime(240, now);
    punch.frequency.exponentialRampToValueAtTime(64, now + 0.09);

    const punchGain = ctx.createGain();
    punchGain.gain.setValueAtTime(0.28, now);
    punchGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);

    punch.connect(punchGain);
    punchGain.connect(sfxGain);
    punch.start(now);
    punch.stop(now + 0.11);

    // Presión de cera caliente
    const waxNoise = ctx.createBufferSource();
    waxNoise.buffer = getWhiteNoiseBuffer(ctx, 0.11);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(680, now);
    lp.frequency.exponentialRampToValueAtTime(260, now + 0.11);

    const waxGain = ctx.createGain();
    waxGain.gain.setValueAtTime(0.24, now);
    waxGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    waxNoise.connect(lp);
    lp.connect(waxGain);
    waxGain.connect(sfxGain);
    waxNoise.start(now);
    waxNoise.stop(now + 0.115);

    // Chasquido sutil al retirar el cuño
    const releaseAt = now + 0.095;
    const clickSrc = ctx.createBufferSource();
    clickSrc.buffer = getWhiteNoiseBuffer(ctx, 0.025);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2200, releaseAt);
    bp.Q.setValueAtTime(2.0, releaseAt);

    const clickGain = ctx.createGain();
    clickGain.gain.setValueAtTime(0.14, releaseAt);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, releaseAt + 0.022);

    clickSrc.connect(bp);
    bp.connect(clickGain);
    clickGain.connect(sfxGain);
    clickSrc.start(releaseAt);
    clickSrc.stop(releaseAt + 0.025);
  } catch {
    // Ignore audio synthesis errors
  }
}

/** Campana cálida de latón al iniciar turno (armónicos 440 / 660 / 880 Hz) */
export function playTurnStart(): void {
  const g = getReadySfxGraph();
  if (!g) return;
  try {
    const { ctx, sfxGain } = g;
    const now = ctx.currentTime;

    const partials = [
      { freq: 440, gain: 0.24, decay: 0.92, type: 'sine' as OscillatorType },
      { freq: 660, gain: 0.14, decay: 0.65, type: 'triangle' as OscillatorType },
      { freq: 880, gain: 0.11, decay: 0.48, type: 'sine' as OscillatorType },
      { freq: 1320, gain: 0.045, decay: 0.28, type: 'sine' as OscillatorType },
    ];

    for (const p of partials) {
      const osc = ctx.createOscillator();
      osc.type = p.type;
      osc.frequency.setValueAtTime(p.freq, now);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(p.gain, now + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, now + p.decay);

      osc.connect(env);
      env.connect(sfxGain);
      osc.start(now);
      osc.stop(now + p.decay + 0.04);
    }
  } catch {
    // Ignore audio synthesis errors
  }
}

/** Acorde resolutivo cálido al cerrar turno (Re menor / Fa / La con cola suave) */
export function playTurnComplete(): void {
  const g = getReadySfxGraph();
  if (!g) return;
  try {
    const { ctx, sfxGain } = g;
    const now = ctx.currentTime;

    const notes = [
      { freq: 146.83, delay: 0.0, gain: 0.18, decay: 1.15, type: 'triangle' as OscillatorType }, // D3
      { freq: 293.66, delay: 0.01, gain: 0.2, decay: 1.05, type: 'sine' as OscillatorType }, // D4
      { freq: 349.23, delay: 0.045, gain: 0.17, decay: 0.98, type: 'triangle' as OscillatorType }, // F4
      { freq: 440.0, delay: 0.09, gain: 0.18, decay: 1.05, type: 'sine' as OscillatorType }, // A4
      { freq: 587.33, delay: 0.13, gain: 0.08, decay: 0.85, type: 'sine' as OscillatorType }, // D5
    ];

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1900, now);
    lp.connect(sfxGain);

    for (const n of notes) {
      const t = now + n.delay;
      const osc = ctx.createOscillator();
      osc.type = n.type;
      osc.frequency.setValueAtTime(n.freq, t);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(n.gain, t + 0.025);
      env.gain.exponentialRampToValueAtTime(0.0001, t + n.decay);

      osc.connect(env);
      env.connect(lp);
      osc.start(t);
      osc.stop(t + n.decay + 0.04);
    }
  } catch {
    // Ignore audio synthesis errors
  }
}

/** Toque de teletipo / máquina de escribir al llegar monólogo SSE */
export function playAgentType(): void {
  const g = getReadySfxGraph();
  if (!g) return;
  try {
    const { ctx, sfxGain } = g;
    const now = ctx.currentTime;

    const hammer = ctx.createOscillator();
    hammer.type = 'triangle';
    hammer.frequency.setValueAtTime(1380 + Math.random() * 260, now);
    hammer.frequency.exponentialRampToValueAtTime(260, now + 0.028);

    const hammerGain = ctx.createGain();
    hammerGain.gain.setValueAtTime(0.24, now);
    hammerGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);

    hammer.connect(hammerGain);
    hammerGain.connect(sfxGain);
    hammer.start(now);
    hammer.stop(now + 0.036);

    const strike = ctx.createBufferSource();
    strike.buffer = getWhiteNoiseBuffer(ctx, 0.025);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(2400, now);

    const strikeGain = ctx.createGain();
    strikeGain.gain.setValueAtTime(0.18, now);
    strikeGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);

    strike.connect(hp);
    hp.connect(strikeGain);
    strikeGain.connect(sfxGain);
    strike.start(now);
    strike.stop(now + 0.025);
  } catch {
    // Ignore audio synthesis errors
  }
}

/** Intervalo tenso de segunda menor y tritono grave (robo, delación o secreto expuesto) */
export function playEventBetrayal(): void {
  const g = getReadySfxGraph();
  if (!g) return;
  try {
    const { ctx, sfxGain } = g;
    const now = ctx.currentTime;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(980, now);
    lp.frequency.exponentialRampToValueAtTime(340, now + 0.95);
    lp.connect(sfxGain);

    // D3 + Eb3 (segunda menor) + Ab3 (tritono)
    const tones = [
      { freq: 146.83, delay: 0, gain: 0.22, type: 'sawtooth' as OscillatorType },
      { freq: 155.56, delay: 0.04, gain: 0.19, type: 'triangle' as OscillatorType },
      { freq: 207.65, delay: 0.09, gain: 0.18, type: 'sawtooth' as OscillatorType },
    ];

    for (const tone of tones) {
      const t = now + tone.delay;
      const osc = ctx.createOscillator();
      osc.type = tone.type;
      osc.frequency.setValueAtTime(tone.freq, t);
      osc.frequency.linearRampToValueAtTime(tone.freq * 0.985, t + 0.85);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(tone.gain, t + 0.06);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.88);

      osc.connect(env);
      env.connect(lp);
      osc.start(t);
      osc.stop(t + 0.92);
    }
  } catch {
    // Ignore audio synthesis errors
  }
}

/** Arpegio breve cálido en tríada mayor/sexta (compartir, prestar o amnistía) */
export function playEventAltruism(): void {
  const g = getReadySfxGraph();
  if (!g) return;
  try {
    const { ctx, sfxGain } = g;
    const now = ctx.currentTime;

    // F4 -> A4 -> C5 -> D5 (F6 luminoso en la tonalidad relativa de Re menor)
    const freqs = [349.23, 440.0, 523.25, 587.33];
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2400, now);
    lp.connect(sfxGain);

    freqs.forEach((freq, idx) => {
      const t = now + idx * 0.07;
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.18, t + 0.018);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.48);

      osc.connect(env);
      env.connect(lp);
      osc.start(t);
      osc.stop(t + 0.52);
    });
  } catch {
    // Ignore audio synthesis errors
  }
}

/** Tono corto sobrio descendente para errores o rechazos */
export function playError(): void {
  const g = getReadySfxGraph();
  if (!g) return;
  try {
    const { ctx, sfxGain } = g;
    const now = ctx.currentTime;

    const notes = [
      { freq: 311.13, start: 0, dur: 0.13 }, // Eb4
      { freq: 220.0, start: 0.11, dur: 0.22 }, // A3
    ];

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1100, now);
    lp.connect(sfxGain);

    for (const n of notes) {
      const t = now + n.start;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.freq, t);
      osc.frequency.linearRampToValueAtTime(n.freq * 0.96, t + n.dur);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.24, t + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, t + n.dur);

      osc.connect(env);
      env.connect(lp);
      osc.start(t);
      osc.stop(t + n.dur + 0.03);
    }
  } catch {
    // Ignore audio synthesis errors
  }
}

/** Secuencia rápida (~1.1s) de prueba para calibrar volumen en el menú */
export function playSoundTestSequence(): void {
  unlockAudio();

  for (const id of testSequenceTimeouts) {
    window.clearTimeout(id);
  }
  testSequenceTimeouts.clear();

  playPaperFlip();

  const t1 = window.setTimeout(() => {
    testSequenceTimeouts.delete(t1);
    playWaxSeal();
  }, 340);
  testSequenceTimeouts.add(t1);

  const t2 = window.setTimeout(() => {
    testSequenceTimeouts.delete(t2);
    playTurnComplete();
  }, 700);
  testSequenceTimeouts.add(t2);
}

// Alias de compatibilidad hacia atrás
export const playPaperRustle = playPaperFlip;
export const playTypewriterTick = playAgentType;
export const playWaxSealStamp = playWaxSeal;
export const playTurnBell = playTurnComplete;
