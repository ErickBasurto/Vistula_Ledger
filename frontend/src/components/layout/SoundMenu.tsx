import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  BellRing,
  Disc3,
  Gamepad2,
  Moon,
  Music2,
  Pause,
  Play,
  Repeat,
  SkipForward,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  Waves,
} from 'lucide-react';

import {
  getAudioSettings,
  nextClassicalPiece,
  playSoundTestSequence,
  playUiClick,
  setAutoRotateClassical,
  setMasterVolume,
  setMusicPlaying,
  setMusicStyle,
  setMusicVolume,
  setMuted,
  setSfxVolume,
  subscribeAudio,
  toggleMusicPlayback,
  unlockAudio,
} from '../../lib/audio';
import type { MusicStyle } from '../../lib/audio';
import { cn } from '../../lib/cn';

interface MusicOptionDef {
  id: MusicStyle;
  label: string;
  subtitle: string;
  icon: typeof Music2;
}

const MUSIC_OPTIONS: readonly MusicOptionDef[] = [
  {
    id: 'classical_cycle',
    label: 'Ciclo Clásico',
    subtitle: 'Alterna Nocturno y Barcarola cada ~3.5 min con crossfade',
    icon: Repeat,
  },
  {
    id: 'nocturne',
    label: 'Nocturno de Cámara',
    subtitle: 'Piano fieltro y violonchelo en Re menor · 4/4',
    icon: Music2,
  },
  {
    id: 'barcarolle',
    label: 'Barcarola de Medianoche',
    subtitle: 'Obra romántica ondulante en Mi menor · 6/8',
    icon: Waves,
  },
  {
    id: 'chiptune',
    label: 'Crónica de 8-Bits',
    subtitle: 'Caja de música retro de posguerra',
    icon: Gamepad2,
  },
  {
    id: 'archive',
    label: 'Archivo de Medianoche',
    subtitle: 'Drones suaves, murmullo del río y péndulo',
    icon: Moon,
  },
  {
    id: 'off',
    label: 'Sin música',
    subtitle: 'Solo efectos de escritorio',
    icon: VolumeX,
  },
];

interface VolumeSliderProps {
  id: string;
  label: string;
  value: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}

function VolumeSlider({
  id,
  label,
  value,
  disabled = false,
  onChange,
}: VolumeSliderProps) {
  const pct = Math.round(value * 100);

  return (
    <div className={cn('space-y-1', disabled && 'opacity-50')}>
      <div className="flex items-center justify-between text-[11px]">
        <label htmlFor={id} className="font-medium tracking-wide text-[#e7dcc6]">
          {label}
        </label>
        <span className="font-mono text-[11px] font-semibold tabular-nums text-[#c99348]">
          {pct}%
        </span>
      </div>
      <div className="relative flex h-4 items-center">
        <input
          id={id}
          type="range"
          min={0}
          max={100}
          step={1}
          value={pct}
          onPointerDown={() => unlockAudio()}
          onChange={(e) => onChange(Number(e.target.value) / 100)}
          aria-label={label}
          className="h-1.5 w-full cursor-pointer appearance-none rounded-full accent-[#c99348] focus:outline-none focus:ring-1 focus:ring-[#c99348]/60"
          style={{
            background: `linear-gradient(90deg, #c99348 0%, #c99348 ${pct}%, rgba(182, 167, 141, 0.22) ${pct}%, rgba(182, 167, 141, 0.22) 100%)`,
          }}
        />
      </div>
    </div>
  );
}

function MusicEqualizerBars({ active }: { active: boolean }) {
  return (
    <span
      aria-hidden="true"
      className="inline-flex h-3 items-end gap-[2px]"
    >
      <span
        className={cn(
          'w-[2px] rounded-full bg-[#c99348] transition-all duration-300',
          active ? 'h-2.5 animate-pulse' : 'h-1 opacity-40',
        )}
      />
      <span
        className={cn(
          'w-[2px] rounded-full bg-[#e3b067] transition-all duration-300',
          active ? 'h-3 animate-pulse [animation-delay:160ms]' : 'h-1.5 opacity-40',
        )}
      />
      <span
        className={cn(
          'w-[2px] rounded-full bg-[#c99348] transition-all duration-300',
          active ? 'h-2 animate-pulse [animation-delay:320ms]' : 'h-1 opacity-40',
        )}
      />
    </span>
  );
}

