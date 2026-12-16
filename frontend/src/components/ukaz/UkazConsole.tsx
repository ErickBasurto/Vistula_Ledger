import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Clock,
  Coins,
  Flame,
  HandHeart,
  Megaphone,
  Scale,
  Stamp,
  User,
  Wheat,
  X,
} from 'lucide-react';

import { playUiClick } from '../../lib/audio';
import { cn } from '../../lib/cn';
import { useLedgerStore } from '../../store/useLedgerStore';
import type { CharacterDef, UkazType } from '../../types/api';

interface UkazPresetMeta {
  type: UkazType;
  title: string;
  subtitle: string;
  effectHint: string;
  supportsTarget: boolean;
  targetHint: string;
  accentClass: string;
  icon: typeof Flame;
}

const UKAZ_OPTIONS: UkazPresetMeta[] = [
  {
    type: 'escasez',
    title: 'Requisa y Escasez',
    subtitle: 'Confiscación de silos municipales',
    effectHint:
      'Causa desabasto inmediato: encarece el pan, reduce la reserva alimentaria y eleva la tensión urbana.',
    supportsTarget: false,
    targetHint: 'Este decreto no admite objetivo individual: afecta a toda la ciudad.',
    accentClass: 'border-[#8f2d2a]/60 text-[#f0b4b0]',
    icon: Flame,
  },
  {
    type: 'impuesto',
    title: 'Tributo Extraordinario',
    subtitle: 'Exacción fiscal de emergencia',
    effectHint:
      'Drena zlotys de la población o recae con dureza fiscal sobre el patrimonio de un objetivo.',
    supportsTarget: true,
    targetHint: 'Admite objetivo opcional: si eliges un ciudadano, el gravamen recae sobre él.',
    accentClass: 'border-[#c99348]/55 text-[#f0d29c]',
    icon: Coins,
  },
  {
    type: 'rumor',
    title: 'Campaña de Rumores',
    subtitle: 'Murmuración dirigida en tabernas y patios',
    effectHint:
      'Dispara la sospecha pública y erosiona la confianza alrededor del ciudadano señalado.',
    supportsTarget: true,
    targetHint: 'Recomienda objetivo: señala al blanco principal de la sospecha vecinal.',
    accentClass: 'border-orange-500/45 text-orange-200',
    icon: Megaphone,
  },
  {
    type: 'amnistia',
    title: 'Amnistía Cívica',
    subtitle: 'Indulto parcial de expedientes menores',
    effectHint:
      'Apacigua la tensión urbana, frena la sospecha y recompone parte de la moral colectiva.',
    supportsTarget: true,
    targetHint: 'Admite objetivo opcional: rehabilita la reputación de un ciudadano concreto.',
    accentClass: 'border-sky-500/45 text-sky-200',
    icon: Scale,
  },
  {
    type: 'racion_extra',
    title: 'Reparto de Ración Extra',
    subtitle: 'Apertura extraordinaria de panaderías',
    effectHint:
      'Entrega pan de emergencia a cargo de las reservas municipales y alivia el hambre inmediato.',
    supportsTarget: true,
    targetHint: 'Admite objetivo opcional: prioriza el socorro alimentario hacia un ciudadano.',
    accentClass: 'border-emerald-500/45 text-emerald-200',
    icon: Wheat,
  },
];

const INTENSITY_META: Record<number, { label: string; multiplier: string; summary: string }> = {
  1: {
    label: 'I · Moderada',
    multiplier: '×1.0',
    summary: 'Presión contenida sobre precios, sospecha o moral.',
  },
  2: {
    label: 'II · Severa',
    multiplier: '×1.5',
    summary: 'Impacto firme que altera el cálculo de la mayoría de vecinos.',
  },
  3: {
    label: 'III · Implacable',
    multiplier: '×2.0',
    summary: 'Medidas extremas con fuerte sacudida social y económica.',
  },
};

