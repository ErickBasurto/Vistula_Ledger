import { useMemo } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Newspaper,
  ScrollText,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';

import { cn } from '../../lib/cn';
import { useLedgerStore, type ChroniclePresetFilter } from '../../store/useLedgerStore';
import type { CharacterDef, TurnRecord } from '../../types/api';

type HeadlineTone = 'crimson' | 'amber' | 'emerald' | 'slate';

interface DispatchHeadline {
  id: string;
  tag: string;
  text: string;
  tone: HeadlineTone;
  filter: ChroniclePresetFilter;
}

const HEADLINE_TONE_STYLES: Record<
  HeadlineTone,
  { card: string; badge: string }
> = {
  crimson: {
    card: 'border-[#8f2d2a]/55 bg-[#201212]/90 hover:border-[#c9534f]/80 hover:bg-[#2a1515]',
    badge: 'border-[#8f2d2a]/70 bg-[#321515] text-[#f4b6b2]',
  },
  amber: {
    card: 'border-[#c99348]/40 bg-[#1b1610]/90 hover:border-[#c99348]/75 hover:bg-[#241c13]',
    badge: 'border-[#c99348]/55 bg-[#2a2013] text-[#f1d198]',
  },
  emerald: {
    card: 'border-emerald-500/35 bg-[#101c17]/90 hover:border-emerald-400/65 hover:bg-[#13241d]',
    badge: 'border-emerald-500/45 bg-emerald-950/60 text-emerald-200',
  },
  slate: {
    card: 'border-[#b6a78d]/25 bg-[#171512]/90 hover:border-[#c99348]/55 hover:bg-[#1e1a16]',
    badge: 'border-[#b6a78d]/30 bg-[#211d18] text-[#d6c8b2]',
  },
};

function formatSignedDelta(value: number, suffix = ''): string {
  const rounded = Math.round(value);
  if (rounded > 0) return `+${rounded}${suffix}`;
  return `${rounded}${suffix}`;
}

function getDeltaColorClass(delta: number, higherIsBetter: boolean): string {
  const rounded = Math.round(delta);
  if (rounded === 0) return 'text-[#b6a78d]/75';
  const isPositiveOutcome = higherIsBetter ? rounded > 0 : rounded < 0;
  return isPositiveOutcome ? 'text-emerald-300' : 'text-[#e58c88]';
}

