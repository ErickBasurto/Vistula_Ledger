import { useEffect, useMemo } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  ChevronRight,
  Coins,
  Compass,
  Eye,
  Flame,
  Landmark,
  Lock,
  ScrollText,
  Sparkles,
  Users,
  Wheat,
  X,
} from 'lucide-react';

import { cn } from '../../lib/cn';
import { useLedgerStore } from '../../store/useLedgerStore';
import type {
  ActionType,
  AgentState,
  CharacterDef,
  DebtRecord,
  DistrictDef,
  DistrictId,
  EventRecord,
} from '../../types/api';
import { CharacterEmblem } from '../emblems/CharacterEmblem';

const FALLBACK_DISTRICTS: DistrictDef[] = [
  {
    id: 'stocznia',
    name: 'Stocznia',
    subtitle: 'Astillero',
    description:
      'Grúas herrumbrosas sobre la ribera occidental del Vístula, talleres de remache y depósitos de carbón.',
    x: 165,
    y: 165,
    flavor_tag: 'Trabajo pesado y gremio',
    is_chaos_landmark: false,
  },
  {
    id: 'ratusz',
    name: 'Ratusz',
    subtitle: 'Tribunal y Archivo',
    description:
      'Edificio neoclásico de piedra gris que alberga la Junta de Racionamiento y los legajos reservados.',
    x: 445,
    y: 130,
    flavor_tag: 'Ley, cartillas y expediente',
    is_chaos_landmark: false,
  },
  {
    id: 'rynek',
    name: 'Rynek',
    subtitle: 'Mercado y Muelle',
    description:
      'Plaza adoquinada junto a los embarcaderos donde barcazas nocturnas descargan harina y rumores.',
    x: 730,
    y: 165,
    flavor_tag: 'Trueque, pan y estraperlo',
    is_chaos_landmark: false,
  },
  {
    id: 'kosciol',
    name: 'Kościół',
    subtitle: 'Parroquia',
    description:
      'Templo gótico de bóvedas ennegrecidas donde las velas acompañan vigilias y confesiones.',
    x: 985,
    y: 145,
    flavor_tag: 'Fe radical y expiación',
    is_chaos_landmark: true,
  },
  {
    id: 'kamienice',
    name: 'Kamienice',
    subtitle: 'Vecindario y Clínica',
    description:
      'Patios interiores de ladrillo oscuro, escaleras que todo lo oyen y un dispensario precario.',
    x: 235,
    y: 480,
    flavor_tag: 'Cuidado, chisme y deuda vecinal',
    is_chaos_landmark: false,
  },
  {
    id: 'poddasze',
    name: 'Poddasze',
    subtitle: 'Ático y Prensa Clandestina',
    description:
      'Buhardillas heladas sobre los tejados de pizarra donde circulan manuscritos y panfletos.',
    x: 580,
    y: 505,
    flavor_tag: 'Subsuelo, tinta y dinamita verbal',
    is_chaos_landmark: true,
  },
  {
    id: 'cisne_negro',
    name: 'El Cisne Negro',
    subtitle: 'Cabaret',
    description:
      'Sótano abovedado de terciopelo gastado, coñac turbio y apuestas a puerta cerrada.',
    x: 945,
    y: 465,
    flavor_tag: 'Lujuria, juego y olvido',
    is_chaos_landmark: true,
  },
];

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