interface IssuedSealState {
  stampKey: number;
  title: string;
  intensity: number;
  targetName: string | null;
}

function CrimsonWaxSeal({ seal }: { seal: IssuedSealState }) {
  const roman = seal.intensity === 1 ? 'I' : seal.intensity === 2 ? 'II' : 'III';

  return (
    <motion.div
      key={seal.stampKey}
      initial={{ scale: 1.9, opacity: 0, rotate: -18 }}
      animate={{ scale: 1, opacity: 1, rotate: -6 }}
      exit={{ opacity: 0, scale: 0.9 }}
      transition={{ type: 'spring', stiffness: 520, damping: 24, mass: 0.7 }}
      className="pointer-events-none relative flex items-center justify-center select-none"
    >
      <div className="relative flex h-28 w-28 items-center justify-center drop-shadow-[0_14px_24px_rgba(143,45,42,0.58)]">
        <svg viewBox="0 0 120 120" className="h-full w-full">
          <defs>
            <radialGradient id="wax-crimson" cx="38%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#d94e4a" />
              <stop offset="55%" stopColor="#8f2d2a" />
              <stop offset="100%" stopColor="#581412" />
            </radialGradient>
          </defs>
          <path
            d="M60,5 C71,4 81,10 90,14 C99,18 109,28 111,39 C114,50 116,60 112,72 C108,84 102,95 92,103 C82,111 70,115 58,114 C46,113 33,111 23,103 C13,95 7,83 6,71 C5,59 5,46 11,35 C17,24 26,15 37,10 C45,6 52,6 60,5 Z"
            fill="url(#wax-crimson)"
            stroke="#420b0a"
            strokeWidth="2"
          />
          <circle
            cx="60"
            cy="60"
            r="41"
            fill="none"
            stroke="#f0a899"
            strokeOpacity="0.45"
            strokeWidth="1.5"
          />
          <circle
            cx="60"
            cy="60"
            r="35"
            fill="none"
            stroke="#420b0a"
            strokeOpacity="0.55"
            strokeWidth="1.4"
          />
          <text
            x="60"
            y="49"
            textAnchor="middle"
            fill="#f7d5cb"
            fontSize="10"
            fontFamily="serif"
            fontWeight="700"
            letterSpacing="2"
          >
            UKAZ
          </text>
          <text
            x="60"
            y="70"
            textAnchor="middle"
            fill="#fde8e3"
            fontSize="20"
            fontFamily="serif"
            fontWeight="700"
          >
            {roman}
          </text>
          <text
            x="60"
            y="84"
            textAnchor="middle"
            fill="#f0b7aa"
            fontSize="7"
            fontFamily="monospace"
            letterSpacing="1"
          >
            VISTULA
          </text>
        </svg>
      </div>
    </motion.div>
  );
}