function extractHeadlines(
  latestTurn: TurnRecord,
  charById: Map<string, CharacterDef>,
  activeCount: number,
): DispatchHeadline[] {
  const turnStr = String(latestTurn.turn_number);
  const headlines: DispatchHeadline[] = [];
  const seenKeys = new Set<string>();

  const getName = (id: string | null | undefined): string => {
    if (!id) return 'Vecino';
    const c = charById.get(id);
    return c?.short_name || c?.name || id;
  };

  const pushUnique = (item: DispatchHeadline) => {
    if (headlines.length >= 3) return;
    const dedupeKey = `${item.tag}:${item.text}`;
    if (seenKeys.has(dedupeKey)) return;
    seenKeys.add(dedupeKey);
    headlines.push(item);
  };

  // 1. Secretos expuestos en el turno
  for (const ev of latestTurn.events) {
    if (!ev.revealed_secret) continue;
    const exposedId = ev.target_id ?? ev.actor_id;
    const exposedName = getName(exposedId);
    pushUnique({
      id: `secret-ev-${ev.id ?? exposedId ?? headlines.length}`,
      tag: 'Secreto',
      text: `Escándalo público: sale a la luz el secreto de ${exposedName}`,
      tone: 'crimson',
      filter: {
        turn: turnStr,
        character: exposedId ?? undefined,
        action: ev.action_type ?? undefined,
      },
    });
  }

  for (const sec of latestTurn.world_state.revealed_secrets) {
    if (sec.revealed_turn !== latestTurn.turn_number) continue;
    const exposedName = getName(sec.character_id);
    pushUnique({
      id: `secret-ws-${sec.character_id}`,
      tag: 'Secreto',
      text: `Expediente abierto: secreto expuesto de ${exposedName}`,
      tone: 'crimson',
      filter: {
        turn: turnStr,
        character: sec.character_id,
      },
    });
  }

  // 2. Robos y delaciones
  for (const ev of latestTurn.events) {
    if (ev.event_kind !== 'decision') continue;
    if (ev.action_type !== 'delatar' && ev.action_type !== 'robar') continue;
    const actorName = getName(ev.actor_id);
    const targetName = ev.target_id ? getName(ev.target_id) : null;

    if (ev.action_type === 'delatar') {
      pushUnique({
        id: `delatar-${ev.id ?? ev.actor_id ?? headlines.length}`,
        tag: 'Delación',
        text: targetName
          ? `${actorName} señala a ${targetName} ante la vigilancia`
          : `${actorName} presenta denuncia confidencial`,
        tone: 'crimson',
        filter: {
          turn: turnStr,
          character: ev.actor_id ?? undefined,
          action: 'delatar',
        },
      });
    } else {
      pushUnique({
        id: `robar-${ev.id ?? ev.actor_id ?? headlines.length}`,
        tag: 'Hurto',
        text: targetName
          ? `${actorName} sustrae recursos a ${targetName}`
          : `${actorName} ejecuta un hurto nocturno`,
        tone: 'crimson',
        filter: {
          turn: turnStr,
          character: ev.actor_id ?? undefined,
          action: 'robar',
        },
      });
    }
  }

  // 3. Moras de deuda
  for (const debt of latestTurn.world_state.debts) {
    if (debt.paid || !debt.defaulted) continue;
    pushUnique({
      id: `mora-${debt.id}`,
      tag: 'Mora',
      text: `${getName(debt.debtor_id)} cae en mora (${debt.amount} zł) ante ${getName(debt.creditor_id)}`,
      tone: 'amber',
      filter: {
        turn: turnStr,
        character: debt.debtor_id,
      },
    });
  }

  // 4. Mayores saltos de confianza
  const trustSwings = latestTurn.events
    .filter((ev) => ev.event_kind === 'decision' && ev.trust_delta !== 0)
    .sort((a, b) => Math.abs(b.trust_delta) - Math.abs(a.trust_delta));

  for (const ev of trustSwings) {
    const actorName = getName(ev.actor_id);
    const targetName = ev.target_id ? getName(ev.target_id) : null;
    const isGain = ev.trust_delta > 0;

    pushUnique({
      id: `trust-${ev.id ?? ev.actor_id ?? headlines.length}`,
      tag: isGain ? 'Alianza' : 'Ruptura',
      text: isGain
        ? targetName
          ? `${actorName} y ${targetName} estrechan lazos (+${Math.round(ev.trust_delta)})`
          : `${actorName} suma crédito vecinal (+${Math.round(ev.trust_delta)})`
        : targetName
          ? `Ruptura entre ${actorName} y ${targetName} (${Math.round(ev.trust_delta)})`
          : `Fricción social en torno a ${actorName} (${Math.round(ev.trust_delta)})`,
      tone: isGain ? 'emerald' : 'crimson',
      filter: {
        turn: turnStr,
        character: ev.actor_id ?? undefined,
        action: ev.action_type ?? undefined,
      },
    });
  }

  // 5. Decretos Ukaz activos o promulgados
  const decrees =
    latestTurn.ukaz.length > 0 ? latestTurn.ukaz : latestTurn.world_state.active_ukaz;
  for (const ukaz of decrees) {
    pushUnique({
      id: `ukaz-${ukaz.id}`,
      tag: 'Ukaz',
      text: `Decreto vigente: ${ukaz.title} (Niv. ${ukaz.intensity})`,
      tone: 'amber',
      filter: {
        turn: turnStr,
        character: ukaz.target_id ?? undefined,
      },
    });
  }

  // 6. Relleno determinista o edición de apertura Turno 0
  if (latestTurn.turn_number === 0) {
    pushUnique({
      id: 'opening-watch',
      tag: 'Apertura',
      text: `${activeCount} ciudadanos registrados bajo vigilancia nocturna en el Vístula`,
      tone: 'slate',
      filter: { turn: '0' },
    });
    pushUnique({
      id: 'opening-bread',
      tag: 'Abasto',
      text: `Pan cotizado a ${latestTurn.metrics.bread_price} zł · Reserva urbana en ${latestTurn.metrics.food_reserve} rac.`,
      tone: 'amber',
      filter: { turn: '0' },
    });
  }

  if (headlines.length < 2) {
    for (const ev of latestTurn.events) {
      if (ev.event_kind !== 'decision' || !ev.actor_id) continue;
      pushUnique({
        id: `ev-${ev.id ?? ev.actor_id}-${headlines.length}`,
        tag: ev.action_type ? ev.action_type.replace('_', '/') : 'Crónica',
        text: ev.resolution_text || `${getName(ev.actor_id)} actúa en el Vístula`,
        tone: 'slate',
        filter: {
          turn: turnStr,
          character: ev.actor_id,
          action: ev.action_type ?? undefined,
        },
      });
      if (headlines.length >= 2) break;
    }
  }

  if (headlines.length === 0) {
    pushUnique({
      id: `summary-${turnStr}`,
      tag: 'Parte',
      text:
        latestTurn.summary_text ||
        latestTurn.world_state.last_turn_summary ||
        `Crónica del turno ${turnStr} lista para consulta`,
      tone: 'slate',
      filter: { turn: turnStr },
    });
  }

  return headlines.slice(0, 3);
}

