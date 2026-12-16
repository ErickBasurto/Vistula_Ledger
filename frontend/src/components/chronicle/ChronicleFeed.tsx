import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertTriangle,
  BookOpen,
  Cpu,
  Filter,
  Gavel,
  Loader2,
  Play,
  Scroll,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { useLedgerStore } from '../../store/useLedgerStore';
import { CharacterEmblem } from '../emblems/CharacterEmblem';
import { cn } from '../../lib/cn';
import { playTypewriterTick } from '../../lib/audio';
import type { ActionType, CharacterDef, DistrictDef } from '../../types/api';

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
  comerciar: 'border-amber-500/40 bg-amber-950/40 text-amber-200',
  prestar: 'border-emerald-500/40 bg-emerald-950/40 text-emerald-200',
  compartir: 'border-teal-500/40 bg-teal-950/40 text-teal-200',
  robar: 'border-rose-500/50 bg-rose-950/50 text-rose-200',
  delatar: 'border-red-500/60 bg-red-950/60 text-red-200',
  observar: 'border-slate-500/40 bg-slate-800/70 text-slate-200',
  predicar_agitar: 'border-orange-500/50 bg-orange-950/50 text-orange-200',
};

export function ChronicleFeed() {
  const activeTimeline = useLedgerStore((s) => s.activeTimeline);
  const characters = useLedgerStore((s) => s.characters);
  const districts = useLedgerStore((s) => s.districts);
  const isRunningTurn = useLedgerStore((s) => s.isRunningTurn);
  const thinkingAgents = useLedgerStore((s) => s.thinkingAgents);
  const liveDecisions = useLedgerStore((s) => s.liveDecisions);
  const muted = useLedgerStore((s) => s.muted);
  const runNextTurn = useLedgerStore((s) => s.runNextTurn);
  const setInspectedCharacter = useLedgerStore((s) => s.setInspectedCharacter);

  const [turnFilter, setTurnFilter] = useState<string>('all');
  const [characterFilter, setCharacterFilter] = useState<string>('all');
  const [actionFilter, setActionFilter] = useState<string>('all');

  const prevLiveCountRef = useRef<number>(0);

  useEffect(() => {
    if (liveDecisions.length > prevLiveCountRef.current && !muted) {
      playTypewriterTick();
    }
    prevLiveCountRef.current = liveDecisions.length;
  }, [liveDecisions.length, muted]);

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

  return (
    <div className="flex flex-col gap-4">
      {/* Top Action & Filter Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-[#10151e] p-4 shadow-lg md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={isRunningTurn || !activeTimeline}
            onClick={() => {
              void runNextTurn();
            }}
            className={cn(
              'inline-flex items-center gap-2.5 rounded-lg border px-5 py-2.5 font-mono text-xs font-semibold uppercase tracking-widest transition shadow-md',
              isRunningTurn || !activeTimeline
                ? 'cursor-not-allowed border-slate-700 bg-slate-800/70 text-slate-400'
                : 'border-amber-400/70 bg-gradient-to-r from-amber-600/30 to-amber-500/20 text-amber-100 hover:border-amber-300 hover:from-amber-600/45 hover:to-amber-500/30'
            )}
          >
            {isRunningTurn ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin text-amber-300" />
                Deliberando turno...
              </>
            ) : (
              <>
                <Play className="h-4 w-4 fill-amber-300 text-amber-300" />
                Avanzar Turno
              </>
            )}
          </button>

          {activeTimeline && (
            <div className="hidden sm:block text-xs text-slate-400">
              <div className="font-serif text-sm text-amber-100">{activeTimeline.title}</div>
              <div className="font-mono text-[10px] text-slate-400">
                Turno actual: {activeTimeline.latest_turn} · Modelo: {activeTimeline.model_name}
              </div>
            </div>
          )}
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-400">
            <Filter className="h-3.5 w-3.5 text-amber-400" />
            Filtros:
          </span>

          <select
            aria-label="Filtrar por turno"
            value={turnFilter}
            onChange={(e) => setTurnFilter(e.target.value)}
            className="rounded-md border border-slate-700 bg-[#0b0f16] px-2.5 py-1.5 font-mono text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
          >
            <option value="all">Todos los turnos</option>
            {turnsDesc.map((t) => (
              <option key={t.turn_number} value={String(t.turn_number)}>
                Turno {t.turn_number}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por personaje"
            value={characterFilter}
            onChange={(e) => setCharacterFilter(e.target.value)}
            className="rounded-md border border-slate-700 bg-[#0b0f16] px-2.5 py-1.5 font-mono text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
          >
            <option value="all">Todos los personajes</option>
            {activeChars.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por acción"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="rounded-md border border-slate-700 bg-[#0b0f16] px-2.5 py-1.5 font-mono text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
          >
            <option value="all">Todas las acciones</option>
            {ACTION_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setTurnFilter('all');
                setCharacterFilter('all');
                setActionFilter('all');
              }}
              className="rounded-md border border-slate-700 px-2 py-1.5 font-mono text-[11px] text-amber-300 hover:border-amber-400/50"
            >
              Limpiar
            </button>
          )}
        </div>
      </div>

      {/* Live SSE Turn Execution Panel */}
      {isRunningTurn && (
        <section className="rounded-xl border border-amber-500/40 bg-[#121722] p-4 shadow-[0_0_30px_rgba(217,155,67,0.12)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/20 pb-3">
            <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-amber-300">
              <Sparkles className="h-4 w-4 animate-pulse" />
              <span>Crónica en vivo · Deliberación de conciencia</span>
            </div>
            <span className="font-mono text-[11px] text-slate-400">
              {liveDecisions.length} decisiones recibidas
            </span>
          </div>

          {/* Thinking Agents Bar */}
          {thinkingAgents.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] text-slate-400">Pensando:</span>
              {thinkingAgents.map((agentId) => {
                const char = charById.get(agentId);
                return (
                  <div
                    key={agentId}
                    className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-950/35 px-3 py-1 text-xs text-amber-100"
                  >
                    <CharacterEmblem
                      characterId={agentId}
                      isChaos={char?.is_chaos}
                      size={18}
                    />
                    <span>{char?.short_name ?? agentId}</span>
                    <Loader2 className="h-3 w-3 animate-spin text-amber-300" />
                  </div>
                );
              })}
            </div>
          )}

          {/* Live Decisions Stream */}
          {liveDecisions.length > 0 && (
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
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
                      className="rounded-lg border border-slate-800 bg-[#0b0f16] p-3.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <CharacterEmblem
                            characterId={item.actor_id}
                            isChaos={actor?.is_chaos}
                            size={32}
                          />
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium text-amber-100">
                              {actor?.name ?? item.actor_id}
                            </div>
                            <div className="truncate font-mono text-[10px] text-slate-400">
                              {actor?.ethical_doctrine ?? item.decision.reasoning_tag}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-1">
                          <span
                            className={cn(
                              'rounded border px-2 py-0.5 font-mono text-[10px] uppercase',
                              ACTION_BADGE_STYLES[item.decision.action_type]
                            )}
                          >
                            {item.decision.action_type}
                          </span>
                          {item.fallback_used && (
                            <span className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[9.5px] text-slate-400">
                              <Cpu className="h-2.5 w-2.5" />
                              Respaldo determinista
                            </span>
                          )}
                        </div>
                      </div>

                      {(targetChar || targetDistrict) && (
                        <div className="mt-2 font-mono text-[10px] text-slate-400">
                          Objetivo:{' '}
                          <span className="text-slate-200">
                            {targetChar?.name ?? targetDistrict?.name}
                          </span>
                        </div>
                      )}

                      <p className="mt-2 font-serif text-[15px] italic leading-relaxed text-slate-200">
                        «{item.decision.monologue}»
                      </p>

                      <div className="mt-2 flex items-center justify-between font-mono text-[10px] text-slate-500">
                        <span>{item.decision.reasoning_tag}</span>
                        <span>{Math.round(item.latency_ms)} ms</span>
                      </div>
                    </motion.article>
                  );
                })}
              </AnimatePresence>
            </div>
          )}
        </section>
      )}

      {/* Historical Turns Feed */}
      {!activeTimeline ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-[#0d121a] p-10 text-center">
          <BookOpen className="mx-auto h-8 w-8 text-slate-600" />
          <p className="mt-2 font-serif text-lg text-slate-300">
            No hay ninguna crónica seleccionada
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Crea o abre una partida para comenzar el registro del Vístula.
          </p>
        </div>
      ) : filteredTurns.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-[#0d121a] p-8 text-center text-sm text-slate-400">
          Ningún registro coincide con los filtros actuales.
        </div>
      ) : (
        <div className="flex flex-col gap-5">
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
              (ev) => ev.event_kind === 'resolution' || ev.event_kind === 'system'
            );

            return (
              <section
                key={turn.turn_number}
                className="overflow-hidden rounded-xl border border-slate-800 bg-[#10151e] shadow-lg"
              >
                {/* Turn Header */}
                <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#0d121a] px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <span className="rounded border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 font-mono text-xs font-semibold text-amber-300">
                      TURNO {turn.turn_number}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">
                      Pan {turn.metrics.bread_price} zł · Reserva {turn.metrics.food_reserve} ·
                      Tensión {Math.round(turn.metrics.city_tension)}%
                    </span>
                  </div>
                  <span className="font-mono text-[10px] text-slate-500">
                    {new Date(turn.created_at).toLocaleString()}
                  </span>
                </header>

                <div className="flex flex-col gap-4 p-4">
                  {/* Decision Cards */}
                  {decisionEvents.length > 0 && (
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      {decisionEvents.map((ev, idx) => {
                        const actor = ev.actor_id ? charById.get(ev.actor_id) : null;
                        const target = ev.target_id ? charById.get(ev.target_id) : null;

                        return (
                          <article
                            key={ev.id ?? `t${turn.turn_number}-ev-${idx}`}
                            className={cn(
                              'flex flex-col justify-between rounded-lg border p-3.5',
                              ev.revealed_secret
                                ? 'border-rose-500/40 bg-rose-950/15'
                                : 'border-slate-800 bg-[#0b0f16]'
                            )}
                          >
                            <div>
                              <div className="flex items-start justify-between gap-2">
                                <button
                                  type="button"
                                  disabled={!actor}
                                  onClick={() => actor && setInspectedCharacter(actor.id)}
                                  className="flex min-w-0 items-center gap-2.5 text-left hover:opacity-90"
                                >
                                  {actor && (
                                    <CharacterEmblem
                                      characterId={actor.id}
                                      isChaos={actor.is_chaos}
                                      size={34}
                                    />
                                  )}
                                  <div className="min-w-0">
                                    <div className="truncate text-sm font-semibold text-amber-100">
                                      {actor?.name ?? ev.actor_id ?? 'Agente'}
                                    </div>
                                    <div className="truncate font-mono text-[10px] text-amber-300/75">
                                      {actor?.ethical_doctrine ?? 'Doctrina local'}
                                    </div>
                                  </div>
                                </button>

                                <div className="flex flex-col items-end gap-1 shrink-0">
                                  {ev.action_type && (
                                    <span
                                      className={cn(
                                        'rounded border px-2 py-0.5 font-mono text-[10px] uppercase',
                                        ACTION_BADGE_STYLES[ev.action_type]
                                      )}
                                    >
                                      {ev.action_type}
                                    </span>
                                  )}
                                  {ev.fallback_used && (
                                    <span className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900/90 px-1.5 py-0.5 font-mono text-[9.5px] text-slate-400">
                                      <Cpu className="h-2.5 w-2.5" />
                                      Respaldo determinista
                                    </span>
                                  )}
                                </div>
                              </div>

                              {target && (
                                <div className="mt-2 font-mono text-[11px] text-slate-400">
                                  Objetivo:{' '}
                                  <button
                                    type="button"
                                    onClick={() => setInspectedCharacter(target.id)}
                                    className="text-slate-200 underline decoration-slate-600 underline-offset-2 hover:text-amber-200"
                                  >
                                    {target.name}
                                  </button>
                                </div>
                              )}

                              {ev.monologue && (
                                <blockquote className="mt-2.5 border-l-2 border-amber-500/35 pl-3 font-serif text-[15px] italic leading-relaxed text-slate-200">
                                  «{ev.monologue}»
                                </blockquote>
                              )}

                              {ev.resolution_text && (
                                <p className="mt-2 text-xs leading-relaxed text-slate-400">
                                  {ev.resolution_text}
                                </p>
                              )}
                            </div>

                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2 font-mono text-[10.5px]">
                              <span
                                className={cn(
                                  ev.trust_delta > 0
                                    ? 'text-emerald-300'
                                    : ev.trust_delta < 0
                                      ? 'text-rose-400'
                                      : 'text-slate-500'
                                )}
                              >
                                Confianza:{' '}
                                {ev.trust_delta > 0
                                  ? `+${ev.trust_delta}`
                                  : ev.trust_delta}
                              </span>

                              {ev.revealed_secret && (
                                <span className="inline-flex items-center gap-1 rounded border border-rose-500/50 bg-rose-950/60 px-2 py-0.5 text-[10px] uppercase text-rose-200">
                                  <AlertTriangle className="h-3 w-3" />
                                  Secreto revelado
                                </span>
                              )}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}

                  {/* Referee Resolution Summary */}
                  <div className="rounded-lg border border-slate-800 bg-[#0d121a] p-3.5">
                    <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-amber-300">
                      <Gavel className="h-3.5 w-3.5" />
                      <span>Resolución del árbitro</span>
                    </div>
                    <p className="mt-1.5 font-serif text-[15px] leading-relaxed text-slate-200">
                      {turn.summary_text ||
                        turn.world_state.last_turn_summary ||
                        'Sin incidencias extraordinarias registradas.'}
                    </p>
                    {systemEvents.length > 0 && (
                      <ul className="mt-2 space-y-1 border-t border-slate-800/70 pt-2 text-xs text-slate-400">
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
                    <div className="rounded-lg border border-rose-900/50 bg-rose-950/20 p-3.5">
                      <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-rose-300">
                        <ShieldAlert className="h-3.5 w-3.5" />
                        <span>Decretos Ukaz aplicados ({turn.ukaz.length})</span>
                      </div>
                      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {turn.ukaz.map((ukaz) => {
                          const targetName = ukaz.target_id
                            ? charById.get(ukaz.target_id)?.name ?? ukaz.target_id
                            : null;
                          return (
                            <div
                              key={ukaz.id}
                              className="flex items-start justify-between gap-2 rounded border border-rose-500/30 bg-[#120b0e] p-2.5 text-xs"
                            >
                              <div>
                                <div className="flex items-center gap-1.5 font-medium text-rose-100">
                                  <Scroll className="h-3.5 w-3.5 text-rose-400" />
                                  {ukaz.title}
                                </div>
                                <p className="mt-0.5 text-[11px] text-slate-400">
                                  {ukaz.description}
                                </p>
                                {targetName && (
                                  <span className="mt-1 inline-block font-mono text-[10px] text-amber-300">
                                    Objetivo: {targetName}
                                  </span>
                                )}
                              </div>
                              <div className="shrink-0 text-right font-mono text-[10px] text-rose-300">
                                <div>Niv. {ukaz.intensity}</div>
                                <div className="text-slate-400">{ukaz.remaining_turns} t.</div>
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
  );
}