export function UkazConsole() {
  const activeTimeline = useLedgerStore((s) => s.activeTimeline);
  const characters = useLedgerStore((s) => s.characters);
  const isRunningTurn = useLedgerStore((s) => s.isRunningTurn);
  const applyUkaz = useLedgerStore((s) => s.applyUkaz);
  const closeDrawer = useLedgerStore((s) => s.closeDrawer);

  const [selectedType, setSelectedType] = useState<UkazType>('rumor');
  const [intensity, setIntensity] = useState<number>(2);
  const [targetId, setTargetId] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [issuedSeal, setIssuedSeal] = useState<IssuedSealState | null>(null);

  const selectedMeta = useMemo(
    () => UKAZ_OPTIONS.find((u) => u.type === selectedType) ?? UKAZ_OPTIONS[0],
    [selectedType],
  );

  const activeCharacters = useMemo(() => {
    if (!activeTimeline) return [] as CharacterDef[];
    const idSet = new Set(activeTimeline.active_character_ids);
    return characters.filter((c) => idSet.has(c.id));
  }, [activeTimeline, characters]);

  const charNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of characters) map.set(c.id, c.name);
    return map;
  }, [characters]);

  const latestTurn = useMemo(() => {
    if (!activeTimeline || activeTimeline.turns.length === 0) return null;
    return activeTimeline.turns[activeTimeline.turns.length - 1];
  }, [activeTimeline]);

  const activeDecrees = latestTurn?.world_state.active_ukaz ?? [];
  const nextTurnNumber = (latestTurn?.turn_number ?? activeTimeline?.latest_turn ?? 0) + 1;
  const activeIntensityInfo = INTENSITY_META[intensity] ?? INTENSITY_META[2];

  const handleIssueUkaz = async () => {
    if (!activeTimeline || isSubmitting || isRunningTurn) return;
    setIsSubmitting(true);
    try {
      const effectiveTarget =
        selectedMeta.supportsTarget && targetId.trim() !== '' ? targetId : null;
      await applyUkaz(selectedType, intensity, effectiveTarget);

      setIssuedSeal({
        stampKey: Date.now(),
        title: selectedMeta.title,
        intensity,
        targetName: effectiveTarget ? (charNameMap.get(effectiveTarget) ?? effectiveTarget) : null,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex h-full max-h-full flex-col overflow-hidden bg-[#12100e]">
      {/* Fixed Header */}
      <header className="shrink-0 border-b border-[#b6a78d]/15 bg-[#151311] px-5 py-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-[#e69a94]">
              <Stamp className="h-4 w-4 shrink-0 text-[#c9534f]" />
              <h2 className="font-serif text-lg font-semibold tracking-normal normal-case text-[#e7dcc6]">
                Consola Táctica de Decretos Ukaz
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[#b6a78d]">
              Promulga edictos excepcionales sobre la ribera del Vístula antes de deliberar el turno.
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {activeTimeline && (
              <span className="whitespace-nowrap rounded-sm border border-[#c99348]/40 bg-[#1c1916] px-2.5 py-1 font-mono text-[11px] text-[#e7c78f] tabular-nums">
                Vigente para Turno {nextTurnNumber}
              </span>
            )}
            <button
              type="button"
              onClick={closeDrawer}
              aria-label="Cerrar consola de decretos Ukaz"
              title="Cerrar"
              className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-[#b6a78d]/25 bg-[#1c1916] text-base leading-none text-[#b6a78d] transition hover:border-[#c99348]/50 hover:text-[#e7dcc6]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Scrollable Body */}
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
        {/* 5 Decrees in spacious 2-column grid */}
        <section aria-label="Catálogo de decretos Ukaz">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#b6a78d]">
              Selecciona el tipo de decreto
            </span>
            <span className="font-mono text-[11px] text-[#b6a78d]/70">5 edictos disponibles</span>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {UKAZ_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const isSelected = selectedType === opt.type;
              return (
                <button
                  key={opt.type}
                  type="button"
                  onClick={() => {
                    playUiClick();
                    setSelectedType(opt.type);
                  }}
                  className={cn(
                    'flex min-w-0 flex-col items-start rounded-lg border p-4 text-left transition',
                    isSelected
                      ? 'border-[#c9534f]/80 bg-[#231413] shadow-[0_0_22px_rgba(143,45,42,0.24)]'
                      : 'border-[#b6a78d]/18 bg-[#151311] hover:border-[#c99348]/45 hover:bg-[#1c1916]',
                  )}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span
                      className={cn(
                        'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border bg-[#0d0c0b]',
                        opt.accentClass,
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    {isSelected && (
                      <span className="whitespace-nowrap rounded-sm border border-[#c9534f]/55 bg-[#8f2d2a]/30 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#f7d5cb]">
                        Seleccionado
                      </span>
                    )}
                  </div>

                  <h3 className="mt-2.5 font-serif text-lg font-semibold leading-snug text-[#e7dcc6]">
                    {opt.title}
                  </h3>
                  <p className="text-[11px] text-[#b6a78d]">{opt.subtitle}</p>
                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#e7dcc6]/80">
                    {opt.effectHint}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Intensity & Target Controls without overlap */}
        <section className="grid grid-cols-1 gap-4 rounded-lg border border-[#b6a78d]/18 bg-[#151311] p-4 md:grid-cols-2">
          <div className="min-w-0">
            <span className="block font-mono text-[11px] uppercase tracking-wider text-[#b6a78d]">
              Intensidad del decreto
            </span>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {[1, 2, 3].map((lvl) => {
                const active = intensity === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => {
                      playUiClick();
                      setIntensity(lvl);
                    }}
                    className={cn(
                      'min-w-0 rounded-md border px-2 py-2 text-center font-mono text-[11px] whitespace-nowrap transition sm:text-xs',
                      active
                        ? 'border-[#c9534f] bg-[#8f2d2a]/35 font-semibold text-[#fde8e3]'
                        : 'border-[#b6a78d]/22 bg-[#0d0c0b] text-[#b6a78d] hover:border-[#c99348]/45 hover:text-[#e7dcc6]',
                    )}
                  >
                    {INTENSITY_META[lvl].label}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#b6a78d]">
              Duración:{' '}
              <span className="font-mono text-[#e7dcc6] tabular-nums">
                {2 + intensity} turnos
              </span>{' '}
              · Multiplicador{' '}
              <span className="font-mono text-[#c99348]">{activeIntensityInfo.multiplier}</span> —{' '}
              {activeIntensityInfo.summary}
            </p>
          </div>

          <div className="min-w-0">
            <label
              htmlFor="ukaz-target-select"
              className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-[#b6a78d]"
            >
              <User className="h-3.5 w-3.5 shrink-0 text-[#c99348]" />
              <span>Objetivo opcional</span>
            </label>
            <select
              id="ukaz-target-select"
              disabled={!selectedMeta.supportsTarget || !activeTimeline}
              value={selectedMeta.supportsTarget ? targetId : ''}
              onChange={(e) => setTargetId(e.target.value)}
              className="mt-2 w-full min-w-0 rounded-md border border-[#b6a78d]/25 bg-[#0d0c0b] px-3 py-2 font-mono text-xs text-[#e7dcc6] focus:border-[#c99348] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            >
              <option value="">Toda la ciudad / Sin objetivo único</option>
              {activeCharacters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} — {c.ethical_doctrine || c.short_name}
                </option>
              ))}
            </select>
            <p className="mt-2 text-xs leading-relaxed text-[#b6a78d]">{selectedMeta.targetHint}</p>
          </div>
        </section>

        {/* Sealing Zone */}
        <section className="flex flex-col items-center justify-between gap-4 rounded-lg border border-[#8f2d2a]/45 bg-gradient-to-r from-[#1f1312] via-[#171211] to-[#151311] p-4 sm:flex-row">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="font-serif text-lg text-[#e7dcc6]">
              Edicto preparado:{' '}
              <span className="font-semibold text-[#f0b4b0]">{selectedMeta.title}</span>
            </div>
            <p className="text-xs leading-relaxed text-[#b6a78d]">
              {issuedSeal
                ? `Último sello estampado: ${issuedSeal.title} (Nivel ${issuedSeal.intensity})${
                    issuedSeal.targetName ? ` contra ${issuedSeal.targetName}` : ''
                  }.`
                : 'Al estampar el lacre, el decreto entra en vigor de inmediato sobre el estado actual de la ciudad.'}
            </p>
            <button
              type="button"
              disabled={!activeTimeline || isSubmitting || isRunningTurn}
              onClick={() => {
                void handleIssueUkaz();
              }}
              className={cn(
                'inline-flex items-center gap-2 rounded-md border px-5 py-2.5 font-mono text-xs font-semibold uppercase tracking-widest transition',
                !activeTimeline || isSubmitting || isRunningTurn
                  ? 'cursor-not-allowed border-[#b6a78d]/20 bg-[#1c1916] text-[#b6a78d]/50'
                  : 'border-[#c9534f]/80 bg-[#8f2d2a]/55 text-[#fde8e3] shadow-[0_8px_24px_rgba(143,45,42,0.38)] hover:bg-[#8f2d2a]/80',
              )}
            >
              <Stamp className="h-4 w-4 shrink-0" />
              <span>{isSubmitting ? 'Sellando edicto…' : 'Estampar sello Ukaz'}</span>
            </button>
          </div>

          <div className="flex h-32 w-32 shrink-0 items-center justify-center rounded-lg border border-dashed border-[#8f2d2a]/50 bg-[#0d0c0b]/75">
            <AnimatePresence mode="wait">
              {issuedSeal ? (
                <CrimsonWaxSeal key={issuedSeal.stampKey} seal={issuedSeal} />
              ) : (
                <div className="flex flex-col items-center gap-1 text-center text-[#b6a78d]/50">
                  <HandHeart className="h-6 w-6 opacity-50" />
                  <span className="font-mono text-[10px] uppercase tracking-wider">
                    Sin sello aún
                  </span>
                </div>
              )}
            </AnimatePresence>
          </div>
        </section>

        {/* Active Decrees */}
        <section className="space-y-3 rounded-lg border border-[#b6a78d]/18 bg-[#151311] p-4">
          <div className="flex items-center justify-between border-b border-[#b6a78d]/15 pb-2.5">
            <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-[#c99348]">
              <Clock className="h-4 w-4 shrink-0" />
              <span>Decretos Vigentes</span>
            </div>
            <span className="rounded-sm border border-[#b6a78d]/20 bg-[#0d0c0b] px-2 py-0.5 font-mono text-xs text-[#e7dcc6] tabular-nums">
              {activeDecrees.length}
            </span>
          </div>

          {!activeTimeline ? (
            <div className="rounded-md border border-dashed border-[#b6a78d]/20 p-5 text-center text-xs text-[#b6a78d]">
              Selecciona o crea una crónica para emitir decretos Ukaz.
            </div>
          ) : activeDecrees.length === 0 ? (
            <div className="rounded-md border border-dashed border-[#b6a78d]/20 p-5 text-center text-xs text-[#b6a78d]">
              Ningún decreto Ukaz activo en el turno actual. La ciudad se rige por su inercia
              ordinaria.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {activeDecrees.map((ukaz) => {
                const targetName = ukaz.target_id
                  ? (charNameMap.get(ukaz.target_id) ?? ukaz.target_id)
                  : null;
                return (
                  <article
                    key={ukaz.id}
                    className="flex min-w-0 flex-col justify-between rounded-md border border-[#8f2d2a]/45 bg-[#191110] p-3"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="font-serif text-base font-semibold leading-snug text-[#f5dcd8]">
                            {ukaz.title}
                          </h4>
                          <span className="font-mono text-[10px] uppercase text-[#e09d97]">
                            {ukaz.ukaz_type} · Intensidad {ukaz.intensity}
                          </span>
                        </div>
                        <span className="shrink-0 whitespace-nowrap rounded-sm border border-[#c99348]/45 bg-[#1c1916] px-2 py-0.5 font-mono text-[10px] text-[#e7c78f] tabular-nums">
                          {ukaz.remaining_turns} {ukaz.remaining_turns === 1 ? 'turno' : 'turnos'}
                        </span>
                      </div>

                      <p className="mt-2 text-xs leading-relaxed text-[#e7dcc6]/85">
                        {ukaz.description}
                      </p>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#8f2d2a]/35 pt-2 font-mono text-[10px] text-[#b6a78d]">
                      <span>Emitido T{ukaz.issued_turn}</span>
                      {targetName && (
                        <span className="text-[#e7c78f]">Objetivo: {targetName}</span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
