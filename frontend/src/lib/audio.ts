export type MusicStyle =
  | 'classical_cycle'
  | 'nocturne'
  | 'barcarolle'
  | 'chiptune'
  | 'archive'
  | 'off';

export type ClassicalTrackId = 'nocturne' | 'barcarolle';

export type ActiveTrackId = 'nocturne' | 'barcarolle' | 'chiptune' | 'archive' | null;

export interface AudioSettings {
  muted: boolean;
  masterVolume: number;
  sfxVolume: number;
  musicVolume: number;
  musicStyle: MusicStyle;
  musicPlaying: boolean;
  autoRotateClassical: boolean;
  activeTrackId: ActiveTrackId;
  activeTrackLabel: string;
}

const STORAGE_KEY = 'vistula_ledger_audio_v2';
const LEGACY_MUTE_KEY = 'vistula_ledger_muted';
const MANUAL_CROSSFADE_SEC = 0.6;
const SKIP_CLASSICAL_CROSSFADE_SEC = 2.8;
const AUTO_ROTATE_CROSSFADE_SEC = 5.0;
const AUTO_ROTATE_INTERVAL_MS = 210_000; // ~3.5 minutes

const TRACK_LABELS: Record<Exclude<ActiveTrackId, null>, string> = {
  nocturne: 'Nocturno de Cámara',
  barcarolle: 'Barcarola de Medianoche',
  chiptune: 'Crónica de 8-Bits',
  archive: 'Archivo de Medianoche',
};

const VALID_STYLES: ReadonlySet<MusicStyle> = new Set([
  'classical_cycle',
  'nocturne',
  'barcarolle',
  'chiptune',
  'archive',
  'off',
]);

let currentClassicalTrack: ClassicalTrackId = 'nocturne';

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function isMusicStyle(value: unknown): value is MusicStyle {
  return typeof value === 'string' && VALID_STYLES.has(value as MusicStyle);
}

function resolveActiveTrack(
  musicStyle: MusicStyle,
  musicPlaying: boolean,
  muted: boolean,
  classicalTrack: ClassicalTrackId,
): { activeTrackId: ActiveTrackId; activeTrackLabel: string } {
  if (musicStyle === 'off' || !musicPlaying || muted) {
    return { activeTrackId: null, activeTrackLabel: 'En silencio' };
  }
  const trackId: Exclude<ActiveTrackId, null> =
    musicStyle === 'classical_cycle' ? classicalTrack : musicStyle;
  return {
    activeTrackId: trackId,
    activeTrackLabel: TRACK_LABELS[trackId],
  };
}

function buildDefaultSettings(): AudioSettings {
  const active = resolveActiveTrack('classical_cycle', true, false, currentClassicalTrack);
  return {
    muted: false,
    masterVolume: 0.75,
    sfxVolume: 0.85,
    musicVolume: 0.45,
    musicStyle: 'classical_cycle',
    musicPlaying: true,
    autoRotateClassical: true,
    ...active,
  };
}

const DEFAULT_SETTINGS: AudioSettings = buildDefaultSettings();

function loadInitialSettings(): AudioSettings {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_SETTINGS };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Record<string, unknown>>;
      const muted =
        typeof parsed.muted === 'boolean' ? parsed.muted : DEFAULT_SETTINGS.muted;
      const musicStyle = isMusicStyle(parsed.musicStyle)
        ? parsed.musicStyle
        : DEFAULT_SETTINGS.musicStyle;
      const musicPlaying =
        typeof parsed.musicPlaying === 'boolean'
          ? parsed.musicPlaying
          : DEFAULT_SETTINGS.musicPlaying;
      const autoRotateClassical =
        typeof parsed.autoRotateClassical === 'boolean'
          ? parsed.autoRotateClassical
          : true;

      if (musicStyle === 'nocturne' || musicStyle === 'barcarolle') {
        currentClassicalTrack = musicStyle;
      }

      const active = resolveActiveTrack(
        musicStyle,
        musicPlaying,
        muted,
        currentClassicalTrack,
      );

      return {
        muted,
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
        musicStyle,
        musicPlaying,
        autoRotateClassical,
        ...active,
      };
    }

    const legacyMuted = window.localStorage.getItem(LEGACY_MUTE_KEY);
    if (legacyMuted === 'true') {
      const active = resolveActiveTrack(
        DEFAULT_SETTINGS.musicStyle,
        DEFAULT_SETTINGS.musicPlaying,
        true,
        currentClassicalTrack,
      );
      return { ...DEFAULT_SETTINGS, muted: true, ...active };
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
    const toPersist = {
      muted: next.muted,
      masterVolume: next.masterVolume,
      sfxVolume: next.sfxVolume,
      musicVolume: next.musicVolume,
      musicStyle: next.musicStyle,
      musicPlaying: next.musicPlaying,
      autoRotateClassical: next.autoRotateClassical,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(toPersist));
    window.localStorage.setItem(LEGACY_MUTE_KEY, String(next.muted));
  } catch {
    // Ignore storage restrictions
  }
}

