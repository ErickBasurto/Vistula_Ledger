import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Coins,
  Eye,
  Heart,
  Lock,
  MapPin,
  MessageSquareQuote,
  Scale,
  Unlock,
  Users,
  Wheat,
  X,
} from 'lucide-react';

import { cn } from '../../lib/cn';
import { useLedgerStore } from '../../store/useLedgerStore';
import type { ActionType, CharacterDef, DistrictId } from '../../types/api';
import { CharacterEmblem } from '../emblems/CharacterEmblem';

type SortKey = 'wealth' | 'debt' | 'rations' | 'morale' | 'suspicion';
type SortDirection = 'desc' | 'asc';

interface SortOptionDef {
  key: SortKey;
  label: string;
}

const SORT_OPTIONS: readonly SortOptionDef[] = [
  { key: 'wealth', label: 'Riqueza' },
  { key: 'debt', label: 'Deuda' },
  { key: 'rations', label: 'Pan' },
  { key: 'morale', label: 'Moral' },
  { key: 'suspicion', label: 'Sospecha' },
];

const FALLBACK_DISTRICT_NAMES: Record<DistrictId, string> = {
  stocznia: 'Stocznia',
  rynek: 'Rynek',
  ratusz: 'Ratusz',
  kamienice: 'Kamienice',
  cisne_negro: 'El Cisne Negro',
  kosciol: 'Kościół',
  poddasze: 'Poddasze',
};

const ACTION_LABELS: Record<ActionType, string> = {
  trabajar: 'Trabajar',
  comerciar: 'Comerciar',
  prestar: 'Prestar',
  compartir: 'Compartir',
  robar: 'Robar',
  delatar: 'Delatar',
  observar: 'Observar',
  predicar_agitar: 'Predicar / Agitar',
};

interface CensusEntry {
  character: CharacterDef;
  districtId: DistrictId;
  districtName: string;
  zlotys: number;
  rations: number;
  morale: number;
  suspicion: number;
  activeDebt: number;
  activeCredit: number;
  avgReputation: number;
  secretRevealed: boolean;
  lastAction: ActionType | null;
  monologueExcerpt: string;
  monologueTurn: number | null;
}

function formatSignedReputation(value: number): string {
  const rounded = Math.round(value);
  return rounded > 0 ? `+${rounded}` : `${rounded}`;
}

