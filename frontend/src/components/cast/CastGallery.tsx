import { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Clock,
  Dices,
  FileText,
  Flame,
  GitBranch,
  Lock,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';

import { playPaperRustle, playWaxSealStamp } from '../../lib/audio';
import { cn } from '../../lib/cn';
import { useLedgerStore } from '../../store/useLedgerStore';
import type { BlockId, CharacterDef, ScenarioPreset } from '../../types/api';
import { CharacterEmblem } from '../emblems/CharacterEmblem';

const BLOCK_ORDER: Array<{
  id: BlockId;
  title: string;
  subtitle: string;
}> = [
  {
    id: 'autoridad',
    title: 'Bloque I · Autoridad y Expediente',
    subtitle: 'Quienes custodian el sello, las cartillas y el tribunal.',
  },
  {
    id: 'mercado',
    title: 'Bloque II · Mercado y Contrabando',
    subtitle: 'Harina, crédito nocturno y rutas clandestinas del puerto.',
  },
  {
    id: 'intelectuales',
    title: 'Bloque III · Intelectuales y Memoria',
    subtitle: 'Diagnósticos clínicos, cátedra quebrada y cartas censuradas.',
  },
  {
    id: 'supervivencia',
    title: 'Bloque IV · Supervivencia y Barrio',
    subtitle: 'Manos de carbón, aguja, muelle y fe austera.',
  },
  {
    id: 'caos',
    title: 'Bloque V · Caos Extra',
    subtitle: 'Figuras liminares del Cisne Negro y la prensa subterránea.',
  },
];

function generateRandomSeed(): number {
  return Math.floor(100000 + Math.random() * 899999);
}

function formatDateShort(iso: string): string {
  try {
    return new Intl.DateTimeFormat('es-ES', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function CastGallery() {
  const characters = useLedgerStore((s) => s.characters);
  const districts = useLedgerStore((s) => s.districts);
  const scenarios = useLedgerStore((s) => s.scenarios);
  const timelines = useLedgerStore((s) => s.timelines);
  const selectedModel = useLedgerStore((s) => s.selectedModel);
  const isLoading = useLedgerStore((s) => s.isLoading);

  const createTimeline = useLedgerStore((s) => s.createTimeline);
  const selectTimeline = useLedgerStore((s) => s.selectTimeline);
  const deleteTimeline = useLedgerStore((s) => s.deleteTimeline);
  const setInspectedCharacter = useLedgerStore((s) => s.setInspectedCharacter);

  const defaultScenario = scenarios[0] ?? null;

  const defaultSelectedIds = useMemo(() => {
    if (characters.length === 0) return [];
    if (defaultScenario) {
      const validIds = defaultScenario.recommended_character_ids.filter((id) =>
        characters.some((c) => c.id === id),
      );
      if (validIds.length >= 4) {
        return validIds.slice(0, 8);
      }
    }
    return characters
      .filter((c) => !c.is_chaos)
      .slice(0, 6)
      .map((c) => c.id);
  }, [characters, defaultScenario]);

  const [selectedScenarioIdDraft, setSelectedScenarioId] = useState<string | null | undefined>(
    undefined,
  );
  const [titleDraft, setTitle] = useState<string | null>(null);
  const [seedDraft, setSeed] = useState<number | null>(null);
  const [chaosDraft, setChaosEnabled] = useState<boolean | null>(null);
  const [selectedIdsDraft, setSelectedIds] = useState<string[] | null>(null);
  const [isCreating, setIsCreating] = useState<boolean>(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const selectedScenarioId =
    selectedScenarioIdDraft !== undefined
      ? selectedScenarioIdDraft
      : (defaultScenario?.id ?? null);
  const title = titleDraft ?? defaultScenario?.title ?? 'Crónica de Invierno en Gdańsk';
  const seed = seedDraft ?? defaultScenario?.seed ?? 194701;
  const chaosEnabled = chaosDraft ?? defaultScenario?.chaos_enabled ?? false;
  const selectedIds = selectedIdsDraft ?? defaultSelectedIds;

  const districtNameById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const d of districts) {
      map[d.id] = d.name;
    }
    return map;
  }, [districts]);

  const charactersByBlock = useMemo(() => {
    const grouped: Record<BlockId, CharacterDef[]> = {
      autoridad: [],
      mercado: [],
      intelectuales: [],
      supervivencia: [],
      caos: [],
    };
    for (const character of characters) {
      grouped[character.block].push(character);
    }
    return grouped;
  }, [characters]);

  const handleApplyScenario = (scenario: ScenarioPreset) => {
    playPaperRustle();
    setSelectedScenarioId(scenario.id);
    setTitle(scenario.title);
    setSeed(scenario.seed);
    setChaosEnabled(scenario.chaos_enabled);
    const validIds = scenario.recommended_character_ids.filter((id) =>
      characters.some((c) => c.id === id),
    );
    setSelectedIds(validIds.slice(0, 8));
  };

  const handleToggleChaos = () => {
    const nextChaos = !chaosEnabled;
    playWaxSealStamp();
    setChaosEnabled(nextChaos);
    if (!nextChaos) {
      const chaosSet = new Set(
        characters.filter((c) => c.is_chaos || c.block === 'caos').map((c) => c.id),
      );
      setSelectedIds((prev) => (prev ?? selectedIds).filter((id) => !chaosSet.has(id)));
    }
  };

  const handleToggleCharacter = (character: CharacterDef) => {
    const isChaosChar = character.is_chaos || character.block === 'caos';
    if (isChaosChar && !chaosEnabled) {
      return;
    }

    const exists = selectedIds.includes(character.id);
    if (exists) {
      playPaperRustle();
      setSelectedIds((prev) => (prev ?? selectedIds).filter((id) => id !== character.id));
      return;
    }

    if (selectedIds.length >= 8) {
      return;
    }

    playPaperRustle();
    setSelectedIds((prev) => [...(prev ?? selectedIds), character.id]);
  };

  const handleCreateChronicle = async () => {
    if (selectedIds.length < 4 || selectedIds.length > 8 || isCreating) return;
    setIsCreating(true);
    try {
      await createTimeline({
        title: title.trim() || 'Crónica sin título',
        seed: Number.isFinite(seed) ? Math.trunc(seed) : 194701,
        model_name: selectedModel,
        chaos_enabled: chaosEnabled,
        active_character_ids: selectedIds,
        scenario_id: selectedScenarioId,
      });
    } finally {
      setIsCreating(false);
    }
  };

  const countValid = selectedIds.length >= 4 && selectedIds.length <= 8;

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6 px-4 py-6 sm:px-6">
      {/* Cabecera de archivo + configurador de crónica */}
      <section className="archival-panel relative overflow-hidden rounded-sm p-5 sm:p-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl space-y-2">
            <div className="inline-flex items-center gap-2 rounded-sm border border-[#c99348]/35 bg-[#151311] px-2.5 py-1 font-mono text-[10px] uppercase tracking-widest text-[#c99348]">
              <BookOpen className="h-3 w-3" />
              <span>Archivo Municipal de Gdańsk · Registro de Elenco</span>
            </div>
            <h1 className="font-serif text-3xl font-bold tracking-tight text-[#e7dcc6] sm:text-4xl">
              Crónica Nocturna de Posguerra
            </h1>
            <p className="text-sm leading-relaxed text-[#b6a78d]">
              Selecciona entre 4 y 8 habitantes (6 por defecto) para simular dilemas de
              supervivencia, deuda, sospecha y rumores en tiempo real con modelos locales.
            </p>
          </div>

          {/* Controles de inicio rápido */}
          <div className="grid w-full gap-3 sm:grid-cols-2 lg:w-auto lg:min-w-[540px]">
            <label className="flex flex-col gap-1">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#b6a78d]">
                Título de la Crónica
              </span>
              <input
                type="text"
                value={title}
                maxLength={120}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. Invierno en el Astillero"
                className="rounded-sm border border-[#b6a78d]/25 bg-[#0d0c0b] px-3 py-2 text-sm text-[#e7dcc6] placeholder:text-[#b6a78d]/45 focus:border-[#c99348] focus:outline-none"
              />
            </label>

            <div className="flex flex-col gap-1">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#b6a78d]">
                Semilla Determinista
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  value={seed}
                  onChange={(e) => setSeed(Number.parseInt(e.target.value || '0', 10) || 0)}
                  className="w-full rounded-sm border border-[#b6a78d]/25 bg-[#0d0c0b] px-3 py-2 font-mono text-sm text-[#e7dcc6] tabular-nums focus:border-[#c99348] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    playPaperRustle();
                    setSeed(generateRandomSeed());
                  }}
                  className="inline-flex h-[38px] shrink-0 items-center gap-1.5 rounded-sm border border-[#b6a78d]/25 bg-[#151311] px-3 font-mono text-xs text-[#c99348] transition hover:border-[#c99348]/60 hover:bg-[#1c1916]"
                  title="Generar semilla aleatoria"
                >
                  <Dices className="h-4 w-4" />
                  <span className="hidden sm:inline">Azar</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="archival-rule my-5" />

        {/* Escenarios predefinidos */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[11px] uppercase tracking-widest text-[#b6a78d]">
              Escenarios Predefinidos ({scenarios.length})
            </span>
            <span className="font-mono text-[11px] text-[#b6a78d]/80">
              Preselecciona elenco recomendado, semilla, caos y situación inicial
            </span>
          </div>

          <div className="grid items-stretch gap-3.5 md:grid-cols-2 xl:grid-cols-4">
            {scenarios.map((scenario) => {
              const active = selectedScenarioId === scenario.id;
              return (
                <button
                  key={scenario.id}
                  type="button"
                  onClick={() => handleApplyScenario(scenario)}
                  className={cn(
                    'archival-card group flex h-full flex-col justify-between rounded-sm p-4 text-left transition',
                    active
                      ? 'border-[#c99348] bg-[#1c1916] shadow-[0_0_0_1px_rgba(201,147,72,0.35)]'
                      : 'hover:border-[#b6a78d]/45 hover:bg-[#1a1714]',
                  )}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-serif text-lg font-semibold leading-snug text-[#e7dcc6] group-hover:text-[#c99348]">
                        {scenario.title}
                      </h3>
                      {scenario.chaos_enabled && (
                        <span className="-rotate-3 shrink-0 rounded-sm border border-[#8f2d2a] bg-[#8f2d2a]/35 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-[#f3d1cf]">
                          Caos
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-[#c99348]/90">
                      {scenario.subtitle}
                    </p>
                    <p className="mt-2.5 text-xs leading-relaxed text-[#b6a78d]">
                      {scenario.description}
                    </p>
                  </div>

                  <div className="mt-auto pt-4">
                    <div className="flex flex-wrap items-center gap-1.5 border-t border-[#b6a78d]/15 pt-3 font-mono text-[10px] tabular-nums">
                      <span
                        className={cn(
                          'rounded-sm border px-1.5 py-0.5',
                          scenario.chaos_enabled
                            ? 'border-[#8f2d2a]/70 bg-[#8f2d2a]/25 text-[#f3d1cf]'
                            : 'border-[#b6a78d]/20 bg-[#12100e] text-[#b6a78d]',
                        )}
                      >
                        {scenario.chaos_enabled ? 'Caos Extra' : 'Estándar'}
                      </span>
                      <span className="rounded-sm border border-[#b6a78d]/20 bg-[#12100e] px-1.5 py-0.5 text-[#e7dcc6]/90">
                        {scenario.recommended_character_ids.length} hab. recomendados
                      </span>
                      <span className="rounded-sm border border-[#b6a78d]/20 bg-[#12100e] px-1.5 py-0.5 text-[#b6a78d]">
                        Pan {scenario.initial_bread_price} zł
                      </span>
                      <span className="rounded-sm border border-[#b6a78d]/20 bg-[#12100e] px-1.5 py-0.5 text-[#b6a78d]">
                        Reserva {scenario.initial_food_reserve}
                      </span>
                      <span
                        className={cn(
                          'rounded-sm border px-1.5 py-0.5',
                          scenario.initial_tension >= 60
                            ? 'border-[#8f2d2a]/55 bg-[#2a1211]/70 text-[#f0b4b0]'
                            : 'border-[#b6a78d]/20 bg-[#12100e] text-[#b6a78d]',
                        )}
                      >
                        Tensión {scenario.initial_tension}%
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Barra de estado de selección y botón principal */}
        <div className="mt-5 flex flex-col items-stretch justify-between gap-4 rounded-sm border border-[#b6a78d]/20 bg-[#12100e] p-4 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2.5">
              <Users className="h-4 w-4 text-[#c99348]" />
              <div>
                <div className="flex items-center gap-2 font-mono text-xs">
                  <span
                    className={cn(
                      'font-semibold tabular-nums',
                      countValid ? 'text-[#e7dcc6]' : 'text-[#d96b66]',
                    )}
                  >
                    {selectedIds.length} / 8 habitantes
                  </span>
                  <span className="text-[#b6a78d]/75">(mínimo 4 · 6 recomendado)</span>
                </div>
                <div className="mt-1 flex gap-1">
                  {Array.from({ length: 8 }).map((_, idx) => (
                    <span
                      key={idx}
                      className={cn(
                        'h-1.5 w-5 rounded-full transition-colors',
                        idx < selectedIds.length
                          ? idx < 4
                            ? 'bg-[#c99348]'
                            : 'bg-emerald-500/80'
                          : 'bg-[#b6a78d]/15',
                      )}
                    />
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleToggleChaos}
              aria-pressed={chaosEnabled}
              className={cn(
                'inline-flex items-center gap-2 rounded-sm border px-3 py-2 text-xs font-medium transition',
                chaosEnabled
                  ? '-rotate-1 border-[#8f2d2a] bg-[#8f2d2a]/35 text-[#f7dcd9] shadow-[0_6px_16px_-8px_rgba(143,45,42,0.9)]'
                  : 'border-[#b6a78d]/25 bg-[#151311] text-[#b6a78d] hover:border-[#8f2d2a]/60 hover:text-[#e7dcc6]',
              )}
            >
              <Flame
                className={cn(
                  'h-3.5 w-3.5',
                  chaosEnabled ? 'text-[#f3b6b2]' : 'text-[#8f2d2a]',
                )}
              />
              <span>Caos Extra: {chaosEnabled ? 'Activado' : 'Sellado'}</span>
            </button>
          </div>

          <button
            type="button"
            disabled={!countValid || isCreating || isLoading}
            onClick={handleCreateChronicle}
            className="inline-flex items-center justify-center gap-2 rounded-sm border border-[#c99348] bg-[#c99348] px-5 py-2.5 font-serif text-base font-bold tracking-wide text-[#0d0c0b] shadow-[0_10px_24px_-10px_rgba(201,147,72,0.75)] transition hover:bg-[#d8a358] disabled:cursor-not-allowed disabled:border-[#b6a78d]/25 disabled:bg-[#1c1916] disabled:text-[#b6a78d]/50 disabled:shadow-none"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>
              {isCreating ? 'Abriendo expediente...' : 'Iniciar Nueva Crónica'}
            </span>
          </button>
        </div>
      </section>

      {/* Layout principal: Galería de 5 bloques + Crónicas guardadas */}
      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        {/* 5 Bloques de personajes */}
        <div className="space-y-6">
          {isLoading && characters.length === 0 ? (
            <div className="archival-panel rounded-sm p-10 text-center">
              <p className="font-serif text-xl text-[#e7dcc6]">
                Abriendo el censo municipal de 1947...
              </p>
              <p className="mt-1 font-mono text-xs text-[#b6a78d]">
                Consultando expedientes de habitantes y distritos
              </p>
            </div>
          ) : (
            BLOCK_ORDER.map((block) => {
              const list = charactersByBlock[block.id];
              if (list.length === 0) return null;
              const isChaosBlock = block.id === 'caos';
              const locked = isChaosBlock && !chaosEnabled;

              return (
                <section
                  key={block.id}
                  className={cn(
                    'archival-panel rounded-sm p-4 sm:p-5',
                    isChaosBlock && chaosEnabled && 'border-[#8f2d2a]/60',
                    locked && 'opacity-75',
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#b6a78d]/15 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="font-serif text-xl font-semibold text-[#e7dcc6]">
                          {block.title}
                        </h2>
                        {isChaosBlock && (
                          <span className="-rotate-3 rounded-sm border border-[#8f2d2a] bg-[#8f2d2a]/35 px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest text-[#f3d1cf]">
                            {locked ? 'Bloque Sellado' : 'Desbloqueado'}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#b6a78d]">{block.subtitle}</p>
                    </div>

                    {isChaosBlock && locked && (
                      <button
                        type="button"
                        onClick={handleToggleChaos}
                        className="inline-flex items-center gap-1.5 rounded-sm border border-[#8f2d2a] bg-[#8f2d2a]/25 px-3 py-1.5 font-mono text-[11px] text-[#f3d1cf] transition hover:bg-[#8f2d2a]/45"
                      >
                        <Lock className="h-3 w-3" />
                        <span>Romper sello de Caos Extra</span>
                      </button>
                    )}
                  </div>

                  <div className="mt-4 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                    {list.map((character) => {
                      const isSelected = selectedIds.includes(character.id);
                      const isChaosChar = character.is_chaos || isChaosBlock;
                      const selectionDisabled =
                        locked || (!isSelected && selectedIds.length >= 8);

                      return (
                        <article
                          key={character.id}
                          className={cn(
                            'archival-card relative flex flex-col justify-between rounded-sm p-3.5 transition',
                            isSelected
                              ? isChaosChar
                                ? 'border-[#8f2d2a] bg-[#211514] shadow-[0_0_0_1px_rgba(143,45,42,0.5)]'
                                : 'border-[#c99348] bg-[#1e1a15] shadow-[0_0_0_1px_rgba(201,147,72,0.35)]'
                              : 'hover:border-[#b6a78d]/40',
                          )}
                        >
                          <div>
                            <div className="flex items-start gap-3">
                              <CharacterEmblem
                                characterId={character.id}
                                isChaos={isChaosChar}
                                size={42}
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-start justify-between gap-2">
                                  <h3 className="truncate font-serif text-lg font-bold leading-tight text-[#e7dcc6]">
                                    {character.name}
                                  </h3>
                                  {isSelected && (
                                    <span
                                      className={cn(
                                        'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs',
                                        isChaosChar
                                          ? 'bg-[#8f2d2a] text-[#f7dcd9]'
                                          : 'bg-[#c99348] text-[#0d0c0b]',
                                      )}
                                      title="Incluido en el elenco"
                                    >
                                      <Check className="h-3 w-3 stroke-[2.5]" />
                                    </span>
                                  )}
                                </div>
                                <p className="truncate text-xs font-medium text-[#c99348]">
                                  {character.role}
                                </p>
                                <p className="mt-0.5 truncate font-mono text-[10px] text-[#b6a78d]/80">
                                  {districtNameById[character.home_district] ??
                                    character.home_district}{' '}
                                  · {character.ethical_doctrine}
                                </p>
                              </div>
                            </div>

                            <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-[#e7dcc6]/80">
                              {character.doctrine_summary}
                            </p>
                          </div>

                          <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#b6a78d]/15 pt-2.5">
                            <button
                              type="button"
                              onClick={() => setInspectedCharacter(character.id)}
                              className="inline-flex items-center gap-1 rounded-sm border border-[#b6a78d]/25 bg-[#151311] px-2.5 py-1 font-mono text-[11px] text-[#b6a78d] transition hover:border-[#c99348]/60 hover:text-[#e7dcc6]"
                            >
                              <FileText className="h-3 w-3" />
                              <span>Expediente</span>
                            </button>

                            <button
                              type="button"
                              disabled={selectionDisabled}
                              onClick={() => handleToggleCharacter(character)}
                              className={cn(
                                'inline-flex items-center gap-1 rounded-sm px-2.5 py-1 font-mono text-[11px] font-medium transition',
                                isSelected
                                  ? 'border border-[#b6a78d]/30 bg-[#151311] text-[#e7dcc6] hover:border-[#8f2d2a] hover:text-[#efb8b5]'
                                  : isChaosChar
                                    ? 'border border-[#8f2d2a]/80 bg-[#8f2d2a]/25 text-[#f3d1cf] hover:bg-[#8f2d2a]/45 disabled:opacity-35'
                                    : 'border border-[#c99348]/50 bg-[#c99348]/15 text-[#c99348] hover:bg-[#c99348]/30 disabled:opacity-35',
                                'disabled:cursor-not-allowed',
                              )}
                            >
                              {locked ? (
                                <>
                                  <Lock className="h-3 w-3" />
                                  <span>Sellado</span>
                                </>
                              ) : isSelected ? (
                                <span>Retirar</span>
                              ) : (
                                <>
                                  <Plus className="h-3 w-3" />
                                  <span>Incluir</span>
                                </>
                              )}
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              );
            })
          )}
        </div>

        {/* Columna derecha: Crónicas guardadas */}
        <aside className="archival-panel h-fit rounded-sm p-4 sm:p-5">
          <div className="flex items-center justify-between border-b border-[#b6a78d]/15 pb-3">
            <div>
              <h2 className="font-serif text-xl font-semibold text-[#e7dcc6]">
                Crónicas Guardadas
              </h2>
              <p className="text-xs text-[#b6a78d]">
                Retoma cualquier línea temporal al instante
              </p>
            </div>
            <span className="rounded-sm border border-[#b6a78d]/25 bg-[#151311] px-2 py-0.5 font-mono text-xs text-[#c99348] tabular-nums">
              {timelines.length}
            </span>
          </div>

          {timelines.length === 0 ? (
            <div className="mt-4 rounded-sm border border-dashed border-[#b6a78d]/20 bg-[#12100e] p-5 text-center">
              <Sparkles className="mx-auto h-5 w-5 text-[#c99348]/70" />
              <p className="mt-2 font-serif text-base text-[#e7dcc6]">
                Archivo aún en blanco
              </p>
              <p className="mt-1 text-xs text-[#b6a78d]">
                Elige un escenario o un elenco de 4 a 8 habitantes para inaugurar la
                primera crónica.
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {timelines.map((timeline) => {
                const isConfirmingDelete = pendingDeleteId === timeline.id;
                return (
                  <div
                    key={timeline.id}
                    className="archival-card rounded-sm p-3 transition hover:border-[#c99348]/45"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => void selectTimeline(timeline.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <h3 className="truncate font-serif text-base font-bold text-[#e7dcc6] hover:text-[#c99348]">
                          {timeline.title}
                        </h3>
                      </button>
                      {timeline.chaos_enabled && (
                        <span className="-rotate-3 shrink-0 rounded-sm border border-[#8f2d2a] bg-[#8f2d2a]/35 px-1.5 py-0.5 font-mono text-[9px] uppercase text-[#f3d1cf]">
                          Caos
                        </span>
                      )}
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] text-[#b6a78d] tabular-nums">
                      <span>Turno {timeline.latest_turn}</span>
                      <span>{timeline.active_character_ids.length} hab.</span>
                      <span>Semilla {timeline.seed}</span>
                    </div>

                    {timeline.parent_timeline_id && (
                      <div className="mt-1 inline-flex items-center gap-1 font-mono text-[10px] text-[#c99348]">
                        <GitBranch className="h-3 w-3" />
                        <span>Bifurcada desde T{timeline.forked_from_turn ?? 0}</span>
                      </div>
                    )}

                    <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#b6a78d]/15 pt-2">
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#b6a78d]/75">
                        <Clock className="h-3 w-3" />
                        {formatDateShort(timeline.updated_at)}
                      </span>

                      <div className="flex items-center gap-1.5">
                        {isConfirmingDelete ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setPendingDeleteId(null);
                                void deleteTimeline(timeline.id);
                              }}
                              className="rounded-sm border border-[#8f2d2a] bg-[#8f2d2a]/40 px-2 py-1 font-mono text-[10px] text-[#f3d1cf] hover:bg-[#8f2d2a]/70"
                            >
                              Confirmar
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteId(null)}
                              className="rounded-sm border border-[#b6a78d]/25 px-2 py-1 font-mono text-[10px] text-[#b6a78d]"
                            >
                              No
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteId(timeline.id)}
                              className="rounded-sm p-1 text-[#b6a78d]/70 transition hover:bg-[#1c1916] hover:text-[#d96b66]"
                              title="Eliminar crónica"
                              aria-label={`Eliminar ${timeline.title}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void selectTimeline(timeline.id)}
                              className="rounded-sm border border-[#c99348]/45 bg-[#c99348]/15 px-2.5 py-1 font-mono text-[11px] font-medium text-[#c99348] transition hover:bg-[#c99348] hover:text-[#0d0c0b]"
                            >
                              Retomar
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
