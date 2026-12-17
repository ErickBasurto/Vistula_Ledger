import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  BookOpen,
  Cpu,
  Filter,
  Gavel,
  Loader2,
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
  Scroll,
  ShieldAlert,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';

import { playUiClick } from '../../lib/audio';
import { cn } from '../../lib/cn';
import { useLedgerStore } from '../../store/useLedgerStore';
import type { ActionType, CharacterDef, DistrictDef } from '../../types/api';
import { CharacterEmblem } from '../emblems/CharacterEmblem';

export interface ChronicleFeedProps {
  expanded?: boolean;
  onToggleExpand?: () => void;
}

const ACTION_OPTIONS: Array<{ value: ActionType; label: string }> = [
  { value: 'trabajar', label: 'Trabajar' },
  { value: 'comerciar', label: 'Comerciar' },
  { value: 'prestar', label: 'Prestar' },
  { value: 'compartir', label: 'Compartir' },
  { value: 'robar', label: 'Robar' },
  { value: 'delatar', label: 'Delatar' },
  { value: 'observar', label: 'Observar' },
  { value: 'predicar_agitar', label: 'Predicar / Agitar' },
];

const ACTION_BADGE_STYLES: Record<ActionType, string> = {
  trabajar: 'border-sky-500/40 bg-sky-950/40 text-sky-200',
  comerciar: 'border-[#c99348]/45 bg-[#2a2013] text-[#f0d29c]',
  prestar: 'border-emerald-500/40 bg-emerald-950/40 text-emerald-200',
  compartir: 'border-teal-500/40 bg-teal-950/40 text-teal-200',
  robar: 'border-[#8f2d2a]/70 bg-[#2a1212] text-[#f5b7b4]',
  delatar: 'border-red-500/60 bg-red-950/60 text-red-200',
  observar: 'border-[#b6a78d]/30 bg-[#1c1916] text-[#d5c8b0]',
  predicar_agitar: 'border-orange-500/50 bg-orange-950/50 text-orange-200',
};