export function TurnDispatch() {
  const activeTimeline = useLedgerStore((s) => s.activeTimeline);
  const characters = useLedgerStore((s) => s.characters);
  const dispatchCollapsed = useLedgerStore((s) => s.dispatchCollapsed);
  const toggleDispatchCollapsed = useLedgerStore((s) => s.toggleDispatchCollapsed);
  const openChronicleFiltered = useLedgerStore((s) => s.openChronicleFiltered);

  const charById = useMemo(() => {
    const map = new Map<string, CharacterDef>();
    for (const c of characters) {
      map.set(c.id, c);
    }
    return map;
  }, [characters]);

  const { latestTurn, prevTurn } = useMemo(() => {
    if (!activeTimeline || activeTimeline.turns.length === 0) {
      return { latestTurn: null, prevTurn: null };
    }
    const sorted = [...activeTimeline.turns].sort((a, b) => a.turn_number - b.turn_number);
    return {
      latestTurn: sorted[sorted.length - 1],
      prevTurn: sorted.length >= 2 ? sorted[sorted.length - 2] : null,
    };
  }, [activeTimeline]);

  const headlines = useMemo(() => {
    if (!latestTurn || !activeTimeline) return [];
    return extractHeadlines(
      latestTurn,
      charById,
      activeTimeline.active_character_ids.length,
    );
  }, [latestTurn, activeTimeline, charById]);

  if (!activeTimeline || !latestTurn) {
    return null;
  }

  const breadDelta = prevTurn
    ? latestTurn.metrics.bread_price - prevTurn.metrics.bread_price
    : 0;
  const reserveDelta = prevTurn
    ? latestTurn.metrics.food_reserve - prevTurn.metrics.food_reserve
    : 0;
  const tensionDelta = prevTurn
    ? latestTurn.metrics.city_tension - prevTurn.metrics.city_tension
    : 0;

  return (
    <section
      data-tour="turn-dispatch"
      aria-label="Boletín del Vístula"
      className="shrink-0 border-b border-[#b6a78d]/20 bg-gradient-to-r from-[#16120e] via-[#191511] to-[#14110e] px-4 py-1.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Cabecera de gaceta y deltas */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <Newspaper className="h-3.5 w-3.5 shrink-0 text-[#c99348]" />
            <span className="font-serif text-[13px] font-semibold tracking-wide text-[#f1e5ce]">
              Boletín del Vístula
            </span>
            <span className="rounded-sm border border-[#c99348]/40 bg-[#251d13] px-1.5 py-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-wider text-[#e9c88c] tabular-nums">
              Ed. T{latestTurn.turn_number}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[10.5px] tabular-nums text-[#b6a78d]">
            <span>
              Pan <strong className="text-[#e7dcc6]">{latestTurn.metrics.bread_price} zł</strong>
              {prevTurn && (
                <span className={cn('ml-1', getDeltaColorClass(breadDelta, false))}>
                  ({formatSignedDelta(breadDelta)})
                </span>
              )}
            </span>

            <span className="text-[#b6a78d]/35">·</span>

            <span>
              Reserva <strong className="text-[#e7dcc6]">{latestTurn.metrics.food_reserve}</strong>
              {prevTurn && (
                <span className={cn('ml-1', getDeltaColorClass(reserveDelta, true))}>
                  ({formatSignedDelta(reserveDelta)})
                </span>
              )}
            </span>

            <span className="text-[#b6a78d]/35">·</span>

            <span>
              Tensión{' '}
              <strong className="text-[#e7dcc6]">
                {Math.round(latestTurn.metrics.city_tension)}%
              </strong>
              {prevTurn && (
                <span className={cn('ml-1', getDeltaColorClass(tensionDelta, false))}>
                  ({formatSignedDelta(tensionDelta, '%')})
                </span>
              )}
            </span>
          </div>
        </div>

        {/* Botón compacto para plegar/expandir */}
        <button
          type="button"
          onClick={toggleDispatchCollapsed}
          aria-expanded={!dispatchCollapsed}
          className="inline-flex shrink-0 items-center gap-1 rounded-sm border border-[#b6a78d]/25 bg-[#12100e] px-2 py-0.5 font-mono text-[10px] text-[#b6a78d] transition hover:border-[#c99348]/55 hover:text-[#f2d6a0]"
        >
          {dispatchCollapsed ? (
            <>
              <span>Titulares ({headlines.length})</span>
              <ChevronDown className="h-3 w-3" />
            </>
          ) : (
            <>
              <span>Plegar</span>
              <ChevronUp className="h-3 w-3" />
            </>
          )}
        </button>
      </div>

      {!dispatchCollapsed && headlines.length > 0 && (
        <div className="mt-1.5 grid grid-cols-1 gap-1.5 md:grid-cols-3">
          {headlines.map((headline) => {
            const styles = HEADLINE_TONE_STYLES[headline.tone];
            return (
              <button
                key={headline.id}
                type="button"
                onClick={() => openChronicleFiltered(headline.filter)}
                title="Abrir Crónica filtrada por este titular"
                className={cn(
                  'group flex items-center gap-2 rounded-sm border px-2.5 py-1.5 text-left transition',
                  styles.card,
                )}
              >
                <span
                  className={cn(
                    'inline-flex shrink-0 items-center gap-1 rounded-sm border px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-wider',
                    styles.badge,
                  )}
                >
                  {headline.tone === 'crimson' ? (
                    <AlertTriangle className="h-2.5 w-2.5" />
                  ) : headline.tone === 'amber' ? (
                    <ShieldAlert className="h-2.5 w-2.5" />
                  ) : headline.tone === 'emerald' ? (
                    <TrendingUp className="h-2.5 w-2.5" />
                  ) : (
                    <ScrollText className="h-2.5 w-2.5" />
                  )}
                  <span>{headline.tag}</span>
                </span>

                <span className="min-w-0 flex-1 truncate font-serif text-[13px] text-[#e7dcc6] group-hover:text-[#f8ecd4]">
                  {headline.text}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