export function SoundMenu() {
  const settings = useSyncExternalStore(subscribeAudio, getAudioSettings);
  const [open, setOpen] = useState(false);
  const [isTesting, setIsTesting] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const testTimerRef = useRef<number | null>(null);

  const isMusicAudible =
    !settings.muted &&
    settings.musicPlaying &&
    settings.musicStyle !== 'off' &&
    settings.masterVolume > 0.001 &&
    settings.musicVolume > 0.001;

  const isClassicalMode =
    settings.musicStyle === 'classical_cycle' ||
    settings.musicStyle === 'nocturne' ||
    settings.musicStyle === 'barcarolle';

  const canNextClassical =
    isClassicalMode && settings.musicPlaying && !settings.muted;

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (containerRef.current && target && !containerRef.current.contains(target)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  useEffect(() => {
    return () => {
      if (testTimerRef.current !== null) {
        window.clearTimeout(testTimerRef.current);
      }
    };
  }, []);

  const handleToggleOpen = () => {
    unlockAudio();
    playUiClick();
    setOpen((prev) => !prev);
  };

  const handleToggleMasterMute = () => {
    const nextMuted = !settings.muted;
    setMuted(nextMuted);
    if (!nextMuted) {
      playUiClick();
    }
  };

  const handleSelectStyle = (style: MusicStyle) => {
    unlockAudio();
    setMusicStyle(style);
    if (style !== 'off' && !settings.musicPlaying) {
      setMusicPlaying(true);
    }
    playUiClick();
  };

  const handleTogglePlayback = () => {
    unlockAudio();
    toggleMusicPlayback();
    playUiClick();
  };

  const handleNextClassical = () => {
    unlockAudio();
    nextClassicalPiece();
    playUiClick();
  };

  const handleToggleAutoRotate = () => {
    unlockAudio();
    setAutoRotateClassical(!settings.autoRotateClassical);
    playUiClick();
  };

  const handleTestEffects = () => {
    if (settings.muted) {
      setMuted(false);
    }
    playSoundTestSequence();
    setIsTesting(true);
    if (testTimerRef.current !== null) {
      window.clearTimeout(testTimerRef.current);
    }
    testTimerRef.current = window.setTimeout(() => {
      setIsTesting(false);
      testTimerRef.current = null;
    }, 1150);
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        data-tour="sound-menu-trigger"
        onClick={handleToggleOpen}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={settings.muted ? 'Sonido silenciado · Abrir menú de sonido' : 'Abrir menú de sonido'}
        title={
          settings.muted
            ? 'Audio silenciado · Clic para abrir consola de sonido'
            : isMusicAudible
              ? `Sonando: ${settings.activeTrackLabel || 'En silencio'} · Clic para configurar`
              : 'Sonido activo · Clic para configurar'
        }
        className={cn(
          'inline-flex shrink-0 items-center gap-1.5 rounded-sm border px-2 py-1 text-xs transition',
          open
            ? 'border-[#c99348]/75 bg-[#241e17] text-[#e7dcc6] shadow-[0_0_12px_-4px_rgba(201,147,72,0.55)]'
            : settings.muted
              ? 'border-[#b6a78d]/25 bg-[#151311] text-[#b6a78d] hover:border-[#c99348]/50 hover:text-[#e7dcc6]'
              : 'border-[#c99348]/35 bg-[#151311] text-[#e7dcc6] hover:border-[#c99348]/65 hover:text-[#f5ebd8]',
        )}
      >
        {settings.muted ? (
          <VolumeX className="h-3.5 w-3.5 shrink-0 text-[#b6a78d]" />
        ) : (
          <Volume2 className="h-3.5 w-3.5 shrink-0 text-[#c99348]" />
        )}
        {isMusicAudible && <MusicEqualizerBars active />}
        <span className="hidden 2xl:inline">
          {settings.muted ? 'Silencio' : 'Sonido'}
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Menú de sonido y música"
          className="archival-popover absolute right-0 top-[calc(100%+8px)] z-50 max-h-[calc(100vh-70px)] w-[340px] overflow-y-auto rounded-sm border border-[#c99348]/35 p-3.5 text-[#e7dcc6]"
        >
          {/* Cabecera con interruptor maestro */}
          <div className="flex items-center justify-between gap-2 pb-2.5">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-sm border border-[#c99348]/40 bg-[#1c1916] text-[#c99348]">
                <SlidersHorizontal className="h-3.5 w-3.5" />
              </div>
              <div className="leading-tight">
                <h3 className="font-serif text-base font-semibold tracking-wide text-[#e7dcc6]">
                  Sonido de Archivo
                </h3>
                <p className="text-[10px] uppercase tracking-wider text-[#b6a78d]/80">
                  Síntesis local Web Audio
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={!settings.muted}
              onClick={handleToggleMasterMute}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-sm border px-2 py-1 text-[11px] font-medium transition',
                settings.muted
                  ? 'border-[#8f2d2a]/60 bg-[#2a1211]/85 text-[#f0b4b0] hover:border-[#b94440]'
                  : 'border-emerald-700/45 bg-emerald-950/35 text-emerald-300 hover:border-emerald-500/60',
              )}
            >
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  settings.muted ? 'bg-[#d96b66]' : 'bg-emerald-400',
                )}
              />
              <span>{settings.muted ? 'Silencio' : 'Activo'}</span>
            </button>
          </div>

          <div className="archival-rule mb-3" />

          {/* Bloque "Sonando ahora" */}
          <div className="rounded-sm border border-[#c99348]/25 bg-[#12100e]/90 p-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-widest text-[#b6a78d]">
                    Sonando ahora
                  </span>
                  {settings.musicStyle === 'classical_cycle' && isMusicAudible && (
                    <span className="rounded-sm border border-[#c99348]/30 bg-[#251f18] px-1 py-0.5 font-mono text-[9px] text-[#c99348]">
                      Ciclo
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex items-center gap-2">
                  {isMusicAudible ? (
                    <Disc3 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#c99348] [animation-duration:4s]" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5 shrink-0 text-[#b6a78d]/60" />
                  )}
                  <span className="truncate font-serif text-sm font-semibold text-[#f5ebd8]">
                    {settings.activeTrackLabel || 'En silencio'}
                  </span>
                </div>
              </div>
              <MusicEqualizerBars active={isMusicAudible} />
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={handleTogglePlayback}
                disabled={settings.musicStyle === 'off'}
                className={cn(
                  'inline-flex items-center justify-center gap-1.5 rounded-sm border px-2 py-1.5 text-[11px] font-medium transition disabled:cursor-not-allowed disabled:opacity-45',
                  isMusicAudible
                    ? 'border-[#c99348]/65 bg-[#261f16] text-[#e9c589] hover:border-[#e3b067]'
                    : 'border-[#b6a78d]/25 bg-[#151311] text-[#e7dcc6] hover:border-[#c99348]/55 hover:text-[#c99348]',
                )}
              >
                {settings.musicPlaying && settings.musicStyle !== 'off' ? (
                  <>
                    <Pause className="h-3 w-3 shrink-0" />
                    <span>Pausar</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3 w-3 shrink-0 fill-current" />
                    <span>Reproducir</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleNextClassical}
                disabled={!canNextClassical}
                title={
                  canNextClassical
                    ? 'Cambiar suavemente entre Nocturno y Barcarola'
                    : 'Disponible cuando suena música clásica o Ciclo Clásico'
                }
                className="inline-flex items-center justify-center gap-1.5 rounded-sm border border-[#b6a78d]/25 bg-[#151311] px-2 py-1.5 text-[11px] font-medium text-[#e7dcc6] transition hover:border-[#c99348]/60 hover:text-[#c99348] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <SkipForward className="h-3 w-3 shrink-0" />
                <span>Siguiente pieza</span>
              </button>
            </div>
          </div>

          {/* Interruptor: Rotar piezas clásicas automáticamente */}
          <div className="mt-2.5 flex items-center justify-between gap-2 rounded-sm border border-[#b6a78d]/18 bg-[#12100e]/75 px-2.5 py-2">
            <div className="min-w-0 leading-tight">
              <span className="block text-[11px] font-medium text-[#e7dcc6]">
                Rotar piezas clásicas automáticamente
              </span>
              <span className="block text-[10px] text-[#b6a78d]/75">
                Crossfade de ~5 s cada 3.5 min
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.autoRotateClassical}
              aria-label="Rotar piezas clásicas automáticamente"
              onClick={handleToggleAutoRotate}
              className={cn(
                'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors',
                settings.autoRotateClassical
                  ? 'border-[#c99348]/80 bg-[#c99348]/30'
                  : 'border-[#b6a78d]/30 bg-[#1a1714]',
              )}
            >
              <span
                className={cn(
                  'inline-block h-3.5 w-3.5 rounded-full transition-transform',
                  settings.autoRotateClassical
                    ? 'translate-x-4 bg-[#e3b067]'
                    : 'translate-x-0.5 bg-[#b6a78d]/70',
                )}
              />
            </button>
          </div>

          <div className="archival-rule my-3" />

          {/* 3 deslizadores de volumen */}
          <div className="space-y-2.5">
            <VolumeSlider
              id="sound-master-volume"
              label="Volumen general"
              value={settings.masterVolume}
              disabled={settings.muted}
              onChange={setMasterVolume}
            />
            <VolumeSlider
              id="sound-sfx-volume"
              label="Efectos (SFX)"
              value={settings.sfxVolume}
              disabled={settings.muted}
              onChange={setSfxVolume}
            />
            <VolumeSlider
              id="sound-music-volume"
              label="Música"
              value={settings.musicVolume}
              disabled={settings.muted || settings.musicStyle === 'off'}
              onChange={setMusicVolume}
            />
          </div>

          <div className="archival-rule my-3" />

          {/* Selector de estilo musical (6 opciones) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-widest text-[#b6a78d]">
                Banda sonora procedural
              </span>
              {isMusicAudible && (
                <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#c99348]">
                  <Disc3 className="h-3 w-3 animate-spin [animation-duration:4s]" />
                  <span>En curso</span>
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-1.5" role="radiogroup" aria-label="Estilo de música">
              {MUSIC_OPTIONS.map((option) => {
                const Icon = option.icon;
                const selected = settings.musicStyle === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => handleSelectStyle(option.id)}
                    className={cn(
                      'flex w-full items-center gap-2.5 rounded-sm border px-2.5 py-2 text-left transition',
                      selected
                        ? 'border-[#c99348]/70 bg-[#251f18] text-[#f5ebd8] shadow-[inset_0_1px_0_rgba(231,220,198,0.08)]'
                        : 'border-[#b6a78d]/18 bg-[#12100e]/85 text-[#e7dcc6] hover:border-[#c99348]/40 hover:bg-[#1a1714]',
                    )}
                  >
                    <div
                      className={cn(
                        'flex h-7 w-7 shrink-0 items-center justify-center rounded-sm border',
                        selected
                          ? 'border-[#c99348]/60 bg-[#c99348]/15 text-[#c99348]'
                          : 'border-[#b6a78d]/20 bg-[#181512] text-[#b6a78d]',
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0 flex-1 leading-tight">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-medium">{option.label}</span>
                        {selected && (
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#c99348]" />
                        )}
                      </div>
                      <p className="mt-0.5 text-[10px] leading-snug text-[#b6a78d]/80">
                        {option.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="archival-rule my-3" />

          {/* Probar efectos */}
          <button
            type="button"
            onClick={handleTestEffects}
            className={cn(
              'inline-flex w-full items-center justify-center gap-1.5 rounded-sm border px-2.5 py-1.5 text-[11px] font-medium transition',
              isTesting
                ? 'border-[#c99348] bg-[#c99348]/20 text-[#f5ebd8]'
                : 'border-[#b6a78d]/25 bg-[#151311] text-[#e7dcc6] hover:border-[#c99348]/60 hover:text-[#c99348]',
            )}
          >
            <BellRing className={cn('h-3.5 w-3.5 shrink-0', isTesting && 'animate-bounce text-[#c99348]')} />
            <span>{isTesting ? 'Probando…' : 'Probar efectos'}</span>
          </button>
        </div>
      )}
    </div>
  );
}
