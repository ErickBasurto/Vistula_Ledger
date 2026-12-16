import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  BellRing,
  Disc3,
  Gamepad2,
  Moon,
  Music2,
  Pause,
  Play,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';

import {
  getAudioSettings,
  playSoundTestSequence,
  playUiClick,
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
    id: 'nocturne',
    label: 'Nocturno de Cámara',
    subtitle: 'Piano y violonchelo en Re menor',
    icon: Music2,
  },
  {
    id: 'chiptune',
    label: 'Crónica de 8-Bits',
    subtitle: 'Caja de música retro nocturna',
    icon: Gamepad2,
  },
  {
    id: 'archive',
    label: 'Archivo de Medianoche',
    subtitle: 'Drones suaves, río y péndulo',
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
        onClick={handleToggleOpen}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={settings.muted ? 'Sonido silenciado · Abrir menú de sonido' : 'Abrir menú de sonido'}
        title={
          settings.muted
            ? 'Audio silenciado · Clic para abrir consola de sonido'
            : isMusicAudible
              ? 'Sonido y música activos · Clic para configurar'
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
          className="archival-popover absolute right-0 top-[calc(100%+8px)] z-50 w-[310px] rounded-sm border border-[#c99348]/35 p-3.5 text-[#e7dcc6]"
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

          {/* Selector de estilo musical */}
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
                      <p className="truncate text-[10px] text-[#b6a78d]/80">
                        {option.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="archival-rule my-3" />

          {/* Acciones: Reproducir / Pausar música + Probar efectos */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleTogglePlayback}
              disabled={settings.musicStyle === 'off'}
              className={cn(
                'inline-flex items-center justify-center gap-1.5 rounded-sm border px-2.5 py-1.5 text-[11px] font-medium transition disabled:cursor-not-allowed disabled:opacity-45',
                isMusicAudible
                  ? 'border-[#c99348]/65 bg-[#261f16] text-[#e9c589] hover:border-[#e3b067]'
                  : 'border-[#b6a78d]/25 bg-[#151311] text-[#e7dcc6] hover:border-[#c99348]/55 hover:text-[#c99348]',
              )}
            >
              {settings.musicPlaying && settings.musicStyle !== 'off' ? (
                <>
                  <Pause className="h-3.5 w-3.5 shrink-0" />
                  <span>Pausar</span>
                  <MusicEqualizerBars active={isMusicAudible} />
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 shrink-0 fill-current" />
                  <span>Reproducir</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleTestEffects}
              className={cn(
                'inline-flex items-center justify-center gap-1.5 rounded-sm border px-2.5 py-1.5 text-[11px] font-medium transition',
                isTesting
                  ? 'border-[#c99348] bg-[#c99348]/20 text-[#f5ebd8]'
                  : 'border-[#b6a78d]/25 bg-[#151311] text-[#e7dcc6] hover:border-[#c99348]/60 hover:text-[#c99348]',
              )}
            >
              <BellRing className={cn('h-3.5 w-3.5 shrink-0', isTesting && 'animate-bounce text-[#c99348]')} />
              <span>{isTesting ? 'Probando…' : 'Probar efectos'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