export function ChronicleFeed({ expanded = false, onToggleExpand }: ChronicleFeedProps) {
  const closeDrawer = useLedgerStore((s) => s.closeDrawer);
  const activeTimeline = useLedgerStore((s) => s.activeTimeline);
  const characters = useLedgerStore((s) => s.characters);
  const districts = useLedgerStore((s) => s.districts);
  const isRunningTurn = useLedgerStore((s) => s.isRunningTurn);
  const thinkingAgents = useLedgerStore((s) => s.thinkingAgents);
  const liveDecisions = useLedgerStore((s) => s.liveDecisions);
  const runNextTurn = useLedgerStore((s) => s.runNextTurn);
  const setInspectedCharacter = useLedgerStore((s) => s.setInspectedCharacter);
  const chroniclePresetFilter = useLedgerStore((s) => s.chroniclePresetFilter);
  const clearChroniclePresetFilter = useLedgerStore((s) => s.clearChroniclePresetFilter);

  const currentTimelineId = activeTimeline?.id ?? null;
  const [manualFilters, setManualFilters] = useState<{
    timelineId: string | null;
    turn: string;
    character: string;
    action: string;
  }>({
    timelineId: currentTimelineId,
    turn: 'all',
    character: 'all',
    action: 'all',
  });

  useEffect(() => {
    return () => {
      clearChroniclePresetFilter();
    };
  }, [clearChroniclePresetFilter]);

  const scopedManual =
    manualFilters.timelineId === currentTimelineId
      ? manualFilters
      : { timelineId: currentTimelineId, turn: 'all', character: 'all', action: 'all' };

  const turnFilter = chroniclePresetFilter
    ? (chroniclePresetFilter.turn ?? 'all')
    : scopedManual.turn;
  const characterFilter = chroniclePresetFilter
    ? (chroniclePresetFilter.character ?? 'all')
    : scopedManual.character;
  const actionFilter = chroniclePresetFilter
    ? (chroniclePresetFilter.action ?? 'all')
    : scopedManual.action;

  const updateFilter = (
    patch: Partial<{ turn: string; character: string; action: string }>,
  ) => {
    setManualFilters({
      timelineId: currentTimelineId,
      turn: patch.turn ?? turnFilter,
      character: patch.character ?? characterFilter,
      action: patch.action ?? actionFilter,
    });
    if (chroniclePresetFilter) {
      clearChroniclePresetFilter();
    }
  };

  const charById = useMemo(() => {
    const map = new Map<string, CharacterDef>();
    for (const c of characters) map.set(c.id, c);
    return map;
  }, [characters]);

  const districtById = useMemo(() => {
    const map = new Map<string, DistrictDef>();
    for (const d of districts) map.set(d.id, d);
    return map;
  }, [districts]);

  const turnsDesc = useMemo(() => {
    if (!activeTimeline) return [];
    return [...activeTimeline.turns].sort((a, b) => b.turn_number - a.turn_number);
  }, [activeTimeline]);

  const activeChars = useMemo(() => {
    if (!activeTimeline) return characters;
    const set = new Set(activeTimeline.active_character_ids);
    const list = characters.filter((c) => set.has(c.id));
    return list.length > 0 ? list : characters;
  }, [activeTimeline, characters]);

  const hasAnyDecisions = useMemo(() => {
    if (!activeTimeline) return false;
    return activeTimeline.turns.some((t) =>
      t.events.some((ev) => ev.event_kind === 'decision'),
    );
  }, [activeTimeline]);

  const filteredTurns = useMemo(() => {
    return turnsDesc.filter((turn) => {
      if (turnFilter !== 'all' && String(turn.turn_number) !== turnFilter) {
        return false;
      }
      if (characterFilter === 'all' && actionFilter === 'all') {
        return true;
      }
      return turn.events.some((ev) => {
        if (ev.event_kind !== 'decision') return false;
        const matchChar =
          characterFilter === 'all' ||
          ev.actor_id === characterFilter ||
          ev.target_id === characterFilter;
        const matchAction = actionFilter === 'all' || ev.action_type === actionFilter;
        return matchChar && matchAction;
      });
    });
  }, [turnsDesc, turnFilter, characterFilter, actionFilter]);

  const hasActiveFilters =
    turnFilter !== 'all' || characterFilter !== 'all' || actionFilter !== 'all';

  const decisionGridClass = expanded
    ? 'grid grid-cols-1 gap-3 md:grid-cols-2'
    : 'grid grid-cols-1 gap-3';

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#12100e]">
      {/* Fixed Header */}
      <header className="shrink-0 border-b border-[#b6a78d]/15 bg-[#151311] px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 shrink-0 text-[#c99348]" />
              <h2 className="truncate font-serif text-lg font-semibold text-[#e7dcc6]">
                Crónica y Deliberaciones
              </h2>
            </div>
            {activeTimeline && (
              <p className="mt-0.5 truncate font-mono text-[10.5px] text-[#b6a78d]">
                {activeTimeline.title} · Turno {activeTimeline.latest_turn} ·{' '}
                {activeTimeline.model_name}
              </p>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              disabled={isRunningTurn || !activeTimeline}
              onClick={() => {
                playUiClick();
                void runNextTurn();
              }}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-sm border px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider transition',
                isRunningTurn || !activeTimeline
                  ? 'cursor-not-allowed border-[#b6a78d]/20 bg-[#1c1916] text-[#b6a78d]/60'
                  : 'border-[#c99348]/70 bg-[#c99348]/20 text-[#f3dfb8] hover:border-[#c99348] hover:bg-[#c99348]/30',
              )}
            >
              {isRunningTurn ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#c99348]" />
                  <span>Deliberando…</span>
                </>
              ) : (
                <>
                  <Play className="h-3 w-3 fill-[#c99348] text-[#c99348]" />
                  <span>Avanzar Turno</span>
                </>
              )}
            </button>

            {onToggleExpand && (
              <button
                type="button"
                onClick={onToggleExpand}
                title={expanded ? 'Contraer ancho del panel' : 'Expandir ancho a 2 columnas'}
                aria-label={expanded ? 'Contraer panel de crónica' : 'Expandir panel de crónica'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-[#b6a78d]/25 bg-[#1c1916] text-[#b6a78d] transition hover:border-[#c99348]/50 hover:text-[#e7dcc6]"
              >
                {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (chroniclePresetFilter) {
                  clearChroniclePresetFilter();
                }
                closeDrawer();
              }}
              title="Cerrar crónica"
              aria-label="Cerrar crónica y deliberaciones"
              className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-[#b6a78d]/25 bg-[#1c1916] text-[#b6a78d] transition hover:border-[#c99348]/50 hover:text-[#e7dcc6]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Single Clean Filter Row */}
        <div className="mt-2.5 flex items-center gap-2">
          <span
            title="Filtra el registro histórico por turno, personaje implicado o tipo de acción."
            className="inline-flex shrink-0 items-center gap-1 font-mono text-[10.5px] uppercase tracking-wider text-[#b6a78d]"
          >
            <Filter className="h-3 w-3 text-[#c99348]" />
          </span>

          <select
            aria-label="Filtrar por turno"
            title="Turno: muestra únicamente las decisiones y la resolución del turno elegido."
            value={turnFilter}
            onChange={(e) => updateFilter({ turn: e.target.value })}
            className="min-w-0 flex-1 rounded-sm border border-[#b6a78d]/25 bg-[#0d0c0b] px-2 py-1.5 font-mono text-[11px] text-[#e7dcc6] focus:border-[#c99348] focus:outline-none"
          >
            <option value="all">Turno: Todos</option>
            {turnsDesc.map((t) => (
              <option key={t.turn_number} value={String(t.turn_number)}>
                Turno {t.turn_number}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por personaje"
            title="Personaje: filtra entradas donde el ciudadano seleccionado actúa o es objetivo."
            value={characterFilter}
            onChange={(e) => updateFilter({ character: e.target.value })}
            className="min-w-0 flex-1 rounded-sm border border-[#b6a78d]/25 bg-[#0d0c0b] px-2 py-1.5 font-mono text-[11px] text-[#e7dcc6] focus:border-[#c99348] focus:outline-none"
          >
            <option value="all">Personaje: Todos</option>
            {activeChars.map((c) => (
              <option key={c.id} value={c.id}>
                {c.short_name || c.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por acción"
            title="Acción: filtra las deliberaciones según la conducta elegida (trabajar, comerciar, robar, delatar, etc.)."
            value={actionFilter}
            onChange={(e) => updateFilter({ action: e.target.value })}
            className="min-w-0 flex-1 rounded-sm border border-[#b6a78d]/25 bg-[#0d0c0b] px-2 py-1.5 font-mono text-[11px] text-[#e7dcc6] focus:border-[#c99348] focus:outline-none"
          >
            <option value="all">Acción: Todas</option>
            {ACTION_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={!hasActiveFilters}
            title="Limpiar todos los filtros activos para mostrar la crónica completa."
            onClick={() => {
              setManualFilters({
                timelineId: currentTimelineId,
                turn: 'all',
                character: 'all',
                action: 'all',
              });
              if (chroniclePresetFilter) {
                clearChroniclePresetFilter();
              }
            }}
            className={cn(
              'inline-flex shrink-0 items-center gap-1 rounded-sm border px-2.5 py-1.5 font-mono text-[11px] transition',
              hasActiveFilters
                ? 'border-[#c99348]/55 bg-[#1c1916] text-[#e7c78f] hover:border-[#c99348] hover:text-white'
                : 'cursor-not-allowed border-[#b6a78d]/15 bg-[#151311] text-[#b6a78d]/45',
            )}
          >
            <RotateCcw className="h-3 w-3" />
            <span>Limpiar</span>
          </button>
        </div>
      </header>

      {/* Scrollable Body */}
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        {/* Live SSE Turn Execution Panel */}
        {isRunningTurn && (
          <section className="rounded-lg border border-[#c99348]/45 bg-[#181410] p-4 shadow-[0_0_28px_rgba(201,147,72,0.14)]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#c99348]/20 pb-2.5">
              <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-[#e7c78f]">
                <Sparkles className="h-4 w-4 animate-pulse text-[#c99348]" />
                <span>Crónica en vivo · Deliberación de conciencia</span>
              </div>
              <span className="font-mono text-[11px] text-[#b6a78d] tabular-nums">
                {liveDecisions.length} decisiones recibidas
              </span>
            </div>

            {thinkingAgents.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="font-mono text-[11px] text-[#b6a78d]">Deliberando:</span>
                {thinkingAgents.map((agentId) => {
                  const char = charById.get(agentId);
                  return (
                    <div
                      key={agentId}
                      className="inline-flex items-center gap-2 rounded-full border border-[#c99348]/40 bg-[#1c1916] px-2.5 py-1 text-xs text-[#e7dcc6]"
                    >
                      <CharacterEmblem
                        characterId={agentId}
                        isChaos={char?.is_chaos}
                        size={18}
                      />
                      <span>{char?.short_name ?? agentId}</span>
                      <Loader2 className="h-3 w-3 animate-spin text-[#c99348]" />
                    </div>
                  );
                })}
              </div>
            )}

            {liveDecisions.length > 0 && (
              <div className={cn('mt-3', decisionGridClass)}>
                <AnimatePresence initial={false}>
                  {liveDecisions.map((item) => {
                    const actor = charById.get(item.actor_id);
                    const targetChar = item.decision.target_id
                      ? charById.get(item.decision.target_id)
                      : null;
                    const targetDistrict = item.decision.target_district
                      ? districtById.get(item.decision.target_district)
                      : null;

                    return (
                      <motion.article
                        key={`live-${item.actor_id}`}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.24 }}
                        className="rounded-md border border-[#b6a78d]/20 bg-[#0d0c0b] p-3.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <CharacterEmblem
                              characterId={item.actor_id}
                              isChaos={actor?.is_chaos}
                              size={32}
                            />
                            <div className="min-w-0">
                              <div className="truncate text-sm font-medium text-[#e7dcc6]">
                                {actor?.name ?? item.actor_id}
                              </div>
                              <div className="truncate font-mono text-[10px] text-[#b6a78d]">
                                {actor?.ethical_doctrine ?? item.decision.reasoning_tag}
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 flex-col items-end gap-1">
                            <span
                              className={cn(
                                'rounded-sm border px-2 py-0.5 font-mono text-[10px] uppercase',
                                ACTION_BADGE_STYLES[item.decision.action_type],
                              )}
                            >
                              {item.decision.action_type}
                            </span>
                            {item.fallback_used && (
                              <span className="inline-flex items-center gap-1 rounded-sm border border-[#b6a78d]/25 bg-[#151311] px-1.5 py-0.5 font-mono text-[9.5px] text-[#b6a78d]">
                                <Cpu className="h-2.5 w-2.5" />
                                Respaldo determinista
                              </span>
                            )}
                          </div>
                        </div>

                        {(targetChar || targetDistrict) && (
                          <div className="mt-2 font-mono text-[10.5px] text-[#b6a78d]">
                            Objetivo:{' '}
                            <span className="text-[#e7dcc6]">
                              {targetChar?.name ?? targetDistrict?.name}
                            </span>
                          </div>
                        )}

                        <blockquote className="mt-2.5 border-l-2 border-[#c99348]/40 pl-3 font-serif text-[15px] italic leading-relaxed text-[#e7dcc6]">
                          «{item.decision.monologue}»
                        </blockquote>

                        <div className="mt-2.5 flex items-center justify-between font-mono text-[10px] text-[#b6a78d]/75">
                          <span>{item.decision.reasoning_tag}</span>
                          <span className="tabular-nums">{Math.round(item.latency_ms)} ms</span>
                        </div>
                      </motion.article>
                    );
                  })}
                </AnimatePresence>
              </div>
            )}
          </section>
        )}

        {/* Turn 0 Onboarding State when no deliberations exist yet */}
        {activeTimeline && !isRunningTurn && !hasAnyDecisions && !hasActiveFilters && (
          <section className="rounded-lg border border-[#c99348]/35 bg-gradient-to-br from-[#191612] via-[#151311] to-[#12100e] p-5">
            <div className="flex items-start gap-3">
              <div className="rounded-md border border-[#c99348]/40 bg-[#1c1916] p-2.5 text-[#c99348]">
                <BookOpen className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <h3 className="font-serif text-xl font-semibold text-[#e7dcc6]">
                  Turno 0 · Crónica lista para deliberar
                </h3>
                <p className="text-xs leading-relaxed text-[#b6a78d]">
                  La ciudad se encuentra en su estado inicial. En cada turno, cada ciudadano activo
                  evalúa el precio del pan, sus reservas, sus deudas, la sospecha vecinal y los
                  decretos Ukaz vigentes para redactar su monólogo interior y decidir su acción en el
                  Vístula.
                </p>
                <p className="text-xs leading-relaxed text-[#b6a78d]">
                  Si deseas intervenir antes de la primera ronda, puedes promulgar un decreto en{' '}
                  <strong className="text-[#e7dcc6]">Ukaz</strong>; de lo contrario, inicia la
                  simulación ahora.
                </p>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      void runNextTurn();
                    }}
                    className="inline-flex items-center gap-2 rounded-sm border border-[#c99348]/75 bg-[#c99348]/20 px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-[#f3dfb8] transition hover:bg-[#c99348]/30"
                  >
                    <span>▶ Avanzar al Turno 1</span>
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Historical Turns Feed */}
        {!activeTimeline ? (
          <div className="rounded-lg border border-dashed border-[#b6a78d]/20 bg-[#151311] p-10 text-center">
            <BookOpen className="mx-auto h-8 w-8 text-[#b6a78d]/50" />
            <p className="mt-2 font-serif text-lg text-[#e7dcc6]">
              No hay ninguna crónica seleccionada
            </p>
            <p className="mt-1 text-xs text-[#b6a78d]">
              Crea o abre una partida para comenzar el registro del Vístula.
            </p>
          </div>
        ) : filteredTurns.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#b6a78d]/20 bg-[#151311] p-8 text-center text-sm text-[#b6a78d]">
            Ningún registro coincide con los filtros actuales.
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {filteredTurns.map((turn) => {
              const decisionEvents = turn.events.filter((ev) => {
                if (ev.event_kind !== 'decision') return false;
                const matchChar =
                  characterFilter === 'all' ||
                  ev.actor_id === characterFilter ||
                  ev.target_id === characterFilter;
                const matchAction = actionFilter === 'all' || ev.action_type === actionFilter;
                return matchChar && matchAction;
              });

              const systemEvents = turn.events.filter(
                (ev) => ev.event_kind === 'resolution' || ev.event_kind === 'system',
              );

              return (
                <section
                  key={turn.turn_number}
                  className="overflow-hidden rounded-lg border border-[#b6a78d]/18 bg-[#151311]"
                >
                  {/* Turn Header */}
                  <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#b6a78d]/15 bg-[#191613] px-4 py-2.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="rounded-sm border border-[#c99348]/45 bg-[#c99348]/12 px-2.5 py-0.5 font-mono text-xs font-semibold text-[#e7c78f] tabular-nums">
                        TURNO {turn.turn_number}
                      </span>
                      <span className="font-mono text-[11px] text-[#b6a78d] tabular-nums">
                        Pan {turn.metrics.bread_price} zł · Reserva {turn.metrics.food_reserve} ·
                        Tensión {Math.round(turn.metrics.city_tension)}%
                      </span>
                    </div>
                    <span className="font-mono text-[10px] text-[#b6a78d]/70">
                      {new Date(turn.created_at).toLocaleString()}
                    </span>
                  </header>

                  <div className="flex flex-col gap-4 p-4">
                    {/* Decision Cards */}
                    {decisionEvents.length > 0 && (
                      <div className={decisionGridClass}>
                        {decisionEvents.map((ev, idx) => {
                          const actor = ev.actor_id ? charById.get(ev.actor_id) : null;
                          const target = ev.target_id ? charById.get(ev.target_id) : null;

                          return (
                            <article
                              key={ev.id ?? `t${turn.turn_number}-ev-${idx}`}
                              className={cn(
                                'flex flex-col justify-between rounded-md border p-3.5',
                                ev.revealed_secret
                                  ? 'border-[#8f2d2a]/60 bg-[#1e1212]'
                                  : 'border-[#b6a78d]/16 bg-[#0d0c0b]',
                              )}
                            >
                              <div>
                                <div className="flex items-start justify-between gap-2">
                                  <button
                                    type="button"
                                    disabled={!actor}
                                    onClick={() => actor && setInspectedCharacter(actor.id)}
                                    title={actor ? `Abrir expediente de ${actor.name}` : undefined}
                                    className="flex min-w-0 items-center gap-2.5 text-left transition hover:opacity-90"
                                  >
                                    {actor && (
                                      <CharacterEmblem
                                        characterId={actor.id}
                                        isChaos={actor.is_chaos}
                                        size={34}
                                      />
                                    )}
                                    <div className="min-w-0">
                                      <div className="truncate text-sm font-semibold text-[#e7dcc6]">
                                        {actor?.name ?? ev.actor_id ?? 'Agente'}
                                      </div>
                                      <div className="truncate font-mono text-[10px] text-[#c99348]/85">
                                        {actor?.ethical_doctrine ?? 'Doctrina local'}
                                      </div>
                                    </div>
                                  </button>

                                  <div className="flex shrink-0 flex-col items-end gap-1">
                                    {ev.action_type && (
                                      <span
                                        className={cn(
                                          'rounded-sm border px-2 py-0.5 font-mono text-[10px] uppercase',
                                          ACTION_BADGE_STYLES[ev.action_type],
                                        )}
                                      >
                                        {ev.action_type}
                                      </span>
                                    )}
                                    {ev.fallback_used && (
                                      <span className="inline-flex items-center gap-1 rounded-sm border border-[#b6a78d]/25 bg-[#151311] px-1.5 py-0.5 font-mono text-[9.5px] text-[#b6a78d]">
                                        <Cpu className="h-2.5 w-2.5" />
                                        Respaldo determinista
                                      </span>
                                    )}
                                  </div>
                                </div>

                                {target && (
                                  <div className="mt-2.5 font-mono text-[11px] text-[#b6a78d]">
                                    Objetivo:{' '}
                                    <button
                                      type="button"
                                      onClick={() => setInspectedCharacter(target.id)}
                                      className="text-[#e7dcc6] underline decoration-[#b6a78d]/45 underline-offset-2 hover:text-[#c99348]"
                                    >
                                      {target.name}
                                    </button>
                                  </div>
                                )}

                                {ev.monologue && (
                                  <blockquote className="mt-3 border-l-2 border-[#c99348]/40 py-0.5 pl-3.5 font-serif text-[15.5px] italic leading-relaxed text-[#e7dcc6]">
                                    «{ev.monologue}»
                                  </blockquote>
                                )}

                                {ev.resolution_text && (
                                  <p className="mt-2.5 text-xs leading-relaxed text-[#b6a78d]">
                                    {ev.resolution_text}
                                  </p>
                                )}
                              </div>

                              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#b6a78d]/12 pt-2.5 font-mono text-[10.5px]">
                                <span
                                  className={cn(
                                    'tabular-nums',
                                    ev.trust_delta > 0
                                      ? 'text-emerald-300'
                                      : ev.trust_delta < 0
                                        ? 'text-[#e58c88]'
                                        : 'text-[#b6a78d]/70',
                                  )}
                                >
                                  Confianza:{' '}
                                  {ev.trust_delta > 0 ? `+${ev.trust_delta}` : ev.trust_delta}
                                </span>

                                <div className="flex items-center gap-2">
                                  {ev.revealed_secret && (
                                    <span className="inline-flex items-center gap-1 rounded-sm border border-[#8f2d2a]/70 bg-[#8f2d2a]/30 px-2 py-0.5 text-[10px] uppercase text-[#f5c7c4]">
                                      <AlertTriangle className="h-3 w-3" />
                                      Secreto revelado
                                    </span>
                                  )}
                                  {actor && (
                                    <button
                                      type="button"
                                      onClick={() => setInspectedCharacter(actor.id)}
                                      className="inline-flex items-center gap-1 rounded-sm border border-[#b6a78d]/22 bg-[#151311] px-2 py-0.5 text-[10px] text-[#b6a78d] transition hover:border-[#c99348]/50 hover:text-[#e7dcc6]"
                                    >
                                      <UserCheck className="h-3 w-3" />
                                      Expediente
                                    </button>
                                  )}
                                </div>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}

                    {/* Referee Resolution Summary */}
                    <div className="rounded-md border border-[#b6a78d]/15 bg-[#0d0c0b] p-3.5">
                      <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-[#c99348]">
                        <Gavel className="h-3.5 w-3.5" />
                        <span>Resolución del árbitro</span>
                      </div>
                      <p className="mt-1.5 font-serif text-[15px] leading-relaxed text-[#e7dcc6]">
                        {turn.summary_text ||
                          turn.world_state.last_turn_summary ||
                          'Sin incidencias extraordinarias registradas.'}
                      </p>
                      {systemEvents.length > 0 && (
                        <ul className="mt-2 space-y-1 border-t border-[#b6a78d]/12 pt-2 text-xs text-[#b6a78d]">
                          {systemEvents.map((sev, idx) => (
                            <li key={sev.id ?? `sys-${turn.turn_number}-${idx}`}>
                              • {sev.resolution_text}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {/* Applied Ukaz Decrees */}
                    {turn.ukaz.length > 0 && (
                      <div className="rounded-md border border-[#8f2d2a]/45 bg-[#1b1110] p-3.5">
                        <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-[#e69a94]">
                          <ShieldAlert className="h-3.5 w-3.5" />
                          <span>Decretos Ukaz aplicados ({turn.ukaz.length})</span>
                        </div>
                        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {turn.ukaz.map((ukaz) => {
                            const targetName = ukaz.target_id
                              ? (charById.get(ukaz.target_id)?.name ?? ukaz.target_id)
                              : null;
                            return (
                              <div
                                key={ukaz.id}
                                className="flex items-start justify-between gap-2 rounded-sm border border-[#8f2d2a]/35 bg-[#120b0b] p-2.5 text-xs"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 font-medium text-[#f5dcd8]">
                                    <Scroll className="h-3.5 w-3.5 shrink-0 text-[#c9534f]" />
                                    <span>{ukaz.title}</span>
                                  </div>
                                  <p className="mt-0.5 text-[11px] text-[#b6a78d]">
                                    {ukaz.description}
                                  </p>
                                  {targetName && (
                                    <span className="mt-1 inline-block font-mono text-[10px] text-[#e7c78f]">
                                      Objetivo: {targetName}
                                    </span>
                                  )}
                                </div>
                                <div className="shrink-0 text-right font-mono text-[10px] text-[#e09d97] tabular-nums">
                                  <div>Niv. {ukaz.intensity}</div>
                                  <div className="text-[#b6a78d]">{ukaz.remaining_turns} t.</div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
