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
} from 'lucide-react';
import { useLedgerStore } from '../../store/useLedgerStore';
import { cn } from '../../lib/cn';
import { playWaxSealStamp } from '../../lib/audio';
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
    effectHint: 'Encarece el pan, reduce reserva alimentaria y eleva la tensión urbana.',
    supportsTarget: false,
    targetHint: 'Afecta a toda la ribera',
    accentClass: 'border-rose-500/40 text-rose-200',
    icon: Flame,
  },
  {
    type: 'impuesto',
    title: 'Tributo Extraordinario',
    subtitle: 'Exacción fiscal de emergencia',
    effectHint: 'Drena zlotys de la población o recae con dureza sobre un objetivo.',
    supportsTarget: true,
    targetHint: 'Opcional: grava especialmente a un personaje',
    accentClass: 'border-amber-500/40 text-amber-200',
    icon: Coins,
  },
  {
    type: 'rumor',
    title: 'Campaña de Rumores',
    subtitle: 'Murmuración dirigida en tabernas y patios',
    effectHint: 'Dispara la sospecha y erosiona la confianza alrededor del señalado.',
    supportsTarget: true,
    targetHint: 'Recomendado: señala al blanco de la sospecha',
    accentClass: 'border-orange-500/40 text-orange-200',
    icon: Megaphone,
  },
  {
    type: 'amnistia',
    title: 'Amnistía Cívica',
    subtitle: 'Indulto parcial de expedientes menores',
    effectHint: 'Apacigua la tensión urbana y recompone parte de la moral colectiva.',
    supportsTarget: true,
    targetHint: 'Opcional: rehabilita a un ciudadano',
    accentClass: 'border-sky-500/40 text-sky-200',
    icon: Scale,
  },
  {
    type: 'racion_extra',
    title: 'Reparto de Ración Extra',
    subtitle: 'Apertura extraordinaria de panaderías',
    effectHint: 'Entrega pan de emergencia y alivia el hambre inmediato.',
    supportsTarget: true,
    targetHint: 'Opcional: prioriza a un personaje',
    accentClass: 'border-emerald-500/40 text-emerald-200',
    icon: Wheat,
  },
];