export function CensusDrawer() {
  const activeTimeline = useLedgerStore((s) => s.activeTimeline);
  const characters = useLedgerStore((s) => s.characters);
  const districts = useLedgerStore((s) => s.districts);
  const closeDrawer = useLedgerStore((s) => s.closeDrawer);
  const setInspectedCharacter = useLedgerStore((s) => s.setInspectedCharacter);

  const [sortKey, setSortKey] = useState<SortKey>('wealth');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');

  const latestTurn = useMemo(() => {
    if (!activeTimeline || activeTimeline.turns.length === 0) return null;
    return activeTimeline.turns[activeTimeline.turns.length - 1];
  }, [activeTimeline]);

  const districtNameById = useMemo(() => {
    const map: Record<string, string> = { ...FALLBACK_DISTRICT_NAMES };
    for (const district of districts) {
      map[district.id] = district.name;
    }
    return map;
  }, [districts]);

  const characterById = useMemo(() => {
    const map = new Map<string, CharacterDef>();
    for (const character of characters) {
      map.set(character.id, character);
    }
    return map;
  }, [characters]);

  const entries = useMemo<CensusEntry[]>(() => {
    if (!activeTimeline) return [];

    const activeIds = activeTimeline.active_character_ids;
    const world = latestTurn?.world_state ?? null;
    const turns = activeTimeline.turns;

    const latestMonologueByActor = new Map<string, { text: string; turn: number }>();
    for (let t = turns.length - 1; t >= 0; t -= 1) {
      const turn = turns[t];
      for (let e = turn.events.length - 1; e >= 0; e -= 1) {
        const ev = turn.events[e];
        if (ev.actor_id && ev.monologue && !latestMonologueByActor.has(ev.actor_id)) {
          const clean = ev.monologue.trim();
          if (clean.length > 0) {
            latestMonologueByActor.set(ev.actor_id, { text: clean, turn: turn.turn_number });
          }
        }
      }
    }

    return activeIds
      .map((id): CensusEntry | null => {
        const character = characterById.get(id);
        if (!character) return null;

        const agentState = world?.agents[id] ?? null;
        const districtId: DistrictId = agentState?.district ?? character.home_district;
        const districtName = districtNameById[districtId] ?? districtId;

        const zlotys = agentState?.zlotys ?? character.initial_zlotys;
        const rations = agentState?.rations ?? character.initial_rations;
        const morale = Math.round(agentState?.morale ?? character.initial_morale);
        const suspicion = Math.round(agentState?.suspicion ?? character.initial_suspicion);
        const secretRevealed = agentState?.secret_revealed ?? false;
        const lastAction = agentState?.last_action ?? null;

        let activeDebt = 0;
        let activeCredit = 0;
        if (world) {
          for (const debt of world.debts) {
            if (debt.paid || debt.defaulted) continue;
            if (debt.debtor_id === id) {
              activeDebt += debt.amount;
            }
            if (debt.creditor_id === id) {
              activeCredit += debt.amount;
            }
          }
        }

        let avgReputation = 0;
        if (world && activeIds.length > 1) {
          let sumTrust = 0;
          let peers = 0;
          for (const otherId of activeIds) {
            if (otherId === id) continue;
            sumTrust += world.trust_matrix[otherId]?.[id] ?? 0;
            peers += 1;
          }
          avgReputation = peers > 0 ? sumTrust / peers : 0;
        }

        const latestMonologue = latestMonologueByActor.get(id);

        return {
          character,
          districtId,
          districtName,
          zlotys,
          rations,
          morale,
          suspicion,
          activeDebt,
          activeCredit,
          avgReputation,
          secretRevealed,
          lastAction,
          monologueExcerpt: latestMonologue?.text ?? character.quote,
          monologueTurn: latestMonologue?.turn ?? null,
        };
      })
      .filter((entry): entry is CensusEntry => entry !== null);
  }, [activeTimeline, latestTurn, characterById, districtNameById]);

  const sortedEntries = useMemo(() => {
    const getMetric = (entry: CensusEntry): number => {
      switch (sortKey) {
        case 'wealth':
          return entry.zlotys;
        case 'debt':
          return entry.activeDebt;
        case 'rations':
          return entry.rations;
        case 'morale':
          return entry.morale;
        case 'suspicion':
          return entry.suspicion;
      }
    };

    const factor = sortDir === 'desc' ? -1 : 1;
    return [...entries].sort((a, b) => {
      const diff = getMetric(a) - getMetric(b);
      if (diff !== 0) {
        return diff * factor;
      }
      return a.character.name.localeCompare(b.character.name, 'es');
    });
  }, [entries, sortKey, sortDir]);

  const handleSortClick = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  return (
    <div className="flex h-full flex-col bg-[#12100e] text-[#e7dcc6]">
      {/* Cabecera fija */}
      <header className="shrink-0 border-b border-[#b6a78d]/15 bg-[#161310] px-4 py-3.5 sm:px-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <Users className="h-4.5 w-4.5 shrink-0 text-[#c99348]" />
            <h2 className="truncate font-serif text-xl font-bold tracking-tight text-[#f0e5d1]">
              Censo Rápido de Habitantes
            </h2>
            <span className="shrink-0 rounded-sm border border-[#c99348]/40 bg-[#1c1916] px-2 py-0.5 font-mono text-[11px] tabular-nums text-[#c99348]">
              {entries.length} activos
            </span>
          </div>

          <button
            type="button"
            onClick={closeDrawer}
            aria-label="Cerrar censo"
            title="Cerrar censo (P / Esc)"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-sm border border-[#b6a78d]/20 bg-[#1c1916] text-[#b6a78d] transition hover:border-[#c99348]/50 hover:text-[#e7dcc6]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Barra de ordenamiento en una fila */}
        <div className="mt-3 flex items-center justify-between gap-2 overflow-x-auto pb-0.5">
          <div
            className="flex items-center gap-1.5"
            role="group"
            aria-label="Ordenar habitantes por"
          >
            <span className="mr-1 shrink-0 font-mono text-[10px] uppercase tracking-wider text-[#b6a78d]/80">
              Ordenar:
            </span>
            {SORT_OPTIONS.map((option) => {
              const active = sortKey === option.key;
              return (
                <button
                  key={option.key}
                  type="button"
                  onClick={() => handleSortClick(option.key)}
                  aria-pressed={active}
                  className={cn(
                    'inline-flex shrink-0 items-center gap-1 rounded-sm border px-2.5 py-1 font-mono text-[11px] font-medium transition',
                    active
                      ? 'border-[#c99348]/70 bg-[#261f15] text-[#f2d6a0]'
                      : 'border-[#b6a78d]/20 bg-[#181512] text-[#b6a78d] hover:border-[#b6a78d]/45 hover:text-[#e7dcc6]',
                  )}
                >
                  <span>{option.label}</span>
                  {active &&
                    (sortDir === 'desc' ? (
                      <ArrowDown className="h-3 w-3 text-[#c99348]" />
                    ) : (
                      <ArrowUp className="h-3 w-3 text-[#c99348]" />
                    ))}
                </button>
              );
            })}
          </div>

          <span className="hidden shrink-0 font-mono text-[10px] text-[#b6a78d]/70 sm:inline">
            Clic en una ficha para abrir su expediente
          </span>
        </div>
      </header>

      {/* Cuadrícula responsiva con todos los habitantes activos */}
      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
        {sortedEntries.length === 0 ? (
          <div className="archival-card rounded-sm p-6 text-center">
            <p className="font-serif text-lg text-[#e7dcc6]">
              Sin habitantes registrados en esta crónica
            </p>
            <p className="mt-1 text-xs text-[#b6a78d]">
              Inicia o selecciona una línea temporal para consultar el censo.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {sortedEntries.map((entry) => {
              const { character } = entry;
              const repRounded = Math.round(entry.avgReputation);
              const repTone =
                repRounded >= 15
                  ? 'text-emerald-300 border-emerald-700/45 bg-emerald-950/30'
                  : repRounded <= -15
                    ? 'text-[#f0b4b0] border-[#8f2d2a]/60 bg-[#2a1211]/70'
                    : 'text-[#e7dcc6] border-[#b6a78d]/25 bg-[#151311]';

              return (
                <button
                  key={character.id}
                  type="button"
                  onClick={() => setInspectedCharacter(character.id)}
                  className={cn(
                    'archival-card group flex flex-col justify-between rounded-sm p-3.5 text-left transition hover:border-[#c99348]/70 hover:bg-[#1a1714]',
                    character.is_chaos && 'border-[#8f2d2a]/40',
                  )}
                >
                  <div>
                    {/* Identidad + Distrito + Secreto */}
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <CharacterEmblem character={character} size={38} />
                        <div className="min-w-0">
                          <h3 className="truncate font-serif text-base font-bold leading-tight text-[#e7dcc6] group-hover:text-[#c99348]">
                            {character.name}
                          </h3>
                          <p className="truncate text-[11px] font-medium text-[#c99348]/90">
                            {character.role}
                          </p>
                          <p className="mt-0.5 inline-flex items-center gap-1 font-mono text-[10px] text-[#b6a78d]">
                            <MapPin className="h-2.5 w-2.5 shrink-0 text-[#c99348]/80" />
                            <span className="truncate">{entry.districtName}</span>
                          </p>
                        </div>
                      </div>

                      <span
                        className={cn(
                          'inline-flex shrink-0 items-center gap-1 rounded-sm border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider',
                          entry.secretRevealed
                            ? 'border-[#8f2d2a] bg-[#8f2d2a]/35 text-[#f3d1cf]'
                            : 'border-[#b6a78d]/25 bg-[#151311] text-[#b6a78d]',
                        )}
                      >
                        {entry.secretRevealed ? (
                          <Unlock className="h-2.5 w-2.5" />
                        ) : (
                          <Lock className="h-2.5 w-2.5" />
                        )}
                        <span>{entry.secretRevealed ? 'Expuesto' : 'Oculto'}</span>
                      </span>
                    </div>

                    {/* Métricas económicas y psicológicas */}
                    <div className="mt-3 grid grid-cols-3 gap-1.5 font-mono text-[11px] tabular-nums sm:grid-cols-6">
                      <div
                        className={cn(
                          'rounded-sm border px-1.5 py-1',
                          sortKey === 'wealth'
                            ? 'border-[#c99348]/55 bg-[#221c14]'
                            : 'border-[#b6a78d]/15 bg-[#151311]',
                        )}
                        title="Capital en złoty"
                      >
                        <div className="flex items-center gap-1 text-[9px] uppercase text-[#b6a78d]/80">
                          <Coins className="h-2.5 w-2.5 text-[#c99348]" />
                          <span>zł</span>
                        </div>
                        <div className="font-semibold text-[#e7dcc6]">{entry.zlotys}</div>
                      </div>

                      <div
                        className={cn(
                          'rounded-sm border px-1.5 py-1',
                          sortKey === 'rations'
                            ? 'border-[#c99348]/55 bg-[#221c14]'
                            : 'border-[#b6a78d]/15 bg-[#151311]',
                        )}
                        title="Raciones de pan"
                      >
                        <div className="flex items-center gap-1 text-[9px] uppercase text-[#b6a78d]/80">
                          <Wheat className="h-2.5 w-2.5 text-[#c99348]" />
                          <span>Pan</span>
                        </div>
                        <div
                          className={cn(
                            'font-semibold',
                            entry.rations <= 1 ? 'text-[#f08b86]' : 'text-[#e7dcc6]',
                          )}
                        >
                          {entry.rations}
                        </div>
                      </div>

                      <div
                        className={cn(
                          'rounded-sm border px-1.5 py-1',
                          sortKey === 'debt'
                            ? 'border-[#c99348]/55 bg-[#221c14]'
                            : 'border-[#b6a78d]/15 bg-[#151311]',
                        )}
                        title={
                          entry.activeCredit > 0
                            ? `Deuda activa: ${entry.activeDebt} zł · A favor: ${entry.activeCredit} zł`
                            : `Deuda activa: ${entry.activeDebt} zł`
                        }
                      >
                        <div className="flex items-center gap-1 text-[9px] uppercase text-[#b6a78d]/80">
                          <Scale className="h-2.5 w-2.5 text-[#b6a78d]" />
                          <span>Deuda</span>
                        </div>
                        <div
                          className={cn(
                            'font-semibold',
                            entry.activeDebt > 0 ? 'text-[#f0b4b0]' : 'text-[#b6a78d]',
                          )}
                        >
                          {entry.activeDebt}
                        </div>
                      </div>

                      <div
                        className={cn(
                          'rounded-sm border px-1.5 py-1',
                          sortKey === 'morale'
                            ? 'border-[#c99348]/55 bg-[#221c14]'
                            : 'border-[#b6a78d]/15 bg-[#151311]',
                        )}
                        title="Moral actual"
                      >
                        <div className="flex items-center gap-1 text-[9px] uppercase text-[#b6a78d]/80">
                          <Heart className="h-2.5 w-2.5 text-emerald-400/80" />
                          <span>Moral</span>
                        </div>
                        <div className="font-semibold text-[#e7dcc6]">{entry.morale}%</div>
                      </div>

                      <div
                        className={cn(
                          'rounded-sm border px-1.5 py-1',
                          sortKey === 'suspicion'
                            ? 'border-[#c99348]/55 bg-[#221c14]'
                            : 'border-[#b6a78d]/15 bg-[#151311]',
                        )}
                        title="Nivel de sospecha"
                      >
                        <div className="flex items-center gap-1 text-[9px] uppercase text-[#b6a78d]/80">
                          <AlertTriangle className="h-2.5 w-2.5 text-amber-400/80" />
                          <span>Sosp.</span>
                        </div>
                        <div
                          className={cn(
                            'font-semibold',
                            entry.suspicion >= 60 ? 'text-[#f08b86]' : 'text-[#e7dcc6]',
                          )}
                        >
                          {entry.suspicion}%
                        </div>
                      </div>

                      <div
                        className={cn('rounded-sm border px-1.5 py-1', repTone)}
                        title="Reputación media (confianza promedio recibida del elenco)"
                      >
                        <div className="flex items-center gap-1 text-[9px] uppercase opacity-80">
                          <Eye className="h-2.5 w-2.5" />
                          <span>Rep.</span>
                        </div>
                        <div className="font-semibold">
                          {formatSignedReputation(entry.avgReputation)}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Última acción + extracto del último monólogo */}
                  <div className="mt-3 border-t border-[#b6a78d]/15 pt-2.5">
                    <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                      <span className="text-[#b6a78d]/85">
                        Última acción:{' '}
                        <span className="font-semibold text-[#e7dcc6]">
                          {entry.lastAction
                            ? ACTION_LABELS[entry.lastAction]
                            : 'Sin turno ejecutado'}
                        </span>
                      </span>
                      {entry.monologueTurn !== null && (
                        <span className="text-[#c99348]/85 tabular-nums">
                          T{entry.monologueTurn}
                        </span>
                      )}
                    </div>

                    <p className="mt-1.5 flex items-start gap-1.5 text-[11px] italic leading-snug text-[#d4c7af]/90">
                      <MessageSquareQuote className="mt-0.5 h-3 w-3 shrink-0 text-[#c99348]/70" />
                      <span className="line-clamp-2">“{entry.monologueExcerpt}”</span>
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