interface UpdateSettingsOptions {
  fadeSec?: number;
  resetRotationTimer?: boolean;
}

function updateSettings(
  patch: Partial<
    Pick<
      AudioSettings,
      | 'muted'
      | 'masterVolume'
      | 'sfxVolume'
      | 'musicVolume'
      | 'musicStyle'
      | 'musicPlaying'
      | 'autoRotateClassical'
    >
  >,
  options: UpdateSettingsOptions = {},
): void {
  const mergedStyle = patch.musicStyle ?? settings.musicStyle;
  const mergedPlaying = patch.musicPlaying ?? settings.musicPlaying;
  const mergedMuted = patch.muted ?? settings.muted;
  const active = resolveActiveTrack(
    mergedStyle,
    mergedPlaying,
    mergedMuted,
    currentClassicalTrack,
  );

  const next: AudioSettings = Object.freeze({
    ...settings,
    ...patch,
    ...active,
  });

  if (
    next.muted === settings.muted &&
    next.masterVolume === settings.masterVolume &&
    next.sfxVolume === settings.sfxVolume &&
    next.musicVolume === settings.musicVolume &&
    next.musicStyle === settings.musicStyle &&
    next.musicPlaying === settings.musicPlaying &&
    next.autoRotateClassical === settings.autoRotateClassical &&
    next.activeTrackId === settings.activeTrackId &&
    next.activeTrackLabel === settings.activeTrackLabel
  ) {
    return;
  }

  settings = next;
  persistSettings(next);
  applyBusGains();
  syncMusicEngine(options.fadeSec ?? MANUAL_CROSSFADE_SEC, options.resetRotationTimer);

  for (const listener of subscribers) {
    try {
      listener(next);
    } catch {
      // Ignore subscriber errors
    }
  }
}

// ============================================================================
// Web Audio Master Graph:
//   [sfxGain, (trackGainA, trackGainB -> musicGain)] -> masterGain -> compressor -> dest
// ============================================================================

interface AudioGraph {
  ctx: AudioContext;
  sfxGain: GainNode;
  musicGain: GainNode;
  trackGainA: GainNode;
  trackGainB: GainNode;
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
    const trackGainA = ctx.createGain();
    const trackGainB = ctx.createGain();
    const masterGain = ctx.createGain();
    const compressor = ctx.createDynamicsCompressor();

    compressor.threshold.setValueAtTime(-10, ctx.currentTime);
    compressor.knee.setValueAtTime(12, ctx.currentTime);
    compressor.ratio.setValueAtTime(4, ctx.currentTime);
    compressor.attack.setValueAtTime(0.005, ctx.currentTime);
    compressor.release.setValueAtTime(0.14, ctx.currentTime);

    sfxGain.gain.setValueAtTime(computeSfxGainValue(), ctx.currentTime);
    musicGain.gain.setValueAtTime(computeMusicGainValue(), ctx.currentTime);
    trackGainA.gain.setValueAtTime(0, ctx.currentTime);
    trackGainB.gain.setValueAtTime(0, ctx.currentTime);
    masterGain.gain.setValueAtTime(computeMasterGainValue(), ctx.currentTime);

    trackGainA.connect(musicGain);
    trackGainB.connect(musicGain);
    sfxGain.connect(masterGain);
    musicGain.connect(masterGain);
    masterGain.connect(compressor);
    compressor.connect(ctx.destination);