const INTENSITY_LABELS: Record<number, string> = {
  1: 'I · Moderado',
  2: 'II · Severo',
  3: 'III · Implacable',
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
      <div className="relative flex h-32 w-32 items-center justify-center drop-shadow-[0_14px_24px_rgba(180,59,55,0.55)]">
        <svg viewBox="0 0 120 120" className="h-full w-full">
          <defs>
            <radialGradient id="wax-crimson" cx="38%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#d94e4a" />
              <stop offset="55%" stopColor="#9d2724" />
              <stop offset="100%" stopColor="#5e1312" />
            </radialGradient>
          </defs>
          {/* Irregular melted wax rim */}
          <path
            d="M60,5 C71,4 81,10 90,14 C99,18 109,28 111,39 C114,50 116,60 112,72 C108,84 102,95 92,103 C82,111 70,115 58,114 C46,113 33,111 23,103 C13,95 7,83 6,71 C5,59 5,46 11,35 C17,24 26,15 37,10 C45,6 52,6 60,5 Z"
            fill="url(#wax-crimson)"
            stroke="#420b0a"
            strokeWidth="2"
          />
          <circle cx="60" cy="60" r="41" fill="none" stroke="#f0a899" strokeOpacity="0.45" strokeWidth="1.5" />
          <circle cx="60" cy="60" r="35" fill="none" stroke="#420b0a" strokeOpacity="0.55" strokeWidth="1.4" />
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
  const muted = useLedgerStore((s) => s.muted);
  const applyUkaz = useLedgerStore((s) => s.applyUkaz);

  const [selectedType, setSelectedType] = useState<UkazType>('rumor');
  const [intensity, setIntensity] = useState<number>(2);
  const [targetId, setTargetId] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [issuedSeal, setIssuedSeal] = useState<IssuedSealState | null>(null);

  const selectedMeta = useMemo(
    () => UKAZ_OPTIONS.find((u) => u.type === selectedType) ?? UKAZ_OPTIONS[0],
    [selectedType]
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

  const handleIssueUkaz = async () => {
    if (!activeTimeline || isSubmitting || isRunningTurn) return;
    setIsSubmitting(true);
    try {
      const effectiveTarget =
        selectedMeta.supportsTarget && targetId.trim() !== '' ? targetId : null;
      await applyUkaz(selectedType, intensity, effectiveTarget);

      if (!muted) {
        playWaxSealStamp();
      }

      setIssuedSeal({
        stampKey: Date.now(),
        title: selectedMeta.title,
        intensity,
        targetName: effectiveTarget ? charNameMap.get(effectiveTarget) ?? effectiveTarget : null,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_360px]">
      {/* Decree Composer */}
      <section className="flex flex-col gap-4 rounded-xl border border-slate-800 bg-[#10151e] p-5 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div>
            <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-rose-300">
              <Stamp className="h-4 w-4 text-rose-400" />
              <span>Consola Táctica de Decretos Ukaz</span>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Promulga edictos excepcionales sobre la ciudad antes de avanzar el turno.
            </p>
          </div>
          {latestTurn && (
            <span className="rounded border border-slate-700 bg-[#0b0f16] px-2.5 py-1 font-mono text-[11px] text-amber-200">
              Vigente para Turno {latestTurn.turn_number + 1}
            </span>
          )}
        </div>

        {/* Five Decree Cards */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
          {UKAZ_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const isSelected = selectedType === opt.type;
            return (
              <button
                key={opt.type}
                type="button"
                onClick={() => setSelectedType(opt.type)}
                className={cn(
                  'flex flex-col items-start rounded-xl border p-3.5 text-left transition',
                  isSelected
                    ? 'border-rose-400/70 bg-rose-950/30 shadow-[0_0_24px_rgba(180,59,55,0.2)]'
                    : 'border-slate-800 bg-[#0b0f16] hover:border-slate-600'
                )}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span
                    className={cn(
                      'inline-flex h-8 w-8 items-center justify-center rounded-lg border bg-[#11161f]',
                      opt.accentClass
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  {isSelected && (
                    <span className="rounded border border-rose-400/50 bg-rose-500/20 px-1.5 py-0.5 font-mono text-[9.5px] uppercase text-rose-200">
                      Seleccionado
                    </span>
                  )}
                </div>
                <h3 className="mt-2.5 font-serif text-lg font-semibold text-amber-100">
                  {opt.title}
                </h3>
                <p className="text-[11px] text-slate-400">{opt.subtitle}</p>
                <p className="mt-2 text-xs leading-relaxed text-slate-300">{opt.effectHint}</p>
              </button>
            );
          })}
        </div>

        {/* Intensity & Target Controls */}
        <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-800 bg-[#0b0f16] p-4 md:grid-cols-2">
          <div>
            <label className="block font-mono text-[11px] uppercase tracking-wider text-slate-400">
              Intensidad del decreto
            </label>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {[1, 2, 3].map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setIntensity(lvl)}
                  className={cn(
                    'rounded-lg border px-2.5 py-2 font-mono text-xs transition',
                    intensity === lvl
                      ? 'border-rose-400 bg-rose-600/25 font-semibold text-rose-100'
                      : 'border-slate-700 bg-[#111620] text-slate-300 hover:border-slate-500'
                  )}
                >
                  {INTENSITY_LABELS[lvl]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="ukaz-target-select"
              className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-slate-400"
            >
              <User className="h-3.5 w-3.5 text-amber-400" />
              Objetivo opcional
            </label>
            <select
              id="ukaz-target-select"
              disabled={!selectedMeta.supportsTarget || !activeTimeline}
              value={selectedMeta.supportsTarget ? targetId : ''}
              onChange={(e) => setTargetId(e.target.value)}
              className="mt-2 w-full rounded-lg border border-slate-700 bg-[#111620] px-3 py-2 font-mono text-xs text-slate-200 focus:border-rose-400 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            >
              <option value="">Toda la ciudad / Sin objetivo único</option>
              {activeCharacters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.short_name})
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-[11px] text-slate-500">{selectedMeta.targetHint}</p>
          </div>
        </div>

        {/* Stamp Action Bar + Animated Crimson Wax Seal */}
        <div className="flex flex-col items-center justify-between gap-4 rounded-xl border border-rose-900/40 bg-gradient-to-r from-[#160d10] via-[#120d12] to-[#10151e] p-4 sm:flex-row">
          <div className="flex flex-col gap-2">
            <div className="font-serif text-lg text-amber-100">
              Edicto preparado:{' '}
              <span className="text-rose-300">{selectedMeta.title}</span>
            </div>
            <p className="text-xs text-slate-400">
              {issuedSeal
                ? `Último sello estampado: ${issuedSeal.title} (Niv. ${issuedSeal.intensity})${
                    issuedSeal.targetName ? ` contra ${issuedSeal.targetName}` : ''
                  }.`
                : 'Al sellar el decreto entrará en vigor de inmediato sobre el estado de la ciudad.'}
            </p>
            <button
              type="button"
              disabled={!activeTimeline || isSubmitting || isRunningTurn}
              onClick={() => {
                void handleIssueUkaz();
              }}
              className={cn(
                'mt-1 inline-flex w-fit items-center gap-2 rounded-lg border px-5 py-2.5 font-mono text-xs font-semibold uppercase tracking-widest transition',
                !activeTimeline || isSubmitting || isRunningTurn
                  ? 'cursor-not-allowed border-slate-700 bg-slate-800 text-slate-400'
                  : 'border-rose-400/70 bg-rose-700/35 text-rose-100 shadow-[0_8px_24px_rgba(180,59,55,0.35)] hover:bg-rose-700/55'
              )}
            >
              <Stamp className="h-4 w-4" />
              {isSubmitting ? 'Sellando edicto...' : 'Estampar Sello Ukaz'}
            </button>
          </div>

          <div className="flex h-36 w-36 shrink-0 items-center justify-center rounded-xl border border-dashed border-rose-900/50 bg-[#0b0d12]/70">
            <AnimatePresence mode="wait">
              {issuedSeal ? (
                <CrimsonWaxSeal key={issuedSeal.stampKey} seal={issuedSeal} />
              ) : (
                <div className="flex flex-col items-center gap-1 text-center text-slate-600">
                  <HandHeart className="h-6 w-6 opacity-40" />
                  <span className="font-mono text-[10px] uppercase tracking-wider">
                    Sin sello aún
                  </span>
                </div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </section>

      {/* Active Decrees Ledger */}
      <aside className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-[#10151e] p-4 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-amber-300">
            <Clock className="h-4 w-4" />
            <span>Decretos Vigentes</span>
          </div>
          <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-xs text-slate-300">
            {activeDecrees.length}
          </span>
        </div>

        {!activeTimeline ? (
          <div className="rounded-lg border border-dashed border-slate-800 p-6 text-center text-xs text-slate-500">
            Selecciona o crea una crónica para emitir decretos Ukaz.
          </div>
        ) : activeDecrees.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-800 p-6 text-center text-xs text-slate-400">
            Ningún decreto Ukaz activo en el turno actual. La ciudad se rige por su inercia
            ordinaria.
          </div>
        ) : (
          <div className="flex max-h-[520px] flex-col gap-2.5 overflow-y-auto pr-1">
            {activeDecrees.map((ukaz) => {
              const targetName = ukaz.target_id
                ? charNameMap.get(ukaz.target_id) ?? ukaz.target_id
                : null;
              return (
                <article
                  key={ukaz.id}
                  className="rounded-lg border border-rose-500/30 bg-[#140d10] p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="font-serif text-base font-semibold text-rose-100">
                        {ukaz.title}
                      </h4>
                      <span className="font-mono text-[10px] uppercase text-rose-300/80">
                        {ukaz.ukaz_type} · Intensidad {ukaz.intensity}
                      </span>
                    </div>
                    <span className="shrink-0 rounded border border-amber-500/40 bg-amber-950/40 px-2 py-0.5 font-mono text-[10px] text-amber-200">
                      {ukaz.remaining_turns} {ukaz.remaining_turns === 1 ? 'turno' : 'turnos'}
                    </span>
                  </div>

                  <p className="mt-2 text-xs leading-relaxed text-slate-300">
                    {ukaz.description}
                  </p>

                  <div className="mt-2.5 flex items-center justify-between border-t border-rose-900/40 pt-2 font-mono text-[10px] text-slate-400">
                    <span>Emitido T{ukaz.issued_turn}</span>
                    {targetName && (
                      <span className="text-amber-300">Objetivo: {targetName}</span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </aside>
    </div>
  );
}