export function InspectorDrawer() {
  const activeTimeline = useLedgerStore((s) => s.activeTimeline);
  const characters = useLedgerStore((s) => s.characters);
  const districts = useLedgerStore((s) => s.districts);
  const selectedDistrictId = useLedgerStore((s) => s.selectedDistrictId);
  const selectedCharacterId = useLedgerStore((s) => s.selectedCharacterId);
  const setSelectedDistrict = useLedgerStore((s) => s.setSelectedDistrict);
  const setSelectedCharacter = useLedgerStore((s) => s.setSelectedCharacter);
  const selectAdjacentCharacter = useLedgerStore((s) => s.selectAdjacentCharacter);
  const setInspectedCharacter = useLedgerStore((s) => s.setInspectedCharacter);
  const inspectedCharacterId = useLedgerStore((s) => s.inspectedCharacterId);
  const closeDrawer = useLedgerStore((s) => s.closeDrawer);

  useEffect(() => {
    const isEditable = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return true;
      return target.isContentEditable;
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (inspectedCharacterId !== null) return;
      if (isEditable(event.target) || isEditable(document.activeElement)) return;

      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        selectAdjacentCharacter(-1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        selectAdjacentCharacter(1);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectAdjacentCharacter, inspectedCharacterId]);

  const effectiveDistricts = useMemo(
    () => (districts.length > 0 ? districts : FALLBACK_DISTRICTS),
    [districts],
  );

  const latestTurn = useMemo(() => {
    if (!activeTimeline || activeTimeline.turns.length === 0) return null;
    return activeTimeline.turns[activeTimeline.turns.length - 1];
  }, [activeTimeline]);

  const characterMap = useMemo(() => {
    const map = new Map<string, CharacterDef>();
    for (const c of characters) {
      map.set(c.id, c);
    }
    return map;
  }, [characters]);

  const activeCharacterIdSet = useMemo(() => {
    if (!activeTimeline) return null;
    return new Set(activeTimeline.active_character_ids);
  }, [activeTimeline]);

  const agentsByDistrict = useMemo(() => {
    const grouped: Record<DistrictId, Array<{ char: CharacterDef; state: AgentState | null }>> = {
      stocznia: [],
      rynek: [],
      ratusz: [],
      kamienice: [],
      cisne_negro: [],
      kosciol: [],
      poddasze: [],
    };

    if (latestTurn) {
      const worldAgents = latestTurn.world_state.agents;
      const activeIds = activeTimeline?.active_character_ids ?? Object.keys(worldAgents);
      for (const id of activeIds) {
        const agent = worldAgents[id];
        const char = characterMap.get(id);
        if (!char) continue;
        const distId = agent?.district ?? char.home_district;
        grouped[distId].push({ char, state: agent ?? null });
      }
    } else if (activeTimeline) {
      for (const id of activeTimeline.active_character_ids) {
        const char = characterMap.get(id);
        if (!char) continue;
        grouped[char.home_district].push({ char, state: null });
      }
    } else {
      for (const char of characters) {
        grouped[char.home_district].push({ char, state: null });
      }
    }

    return grouped;
  }, [latestTurn, activeTimeline, characterMap, characters]);

  const selectedCharacterEntry = useMemo(() => {
    if (!selectedCharacterId) return null;
    if (activeCharacterIdSet && !activeCharacterIdSet.has(selectedCharacterId)) {
      return null;
    }
    const char = characterMap.get(selectedCharacterId);
    if (!char) return null;
    const agentState = latestTurn?.world_state.agents[char.id] ?? null;
    const currentDistrictId: DistrictId =
      agentState?.district ?? selectedDistrictId ?? char.home_district;
    return { char, state: agentState, currentDistrictId };
  }, [selectedCharacterId, activeCharacterIdSet, characterMap, latestTurn, selectedDistrictId]);

  const resolvedDistrict = useMemo(() => {
    if (selectedDistrictId) {
      const found = effectiveDistricts.find((d) => d.id === selectedDistrictId);
      if (found) return found;
    }

    const firstOccupied = effectiveDistricts.find(
      (d) => (agentsByDistrict[d.id]?.length ?? 0) > 0,
    );
    if (firstOccupied) return firstOccupied;

    return effectiveDistricts.find((d) => d.id === 'rynek') ?? effectiveDistricts[0];
  }, [selectedDistrictId, effectiveDistricts, agentsByDistrict]);

  const activeHeaderDistrictId: DistrictId = selectedCharacterEntry
    ? selectedCharacterEntry.currentDistrictId
    : resolvedDistrict.id;

  const activeDebts = useMemo<DebtRecord[]>(() => {
    if (!selectedCharacterEntry || !latestTurn) return [];
    const charId = selectedCharacterEntry.char.id;
    return latestTurn.world_state.debts.filter(
      (debt) => !debt.paid && (debt.creditor_id === charId || debt.debtor_id === charId),
    );
  }, [selectedCharacterEntry, latestTurn]);

  const lastTurnCharacterEvents = useMemo<EventRecord[]>(() => {
    if (!selectedCharacterEntry || !latestTurn) return [];
    const charId = selectedCharacterEntry.char.id;
    return latestTurn.events.filter((ev) => ev.actor_id === charId);
  }, [selectedCharacterEntry, latestTurn]);

  const districtOccupants = agentsByDistrict[resolvedDistrict.id] ?? [];

  const occupiedDistricts = useMemo(
    () =>
      effectiveDistricts.filter(
        (d) => d.id !== resolvedDistrict.id && (agentsByDistrict[d.id]?.length ?? 0) > 0,
      ),
    [effectiveDistricts, resolvedDistrict.id, agentsByDistrict],
  );

  const isCharacterMode = selectedCharacterEntry !== null;
  const activeCharacterIds = useMemo(
    () => activeTimeline?.active_character_ids ?? characters.map((c) => c.id),
    [activeTimeline, characters],
  );
  const totalActiveCharacters = activeCharacterIds.length;
  const currentCharPos = selectedCharacterEntry
    ? activeCharacterIds.indexOf(selectedCharacterEntry.char.id) + 1
    : 0;

  return (
    <div className="flex h-full flex-col bg-[#12100e] text-[#e7dcc6]">
      {/* Cabecera fija */}
      <header className="shrink-0 border-b border-[#b6a78d]/15 bg-[#161310] px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Compass className="h-4 w-4 shrink-0 text-[#c99348]" />
            <h2 className="truncate font-serif text-lg font-semibold tracking-tight text-[#f0e5d1]">
              {isCharacterMode ? 'Inspector de Habitante' : 'Inspector de Distrito'}
            </h2>
          </div>

          <button
            type="button"
            onClick={closeDrawer}
            aria-label="Cerrar inspector"
            title="Cerrar inspector"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-sm border border-[#b6a78d]/20 bg-[#1c1916] text-base leading-none text-[#b6a78d] transition hover:border-[#c99348]/50 hover:text-[#e7dcc6]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navegación rápida entre expedientes activos */}
        {totalActiveCharacters > 0 && (
          <div className="mt-2 flex items-center justify-between gap-2 rounded-sm border border-[#b6a78d]/15 bg-[#12100e] px-2 py-1">
            <button
              type="button"
              onClick={() => selectAdjacentCharacter(-1)}
              title="Habitante anterior (←)"
              className="inline-flex items-center gap-1 rounded-sm px-2 py-0.5 font-mono text-[10.5px] text-[#b6a78d] transition hover:bg-[#1c1916] hover:text-[#f2d6a0]"
            >
              ‹ Anterior
            </button>

            <span className="font-mono text-[10.5px] tabular-nums text-[#c99348]">
              {currentCharPos > 0 ? currentCharPos : '—'} / {totalActiveCharacters}
            </span>

            <button
              type="button"
              onClick={() => selectAdjacentCharacter(1)}
              title="Siguiente habitante (→)"
              className="inline-flex items-center gap-1 rounded-sm px-2 py-0.5 font-mono text-[10.5px] text-[#b6a78d] transition hover:bg-[#1c1916] hover:text-[#f2d6a0]"
            >
              Siguiente ›
            </button>
          </div>
        )}

        {/* Selector rápido de los 7 distritos */}
        <div
          className="mt-2.5 flex flex-wrap gap-1.5"
          role="navigation"
          aria-label="Selector rápido de distritos"
        >
          {effectiveDistricts.map((district) => {
            const count = agentsByDistrict[district.id]?.length ?? 0;
            const isActive = activeHeaderDistrictId === district.id;

            return (
              <button
                key={district.id}
                type="button"
                onClick={() => setSelectedDistrict(district.id, false)}
                className={cn(
                  'inline-flex items-center gap-1 rounded-sm border px-2 py-1 font-mono text-[10.5px] transition',
                  isActive
                    ? district.is_chaos_landmark
                      ? 'border-[#8f2d2a] bg-[#2c1514] text-[#f4c6c3]'
                      : 'border-[#c99348]/70 bg-[#261f15] text-[#f2d6a0]'
                    : 'border-[#b6a78d]/18 bg-[#181512] text-[#b6a78d] hover:border-[#b6a78d]/40 hover:text-[#e7dcc6]',
                )}
              >
                <span>{district.name}</span>
                {count > 0 && (
                  <span
                    className={cn(
                      'rounded-full px-1 text-[9.5px] tabular-nums',
                      isActive ? 'bg-black/35 text-current' : 'bg-[#25211d] text-[#b6a78d]',
                    )}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* Cuerpo con scroll interno */}
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {selectedCharacterEntry ? (
          (() => {
            const { char, state, currentDistrictId } = selectedCharacterEntry;
            const currentDistrict =
              effectiveDistricts.find((d) => d.id === currentDistrictId) ?? resolvedDistrict;
            const zlotys = state?.zlotys ?? char.initial_zlotys;
            const rations = state?.rations ?? char.initial_rations;
            const morale = Math.round(state?.morale ?? char.initial_morale);
            const suspicion = Math.round(state?.suspicion ?? char.initial_suspicion);
            const lastEvent =
              lastTurnCharacterEvents.length > 0
                ? lastTurnCharacterEvents[lastTurnCharacterEvents.length - 1]
                : null;

            return (
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedDistrict(currentDistrictId, false)}
                    className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-[#c99348] transition hover:text-[#f2d6a0]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Volver al distrito
                  </button>
                  <span className="rounded-sm border border-[#b6a78d]/20 bg-[#1a1714] px-2 py-0.5 font-mono text-[10px] text-[#b6a78d]">
                    {currentDistrict.name}
                  </span>
                </div>

                {/* Encabezado de habitante */}
                <div className="flex items-start gap-3.5 rounded-sm border border-[#b6a78d]/15 bg-[#171411] p-3.5">
                  <CharacterEmblem
                    characterId={char.id}
                    isChaos={char.is_chaos}
                    size={52}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-sm border border-[#c99348]/35 bg-[#231c13] px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-wider text-[#dfbe83]">
                        {char.block_label}
                      </span>
                      {char.is_chaos && (
                        <span className="inline-flex items-center gap-1 rounded-sm border border-[#8f2d2a]/70 bg-[#2c1514] px-1.5 py-0.5 font-mono text-[9.5px] uppercase text-[#f0b4b0]">
                          <Flame className="h-2.5 w-2.5" />
                          Caos
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1 font-serif text-xl font-semibold leading-tight text-[#f4ead7]">
                      {char.name}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#b6a78d]">{char.role}</p>
                    <p className="mt-1.5 font-mono text-[10.5px] text-[#c99348]/90">
                      {char.ethical_doctrine}
                    </p>
                  </div>
                </div>

                {/* 4 tarjetas de estado en grid-cols-2 */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-sm border border-[#b6a78d]/18 bg-[#171411] p-3">
                    <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#b6a78d]">
                      <Coins className="h-3.5 w-3.5 text-[#c99348]" />
                      Złotys
                    </div>
                    <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#f3dfb7]">
                      {zlotys} zł
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-[#b6a78d]/80">
                      Dinero disponible para comprar pan o comerciar.
                    </p>
                  </div>

                  <div className="rounded-sm border border-[#b6a78d]/18 bg-[#171411] p-3">
                    <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#b6a78d]">
                      <Wheat className="h-3.5 w-3.5 text-emerald-400" />
                      Raciones
                    </div>
                    <div
                      className={cn(
                        'mt-1 font-mono text-lg font-semibold tabular-nums',
                        rations === 0 ? 'text-rose-300' : 'text-emerald-200',
                      )}
                    >
                      {rations}
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-[#b6a78d]/80">
                      Pan acumulado; si llega a 0 aparece hambre.
                    </p>
                  </div>

                  <div className="rounded-sm border border-[#b6a78d]/18 bg-[#171411] p-3">
                    <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#b6a78d]">
                      <Sparkles className="h-3.5 w-3.5 text-sky-400" />
                      Moral
                    </div>
                    <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-sky-200">
                      {morale}%
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-[#b6a78d]/80">
                      Temple emocional; cae con hambre o delaciones.
                    </p>
                  </div>

                  <div className="rounded-sm border border-[#b6a78d]/18 bg-[#171411] p-3">
                    <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#b6a78d]">
                      <Eye className="h-3.5 w-3.5 text-rose-400" />
                      Sospecha
                    </div>
                    <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-rose-200">
                      {suspicion}%
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-[#b6a78d]/80">
                      Atención policial; si sube, crece el riesgo de exposición.
                    </p>
                  </div>
                </div>

                {/* Estado del secreto */}
                {state?.secret_revealed ? (
                  <div className="rounded-sm border border-[#8f2d2a]/70 bg-[#2b1211]/75 p-3.5">
                    <div className="flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-[#f3a6a2]">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Secreto expuesto
                    </div>
                    <p className="mt-1.5 font-serif text-[15px] italic leading-relaxed text-[#fae3e1]">
                      «{state.secret}»
                    </p>
                  </div>
                ) : (
                  <div className="flex items-center gap-2.5 rounded-sm border border-[#b6a78d]/18 bg-[#171411] px-3.5 py-2.5 text-xs text-[#b6a78d]">
                    <Lock className="h-3.5 w-3.5 shrink-0 text-[#b6a78d]/70" />
                    <span>Secreto oculto al escrutinio público</span>
                  </div>
                )}

                {/* Deudas activas */}
                <section className="rounded-sm border border-[#b6a78d]/18 bg-[#171411] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-[#c99348]">
                      <Landmark className="h-3.5 w-3.5" />
                      Deudas activas ({activeDebts.length})
                    </h4>
                  </div>

                  {activeDebts.length === 0 ? (
                    <p className="mt-2 text-xs text-[#b6a78d]/75">
                      Sin deudas activas registradas.
                    </p>
                  ) : (
                    <ul className="mt-2.5 flex flex-col gap-2">
                      {activeDebts.map((debt) => {
                        const isCreditor = debt.creditor_id === char.id;
                        const otherId = isCreditor ? debt.debtor_id : debt.creditor_id;
                        const otherChar = characterMap.get(otherId);
                        const otherName = otherChar?.short_name ?? otherChar?.name ?? otherId;

                        return (
                          <li
                            key={debt.id}
                            className="flex items-center justify-between gap-2 rounded-sm border border-[#b6a78d]/12 bg-[#12100e] px-2.5 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <span
                                className={cn(
                                  'font-mono text-[10px] uppercase',
                                  isCreditor ? 'text-emerald-300' : 'text-amber-300',
                                )}
                              >
                                {isCreditor ? 'Acreedor de' : 'Deudor ante'}
                              </span>{' '}
                              <span className="font-medium text-[#e7dcc6]">{otherName}</span>
                              <div className="mt-0.5 font-mono text-[10px] text-[#b6a78d]/75">
                                Vence en turno {debt.due_turn}
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-1.5">
                              {debt.defaulted && (
                                <span className="rounded-sm border border-[#8f2d2a]/70 bg-[#2c1514] px-1.5 py-0.5 font-mono text-[9.5px] uppercase text-[#f0b4b0]">
                                  Mora
                                </span>
                              )}
                              <span className="font-mono text-xs font-semibold tabular-nums text-[#f3dfb7]">
                                {debt.amount} zł
                              </span>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>

                {/* Última acción y resumen breve del último turno */}
                <section className="rounded-sm border border-[#b6a78d]/18 bg-[#171411] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-mono text-[10.5px] uppercase tracking-wider text-[#c99348]">
                      Última acción registrada
                    </h4>
                    {state?.last_action && (
                      <span className="rounded-sm border border-[#c99348]/40 bg-[#241c13] px-2 py-0.5 font-mono text-[10px] uppercase text-[#f2d6a0]">
                        {ACTION_LABELS[state.last_action] ?? state.last_action}
                      </span>
                    )}
                  </div>

                  {lastEvent ? (
                    <div className="mt-2 space-y-1.5">
                      <p className="text-xs leading-relaxed text-[#e7dcc6]/90">
                        {lastEvent.resolution_text}
                      </p>
                      {lastEvent.monologue && (
                        <p className="border-l-2 border-[#c99348]/40 pl-2.5 font-serif text-[13.5px] italic leading-snug text-[#b6a78d]">
                          «{lastEvent.monologue}»
                        </p>
                      )}
                    </div>
                  ) : state?.last_action ? (
                    <p className="mt-2 text-xs text-[#b6a78d]">
                      Acción ejecutada:{' '}
                      <span className="font-mono text-[#e7dcc6]">
                        {ACTION_LABELS[state.last_action] ?? state.last_action}
                      </span>
                      .
                    </p>
                  ) : (
                    <p className="mt-2 text-xs text-[#b6a78d]/75">
                      Sin acciones registradas en turnos previos.
                    </p>
                  )}
                </section>

                {/* Botón destacado al expediente literario completo */}
                <button
                  type="button"
                  onClick={() => setInspectedCharacter(char.id)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-sm border border-[#c99348]/65 bg-[#c99348]/18 px-4 py-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-[#f3dfb7] transition hover:border-[#c99348] hover:bg-[#c99348]/28"
                >
                  <ScrollText className="h-4 w-4" />
                  Ver expediente completo
                </button>
              </div>
            );
          })()
        ) : (
          <div className="flex flex-col gap-4">
            {/* Cabecera del distrito */}
            <div className="border-b border-[#b6a78d]/15 pb-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-[#c99348]">
                  <Building2 className="h-3.5 w-3.5" />
                  {resolvedDistrict.flavor_tag}
                </span>

                {resolvedDistrict.is_chaos_landmark && (
                  <span className="inline-flex items-center gap-1 rounded-sm border border-[#8f2d2a]/70 bg-[#2c1514] px-2 py-0.5 font-mono text-[10px] uppercase text-[#f0b4b0]">
                    <Flame className="h-3 w-3" />
                    Foco de caos
                  </span>
                )}
              </div>

              <h3 className="mt-1.5 font-serif text-2xl font-semibold text-[#f4ead7]">
                {resolvedDistrict.name}
              </h3>
              <p className="text-xs text-[#b6a78d]">{resolvedDistrict.subtitle}</p>
            </div>

            <p className="font-serif text-[15.5px] leading-relaxed text-[#e7dcc6]/90">
              {resolvedDistrict.description}
            </p>

            {/* Habitantes presentes en este distrito */}
            <section>
              <div className="mb-2.5 flex items-center justify-between font-mono text-[10.5px] uppercase tracking-wider text-[#b6a78d]">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-[#c99348]" />
                  Habitantes presentes ({districtOccupants.length})
                </span>
                {districtOccupants.length > 0 && <span>Selecciona para inspeccionar</span>}
              </div>

              {districtOccupants.length === 0 ? (
                <div className="rounded-sm border border-dashed border-[#b6a78d]/25 bg-[#171411]/70 p-4">
                  <p className="text-center text-xs leading-relaxed text-[#b6a78d]">
                    Ningún habitante permanece en {resolvedDistrict.name} durante este turno.
                  </p>

                  {occupiedDistricts.length > 0 && (
                    <div className="mt-3.5 border-t border-[#b6a78d]/12 pt-3">
                      <p className="mb-2 font-mono text-[10px] uppercase tracking-wider text-[#c99348]/90">
                        Distritos con habitantes ahora
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {occupiedDistricts.map((dist) => {
                          const occCount = agentsByDistrict[dist.id]?.length ?? 0;
                          return (
                            <button
                              key={dist.id}
                              type="button"
                              onClick={() => setSelectedDistrict(dist.id, false)}
                              className="inline-flex items-center gap-1.5 rounded-sm border border-[#b6a78d]/25 bg-[#12100e] px-2.5 py-1.5 font-mono text-[11px] text-[#e7dcc6] transition hover:border-[#c99348]/60 hover:text-[#f3dfb7]"
                            >
                              <span>{dist.name}</span>
                              <span className="rounded-full bg-[#241d15] px-1.5 py-0.5 text-[10px] tabular-nums text-[#c99348]">
                                {occCount}
                              </span>
                              <ArrowRight className="h-3 w-3 text-[#b6a78d]" />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {districtOccupants.map(({ char, state }) => {
                    const zlotys = state?.zlotys ?? char.initial_zlotys;
                    const rations = state?.rations ?? char.initial_rations;
                    const morale = Math.round(state?.morale ?? char.initial_morale);
                    const suspicion = Math.round(state?.suspicion ?? char.initial_suspicion);

                    return (
                      <button
                        key={char.id}
                        type="button"
                        onClick={() => setSelectedCharacter(char.id, resolvedDistrict.id, false)}
                        className="group flex w-full items-center justify-between gap-3 rounded-sm border border-[#b6a78d]/18 bg-[#171411] p-2.5 text-left transition hover:border-[#c99348]/55 hover:bg-[#1b1713]"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-2.5">
                          <CharacterEmblem
                            characterId={char.id}
                            isChaos={char.is_chaos}
                            size={34}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-sm font-medium text-[#f0e5d1] group-hover:text-[#f6dfb1]">
                                {char.name}
                              </span>
                              {state?.secret_revealed && (
                                <span
                                  className="inline-flex items-center gap-1 rounded-sm border border-[#8f2d2a]/70 bg-[#2c1514] px-1.5 py-0.5 font-mono text-[9.5px] uppercase text-[#f4b6b2]"
                                  title="Secreto revelado"
                                >
                                  <AlertTriangle className="h-2.5 w-2.5" />
                                  Secreto
                                </span>
                              )}
                            </div>

                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10.5px] tabular-nums text-[#b6a78d]">
                              <span className="text-[#e7c78a]">{zlotys} zł</span>
                              <span>•</span>
                              <span className={rations === 0 ? 'text-rose-300' : 'text-emerald-300'}>
                                {rations} rac.
                              </span>
                              <span>•</span>
                              <span className="text-sky-300">Mor {morale}%</span>
                              <span>•</span>
                              <span className="text-rose-300">Sosp {suspicion}%</span>
                            </div>
                          </div>
                        </div>

                        <ChevronRight className="h-4 w-4 shrink-0 text-[#b6a78d]/70 transition group-hover:translate-x-0.5 group-hover:text-[#c99348]" />
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