    graph = {
      ctx,
      sfxGain,
      musicGain,
      trackGainA,
      trackGainB,
      masterGain,
      compressor,
    };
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
// Procedural Music Engine (Dual-Bus Crossfade, Auto Classical Cycle, Zero Leaks)
// ============================================================================

type TrackBusSlot = 'A' | 'B';

interface ActiveMusicLayer {
  slot: TrackBusSlot;
  trackId: Exclude<ActiveTrackId, null>;
  busGain: GainNode;
  stopSequencing: () => void;
  dispose: () => void;
}

const slotLayers: Record<TrackBusSlot, ActiveMusicLayer | null> = {
  A: null,
  B: null,
};
const slotCleanupTimers: Record<TrackBusSlot, number | null> = {
  A: null,
  B: null,
};

let activeSlot: TrackBusSlot = 'A';
let activeMusicLayer: ActiveMusicLayer | null = null;
let rotationTimerId: number | null = null;

function clearSlotCleanupTimer(slot: TrackBusSlot): void {
  const timerId = slotCleanupTimers[slot];
  if (timerId !== null) {
    window.clearTimeout(timerId);
    slotCleanupTimers[slot] = null;
  }
}

function disposeSlotImmediately(slot: TrackBusSlot): void {
  clearSlotCleanupTimer(slot);
  const existing = slotLayers[slot];
  if (existing) {
    slotLayers[slot] = null;
    existing.stopSequencing();
    existing.dispose();
  }
}

function fadeOutAndDisposeLayer(layer: ActiveMusicLayer, fadeSec: number): void {
  const { slot, busGain } = layer;
  clearSlotCleanupTimer(slot);

  const g = graph;
  if (!g) {
    layer.stopSequencing();
    layer.dispose();
    if (slotLayers[slot] === layer) {
      slotLayers[slot] = null;
    }
    return;
  }

  try {
    const now = g.ctx.currentTime;
    const currentGain = Math.max(0.0001, busGain.gain.value);
    busGain.gain.cancelScheduledValues(now);
    busGain.gain.setValueAtTime(currentGain, now);
    busGain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
  } catch {
    // Ignore gain ramp errors
  }

  // Keep outgoing sequencer running while busGain ramps down, then stop & dispose
  slotCleanupTimers[slot] = window.setTimeout(() => {
    slotCleanupTimers[slot] = null;
    layer.stopSequencing();
    layer.dispose();
    if (slotLayers[slot] === layer) {
      slotLayers[slot] = null;
    }
  }, Math.ceil(fadeSec * 1000) + 80);
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// ---- Style 1: Nocturno de Cámara (Felt Piano + Filtered Cello Pad in D minor, 4/4) ----
function createNocturneLayer(
  g: AudioGraph,
  slot: TrackBusSlot,
  busGain: GainNode,
): ActiveMusicLayer {
  const { ctx } = g;
  const now = ctx.currentTime;

  const layerGain = ctx.createGain();
  layerGain.gain.setValueAtTime(1, now);
  layerGain.connect(busGain);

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
    altArpSixth?: number;
    melody: ReadonlyArray<number | null>;
    altMelody: ReadonlyArray<number | null>;
  }> = [
    // Bar 0: Dm
    {
      celloMidi: 38,
      arp: [50, 57, 62, 57, 50, 57, 65, 57],
      altArpSixth: 69,
      melody: [69, null, 72, null, 70, 69, 65, null],
      altMelody: [69, null, 74, null, 72, 70, 69, null],
    },
    // Bar 1: Bb
    {
      celloMidi: 34,
      arp: [46, 53, 58, 53, 46, 53, 62, 53],
      altArpSixth: 65,
      melody: [67, null, 69, null, 70, null, 65, null],
      altMelody: [67, 69, 70, null, 74, null, 70, 69],
    },
    // Bar 2: Gm
    {
      celloMidi: 31,
      arp: [43, 50, 55, 50, 43, 50, 58, 50],
      altArpSixth: 62,
      melody: [67, null, 70, null, 69, 67, 65, null],
      altMelody: [67, null, 70, 72, 70, 69, 67, null],
    },
    // Bar 3: A7
    {
      celloMidi: 33,
      arp: [45, 52, 55, 52, 45, 52, 61, 52],
      altArpSixth: 64,
      melody: [64, null, 67, null, 69, null, 61, null],
      altMelody: [64, null, 67, 69, 70, 69, 64, 61],
    },
    // Bar 4: Dm
    {
      celloMidi: 38,
      arp: [50, 57, 62, 57, 50, 57, 65, 57],
      altArpSixth: 69,
      melody: [62, null, 69, null, 74, null, 72, 70],
      altMelody: [65, null, 69, 72, 74, null, 76, 74],
    },
    // Bar 5: F
    {
      celloMidi: 41,
      arp: [48, 53, 57, 53, 48, 53, 60, 53],
      altArpSixth: 65,
      melody: [69, null, 72, null, 77, null, 76, 72],
      altMelody: [69, 72, 77, null, 76, 74, 72, null],
    },
    // Bar 6: C
    {
      celloMidi: 36,
      arp: [48, 55, 60, 55, 48, 55, 64, 55],
      altArpSixth: 67,
      melody: [72, null, 74, null, 72, 70, 67, null],
      altMelody: [72, null, 76, null, 74, 72, 70, 67],
    },
    // Bar 7: A7
    {
      celloMidi: 33,
      arp: [45, 52, 57, 52, 45, 52, 61, 55],
      altArpSixth: 64,
      melody: [69, null, 67, 65, 64, null, 61, null],
      altMelody: [69, null, 67, null, 65, 64, 61, null],
    },
  ];

  let stepIndex = 0;
  let phraseIndex = 0;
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

  const playCelloPad = (midi: number, durationSec: number, breathLevel: number) => {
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
    filter.frequency.linearRampToValueAtTime(360 + breathLevel * 40, t + durationSec * 0.45);
    filter.frequency.linearRampToValueAtTime(240, t + durationSec);
    filter.Q.setValueAtTime(1.1, t);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.125 + breathLevel * 0.02, t + 0.75);
    env.gain.setValueAtTime(0.11 + breathLevel * 0.015, t + durationSec - 0.75);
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
      const useVariation = phraseIndex % 2 === 1;
      const useDeepColor = phraseIndex % 4 === 2;

      if (beatInBar === 0) {
        playCelloPad(bar.celloMidi, (stepDurationMs * 8) / 1000, useVariation ? 0.8 : 0.2);
        // Subtle fifth cello breath on phrase 3 of 4 for warmth
        if (useDeepColor && barIdx % 2 === 0) {
          playCelloPad(bar.celloMidi + 7, (stepDurationMs * 8) / 1000, -0.4);
        }
      }

      const arpNote =
        useVariation && beatInBar === 6 && bar.altArpSixth !== undefined
          ? bar.altArpSixth
          : bar.arp[beatInBar];
      const humanize = 0.94 + ((stepIndex * 7 + phraseIndex * 3) % 5) * 0.025;
      const arpVel =
        (beatInBar === 0 ? 0.135 : beatInBar === 4 ? 0.11 : 0.08) * humanize;
      playFeltPianoNote(arpNote, arpVel, 1.35);

      const melSource = useVariation ? bar.altMelody : bar.melody;
      const melNote = melSource[beatInBar];
      if (melNote !== null) {
        playFeltPianoNote(melNote, 0.145 * humanize, 1.85);
      }

      const nextStep = stepIndex + 1;
      if (nextStep >= bars.length * 8) {
        stepIndex = 0;
        phraseIndex += 1;
      } else {
        stepIndex = nextStep;
      }
    } catch {
      // Ignore step scheduling errors
    }
  };

  tick();
  const intervalId = window.setInterval(tick, stepDurationMs);

  return {
    slot,
    trackId: 'nocturne',
    busGain,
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

// ---- Style 2: Barcarola de Medianoche (Romantic E minor 6/8, Felt Piano + Singing String) ----
function createBarcarolleLayer(
  g: AudioGraph,
  slot: TrackBusSlot,
  busGain: GainNode,
): ActiveMusicLayer {
  const { ctx } = g;
  const now = ctx.currentTime;

  const layerGain = ctx.createGain();
  layerGain.gain.setValueAtTime(1, now);
  layerGain.connect(busGain);

  // Warm chamber reverb network (dual damped delays for spacious river-night depth)
  const dryBus = ctx.createGain();
  dryBus.gain.setValueAtTime(0.82, now);
  dryBus.connect(layerGain);

  const delayA = ctx.createDelay(1.0);
  delayA.delayTime.setValueAtTime(0.31, now);
  const delayB = ctx.createDelay(1.0);
  delayB.delayTime.setValueAtTime(0.47, now);

  const reverbFilter = ctx.createBiquadFilter();
  reverbFilter.type = 'lowpass';
  reverbFilter.frequency.setValueAtTime(1450, now);

  const feedbackA = ctx.createGain();
  feedbackA.gain.setValueAtTime(0.32, now);
  const feedbackB = ctx.createGain();
  feedbackB.gain.setValueAtTime(0.28, now);

  const wetBus = ctx.createGain();
  wetBus.gain.setValueAtTime(0.34, now);

  delayA.connect(reverbFilter);
  delayB.connect(reverbFilter);
  reverbFilter.connect(feedbackA);
  reverbFilter.connect(feedbackB);
  feedbackA.connect(delayB);
  feedbackB.connect(delayA);
  reverbFilter.connect(wetBus);
  wetBus.connect(layerGain);

  // Gentle vibrato LFO shared for the singing string voice
  const vibratoLfo = ctx.createOscillator();
  vibratoLfo.type = 'sine';
  vibratoLfo.frequency.setValueAtTime(4.7, now);
  vibratoLfo.start(now);

  // Em -> C -> Am -> B7 -> G -> D -> Am -> B7 (8 bars, 6 eighth-notes per bar = 48 steps in 6/8)
  const bars: ReadonlyArray<{
    bassMidi: number;
    arp: readonly [number, number, number, number, number, number];
    melodyA: ReadonlyArray<number | null>;
    melodyB: ReadonlyArray<number | null>;
    pianoDuets: ReadonlyArray<number | null>;
  }> = [
    // Bar 0: Em (E2-B2-E3-G3-B3-E3)
    {
      bassMidi: 40,
      arp: [40, 47, 52, 55, 59, 52],
      melodyA: [71, null, 76, 79, null, 78],
      melodyB: [71, 74, 76, 79, 78, 76],
      pianoDuets: [null, null, null, 67, null, null],
    },
    // Bar 1: C (C2-G2-C3-E3-G3-C3)
    {
      bassMidi: 36,
      arp: [36, 43, 48, 52, 55, 48],
      melodyA: [76, null, 74, 72, null, 71],
      melodyB: [79, null, 76, 72, 74, 72],
      pianoDuets: [null, null, null, 64, null, null],
    },
    // Bar 2: Am
    {
      bassMidi: 45,
      arp: [45, 52, 57, 60, 57, 52],
      melodyA: [72, null, 76, 74, null, 72],
      melodyB: [72, 74, 76, 81, 79, 76],
      pianoDuets: [null, null, null, 69, null, null],
    },
    // Bar 3: B7
    {
      bassMidi: 47,
      arp: [47, 54, 57, 63, 57, 54],
      melodyA: [71, null, null, 69, null, 66],
      melodyB: [75, null, 76, 75, null, 71],
      pianoDuets: [null, null, null, 66, null, null],
    },
    // Bar 4: G
    {
      bassMidi: 43,
      arp: [43, 50, 55, 59, 62, 55],
      melodyA: [71, null, 74, 79, null, 78],
      melodyB: [74, null, 79, 83, null, 79],
      pianoDuets: [null, null, null, 71, null, null],
    },
    // Bar 5: D
    {
      bassMidi: 38,
      arp: [38, 45, 50, 54, 57, 50],
      melodyA: [78, null, 74, 76, null, 74],
      melodyB: [78, 81, 78, 74, 76, 74],
      pianoDuets: [null, null, null, 69, null, null],
    },
    // Bar 6: Am
    {
      bassMidi: 45,
      arp: [45, 52, 57, 60, 64, 57],
      melodyA: [72, null, 76, 74, null, 72],
      melodyB: [76, null, 79, 76, 74, 72],
      pianoDuets: [null, null, null, 67, null, null],
    },
    // Bar 7: B7
    {
      bassMidi: 47,
      arp: [47, 54, 59, 63, 57, 54],
      melodyA: [75, null, 78, 76, null, 75],
      melodyB: [75, null, 71, 69, null, 66],
      pianoDuets: [null, null, null, 66, null, 63],
    },
  ];

  let stepIndex = 0;
  let phraseIndex = 0;
  let stopped = false;

  const playWarmFeltNote = (midi: number, velocity: number, durationSec: number) => {
    if (stopped) return;
    const t = ctx.currentTime + 0.015;
    const freq = midiToFreq(midi);

    const tri = ctx.createOscillator();
    tri.type = 'triangle';
    tri.frequency.setValueAtTime(freq, t);

    const sine = ctx.createOscillator();
    sine.type = 'sine';
    sine.frequency.setValueAtTime(freq * 1.0014, t);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(2050, freq * 2.6 + 420), t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(340, freq * 1.2), t + durationSec);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(velocity, t + 0.025);
    env.gain.exponentialRampToValueAtTime(velocity * 0.38, t + durationSec * 0.38);
    env.gain.exponentialRampToValueAtTime(0.0001, t + durationSec);

    tri.connect(filter);
    sine.connect(filter);
    filter.connect(env);
    env.connect(dryBus);
    env.connect(delayA);

    tri.start(t);
    sine.start(t);
    tri.stop(t + durationSec + 0.05);
    sine.stop(t + durationSec + 0.05);
  };

  const playSingingString = (midi: number, durationSec: number, velocity: number) => {
    if (stopped) return;
    const t = ctx.currentTime + 0.015;
    const freq = midiToFreq(midi);

    const saw = ctx.createOscillator();
    saw.type = 'sawtooth';
    saw.frequency.setValueAtTime(freq, t);

    const tri = ctx.createOscillator();
    tri.type = 'triangle';
    tri.frequency.setValueAtTime(freq * 0.9988, t);

    const vibGain = ctx.createGain();
    vibGain.gain.setValueAtTime(0, t);
    vibGain.gain.linearRampToValueAtTime(2.3, t + Math.min(0.45, durationSec * 0.5));
    vibratoLfo.connect(vibGain);
    vibGain.connect(saw.frequency);
    vibGain.connect(tri.frequency);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(620, t);
    filter.frequency.linearRampToValueAtTime(1280, t + Math.min(0.35, durationSec * 0.4));
    filter.frequency.exponentialRampToValueAtTime(520, t + durationSec);
    filter.Q.setValueAtTime(0.95, t);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(velocity, t + 0.11);
    env.gain.setValueAtTime(velocity * 0.85, t + Math.max(0.14, durationSec * 0.68));
    env.gain.exponentialRampToValueAtTime(0.0001, t + durationSec + 0.08);

    const sawGain = ctx.createGain();
    sawGain.gain.setValueAtTime(0.45, t);
    const triGain = ctx.createGain();
    triGain.gain.setValueAtTime(0.7, t);

    saw.connect(sawGain);
    tri.connect(triGain);
    sawGain.connect(filter);
    triGain.connect(filter);
    filter.connect(env);
    env.connect(dryBus);
    env.connect(delayB);

    saw.start(t);
    tri.start(t);
    saw.stop(t + durationSec + 0.14);
    tri.stop(t + durationSec + 0.14);

    window.setTimeout(() => {
      try {
        vibratoLfo.disconnect(vibGain);
        vibGain.disconnect();
      } catch {
        // Ignore cleanup after dispose
      }
    }, Math.ceil((durationSec + 0.2) * 1000));
  };

  const playBassBreath = (midi: number, durationSec: number) => {
    if (stopped) return;
    const t = ctx.currentTime + 0.015;
    const freq = midiToFreq(midi);

    const sine = ctx.createOscillator();
    sine.type = 'sine';
    sine.frequency.setValueAtTime(freq, t);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.14, t + 0.35);
    env.gain.exponentialRampToValueAtTime(0.0001, t + durationSec + 0.1);

    sine.connect(env);
    env.connect(layerGain);
    sine.start(t);
    sine.stop(t + durationSec + 0.16);
  };

  const stepDurationMs = 340; // Flowing 6/8 barcarolle (~58.8 BPM dotted quarter)

  const tick = () => {
    if (stopped || ctx.state !== 'running') return;
    try {
      const barIdx = Math.floor(stepIndex / 6) % bars.length;
      const beatInBar = stepIndex % 6;
      const bar = bars[barIdx];
      const useAltPhrase = phraseIndex % 2 === 1;

      if (beatInBar === 0) {
        playBassBreath(bar.bassMidi, (stepDurationMs * 6) / 1000);
      }

      // 6/8 rocking lilt: accent on 0 and secondary sway on 3
      const liltWeight =
        beatInBar === 0
          ? 0.132
          : beatInBar === 3
            ? 0.106
            : beatInBar === 2 || beatInBar === 5
              ? 0.072
              : 0.084;
      const breathMod = 0.94 + ((stepIndex + phraseIndex * 2) % 4) * 0.025;
      playWarmFeltNote(bar.arp[beatInBar], liltWeight * breathMod, 1.15);

      const melLine = useAltPhrase ? bar.melodyB : bar.melodyA;
      const melNote = melLine[beatInBar];
      if (melNote !== null) {
        // Measure hold length until next non-null melody note or bar end
        let holdSteps = 1;
        for (let i = beatInBar + 1; i < 6; i += 1) {
          if (melLine[i] !== null) break;
          holdSteps += 1;
        }
        const melDur = (holdSteps * stepDurationMs) / 1000 + 0.16;
        playSingingString(melNote, melDur, 0.115 * breathMod);
      }

      const duetNote = bar.pianoDuets[beatInBar];
      if (duetNote !== null && phraseIndex % 3 !== 2) {
        playWarmFeltNote(duetNote, 0.082, 1.3);
      }

      const nextStep = stepIndex + 1;
      if (nextStep >= bars.length * 6) {
        stepIndex = 0;
        phraseIndex += 1;
      } else {
        stepIndex = nextStep;
      }
    } catch {
      // Ignore step scheduling errors
    }
  };

  tick();
  const intervalId = window.setInterval(tick, stepDurationMs);

  return {
    slot,
    trackId: 'barcarolle',
    busGain,
    stopSequencing: () => {
      stopped = true;
      window.clearInterval(intervalId);
    },
    dispose: () => {
      stopped = true;
      window.clearInterval(intervalId);
      try {
        vibratoLfo.stop();
      } catch {
        // Ignore already stopped
      }
      for (const n of [
        vibratoLfo,
        feedbackA,
        feedbackB,
        reverbFilter,
        delayA,
        delayB,
        wetBus,
        dryBus,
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

// ---- Style 3: Crónica de 8-Bits (Melancholic Nocturnal Retro Strategy in D minor) ----
function createChiptuneLayer(
  g: AudioGraph,
  slot: TrackBusSlot,
  busGain: GainNode,
): ActiveMusicLayer {
  const { ctx } = g;
  const now = ctx.currentTime;

  const layerGain = ctx.createGain();
  layerGain.gain.setValueAtTime(1, now);
  layerGain.connect(busGain);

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
    slot,
    trackId: 'chiptune',
    busGain,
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

// ---- Style 4: Archivo de Medianoche (Warm LFO Drones + River/Vinyl Murmur + Pendulum) ----
function createArchiveLayer(
  g: AudioGraph,
  slot: TrackBusSlot,
  busGain: GainNode,
): ActiveMusicLayer {
  const { ctx } = g;
  const now = ctx.currentTime;

  const layerGain = ctx.createGain();
  layerGain.gain.setValueAtTime(1, now);
  layerGain.connect(busGain);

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
    slot,
    trackId: 'archive',
    busGain,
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

function createMusicLayerForTrack(
  trackId: Exclude<ActiveTrackId, null>,
  g: AudioGraph,
  slot: TrackBusSlot,
  busGain: GainNode,
): ActiveMusicLayer {
  switch (trackId) {
    case 'nocturne':
      return createNocturneLayer(g, slot, busGain);
    case 'barcarolle':
      return createBarcarolleLayer(g, slot, busGain);
    case 'chiptune':
      return createChiptuneLayer(g, slot, busGain);
    case 'archive':
      return createArchiveLayer(g, slot, busGain);
  }
}

function clearRotationTimer(): void {
  if (rotationTimerId !== null) {
    window.clearTimeout(rotationTimerId);
    rotationTimerId = null;
  }
}

function shouldAutoRotateClassical(): boolean {
  const inClassical =
    settings.musicStyle === 'classical_cycle' ||
    (settings.autoRotateClassical &&
      (settings.musicStyle === 'nocturne' || settings.musicStyle === 'barcarolle'));
  return (
    audioUnlocked &&
    graph !== null &&
    graph.ctx.state === 'running' &&
    !settings.muted &&
    settings.musicPlaying &&
    inClassical
  );
}

function scheduleRotationTimer(): void {
  clearRotationTimer();
  if (!shouldAutoRotateClassical() || typeof window === 'undefined') {
    return;
  }

  rotationTimerId = window.setTimeout(() => {
    rotationTimerId = null;
    if (!shouldAutoRotateClassical()) return;

    const nextClassical: ClassicalTrackId =
      currentClassicalTrack === 'nocturne' ? 'barcarolle' : 'nocturne';
    currentClassicalTrack = nextClassical;

    const patch: Partial<Pick<AudioSettings, 'musicStyle'>> =
      settings.musicStyle === 'nocturne' || settings.musicStyle === 'barcarolle'
        ? { musicStyle: nextClassical }
        : {};

    updateSettings(patch, {
      fadeSec: AUTO_ROTATE_CROSSFADE_SEC,
      resetRotationTimer: true,
    });
  }, AUTO_ROTATE_INTERVAL_MS);
}

function resolveTargetTrackId(): ActiveTrackId {
  if (
    !audioUnlocked ||
    graph === null ||
    graph.ctx.state !== 'running' ||
    settings.muted ||
    !settings.musicPlaying ||
    settings.musicStyle === 'off'
  ) {
    return null;
  }
  return settings.musicStyle === 'classical_cycle'
    ? currentClassicalTrack
    : settings.musicStyle;
}

function syncMusicEngine(
  fadeSec: number = MANUAL_CROSSFADE_SEC,
  resetRotationTimer: boolean = false,
): void {
  const targetTrackId = resolveTargetTrackId();

  if (targetTrackId === null) {
    clearRotationTimer();
    if (activeMusicLayer) {
      const outgoing = activeMusicLayer;
      activeMusicLayer = null;
      fadeOutAndDisposeLayer(outgoing, fadeSec);
    }
    return;
  }

  if (activeMusicLayer && activeMusicLayer.trackId === targetTrackId) {
    if (resetRotationTimer || rotationTimerId === null) {
      scheduleRotationTimer();
    }
    return;
  }

  if (!graph) return;

  const outgoing = activeMusicLayer;
  const nextSlot: TrackBusSlot = outgoing ? (outgoing.slot === 'A' ? 'B' : 'A') : activeSlot;
  activeSlot = nextSlot;

  // Ensure incoming bus slot has no stale layer from a rapid prior crossfade
  disposeSlotImmediately(nextSlot);

  if (outgoing) {
    activeMusicLayer = null;
    fadeOutAndDisposeLayer(outgoing, fadeSec);
  }

  const incomingBus = nextSlot === 'A' ? graph.trackGainA : graph.trackGainB;
  try {
    const now = graph.ctx.currentTime;
    incomingBus.gain.cancelScheduledValues(now);
    incomingBus.gain.setValueAtTime(0.0001, now);
    incomingBus.gain.linearRampToValueAtTime(1, now + fadeSec);

    const nextLayer = createMusicLayerForTrack(targetTrackId, graph, nextSlot, incomingBus);
    slotLayers[nextSlot] = nextLayer;
    activeMusicLayer = nextLayer;
  } catch {
    activeMusicLayer = null;
  }

  if (resetRotationTimer || rotationTimerId === null) {
    scheduleRotationTimer();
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
  updateSettings({ muted }, { resetRotationTimer: !muted });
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
  if (style === 'classical_cycle') {
    updateSettings(
      { musicStyle: 'classical_cycle', autoRotateClassical: true },
      { fadeSec: MANUAL_CROSSFADE_SEC, resetRotationTimer: true },
    );
    return;
  }
  if (style === 'nocturne' || style === 'barcarolle') {
    currentClassicalTrack = style;
    updateSettings(
      { musicStyle: style, autoRotateClassical: false },
      { fadeSec: MANUAL_CROSSFADE_SEC, resetRotationTimer: true },
    );
    return;
  }
  updateSettings(
    { musicStyle: style },
    { fadeSec: MANUAL_CROSSFADE_SEC, resetRotationTimer: true },
  );
}

export function setAutoRotateClassical(enabled: boolean): void {
  if (enabled) {
    if (settings.musicStyle === 'nocturne' || settings.musicStyle === 'barcarolle') {
      currentClassicalTrack = settings.musicStyle;
      updateSettings(
        { musicStyle: 'classical_cycle', autoRotateClassical: true },
        { fadeSec: MANUAL_CROSSFADE_SEC, resetRotationTimer: true },
      );
      return;
    }
    updateSettings(
      { autoRotateClassical: true },
      { fadeSec: MANUAL_CROSSFADE_SEC, resetRotationTimer: true },
    );
    return;
  }

  if (settings.musicStyle === 'classical_cycle') {
    updateSettings(
      { musicStyle: currentClassicalTrack, autoRotateClassical: false },
      { fadeSec: MANUAL_CROSSFADE_SEC, resetRotationTimer: true },
    );
    return;
  }

  updateSettings(
    { autoRotateClassical: false },
    { fadeSec: MANUAL_CROSSFADE_SEC, resetRotationTimer: true },
  );
}

export function nextClassicalPiece(): void {
  unlockAudio();
  const nextClassical: ClassicalTrackId =
    currentClassicalTrack === 'nocturne' ? 'barcarolle' : 'nocturne';
  currentClassicalTrack = nextClassical;

  if (settings.musicStyle === 'classical_cycle') {
    updateSettings(
      { musicPlaying: true },
      { fadeSec: SKIP_CLASSICAL_CROSSFADE_SEC, resetRotationTimer: true },
    );
    return;
  }

  if (settings.musicStyle === 'nocturne' || settings.musicStyle === 'barcarolle') {
    updateSettings(
      { musicStyle: nextClassical, musicPlaying: true },
      { fadeSec: SKIP_CLASSICAL_CROSSFADE_SEC, resetRotationTimer: true },
    );
    return;
  }

  updateSettings(
    {
      musicStyle: settings.autoRotateClassical ? 'classical_cycle' : nextClassical,
      musicPlaying: true,
    },
    { fadeSec: SKIP_CLASSICAL_CROSSFADE_SEC, resetRotationTimer: true },
  );
}

export function setMusicPlaying(playing: boolean): void {
  if (playing) {
    unlockAudio();
  }
  updateSettings(
    { musicPlaying: playing },
    { fadeSec: MANUAL_CROSSFADE_SEC, resetRotationTimer: true },
  );
}

export function toggleMusicPlayback(): void {
  if (settings.musicStyle === 'off') {
    unlockAudio();
    updateSettings(
      {
        musicStyle: settings.autoRotateClassical
          ? 'classical_cycle'
          : currentClassicalTrack,
        musicPlaying: true,
      },
      { fadeSec: MANUAL_CROSSFADE_SEC, resetRotationTimer: true },
    );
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
