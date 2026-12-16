import { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BarChart3,
  Check,
  Download,
  FolderOpen,
  GitBranch,
  GitCompare,
  Pencil,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';

import { playPaperRustle } from '../../lib/audio';
import { cn } from '../../lib/cn';
import { useLedgerStore } from '../../store/useLedgerStore';
import type { TimelineSummary } from '../../types/api';

export interface TimelineArchiveProps {
  mode?: 'stage' | 'drawer';
}

interface ChartRow {
  turn_number: number;
  base_bread_price: number | null;
  other_bread_price: number | null;
  base_food_reserve: number | null;
  other_food_reserve: number | null;
  base_avg_trust: number | null;
  other_avg_trust: number | null;
  base_avg_morale: number | null;
  other_avg_morale: number | null;
  base_city_tension: number | null;
  other_city_tension: number | null;
  base_crime_count: number | null;
  other_crime_count: number | null;
  base_secrets_revealed_count: number | null;
  other_secrets_revealed_count: number | null;
  base_gini_wealth: number | null;
  other_gini_wealth: number | null;
}

const TOOLTIP_STYLE = {
  backgroundColor: '#0d0c0b',
  borderColor: 'rgba(182, 167, 141, 0.3)',
  borderRadius: '8px',
  fontSize: '12px',
  color: '#e7dcc6',
};

interface OrderedTimelineNode {
  item: TimelineSummary;
  depth: number;
  parentTitle: string | null;
}

export function TimelineArchive({ mode = 'stage' }: TimelineArchiveProps) {
  const timelines = useLedgerStore((s) => s.timelines);
  const activeTimeline = useLedgerStore((s) => s.activeTimeline);
  const comparisonData = useLedgerStore((s) => s.comparisonData);
  const comparisonTargetId = useLedgerStore((s) => s.comparisonTargetId);

  const selectTimeline = useLedgerStore((s) => s.selectTimeline);
  const renameTimeline = useLedgerStore((s) => s.renameTimeline);
  const deleteTimeline = useLedgerStore((s) => s.deleteTimeline);
  const forkTimeline = useLedgerStore((s) => s.forkTimeline);
  const loadComparison = useLedgerStore((s) => s.loadComparison);
  const clearComparison = useLedgerStore((s) => s.clearComparison);
  const exportMarkdown = useLedgerStore((s) => s.exportMarkdown);
  const closeDrawer = useLedgerStore((s) => s.closeDrawer);
  const setActiveStageTab = useLedgerStore((s) => s.setActiveStageTab);

  const [draftRename, setDraftRename] = useState<{ id: string; value: string } | null>(null);
  const [renameSaved, setRenameSaved] = useState(false);
  const [draftForkTurn, setDraftForkTurn] = useState<{ id: string; value: number } | null>(null);
  const [draftForkTitle, setDraftForkTitle] = useState<{ id: string; value: string } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const renameTitle =
    activeTimeline && draftRename?.id === activeTimeline.id
      ? draftRename.value
      : (activeTimeline?.title ?? '');
  const forkFromTurn =
    activeTimeline && draftForkTurn?.id === activeTimeline.id
      ? draftForkTurn.value
      : (activeTimeline?.latest_turn ?? 0);
  const forkTitle =
    activeTimeline && draftForkTitle?.id === activeTimeline.id
      ? draftForkTitle.value
      : activeTimeline
        ? `${activeTimeline.title} (Rama T${forkFromTurn})`
        : '';

  const timelineMap = useMemo(() => {
    const map = new Map<string, TimelineSummary>();
    for (const t of timelines) map.set(t.id, t);
    return map;
  }, [timelines]);

  const orderedTimelines = useMemo<OrderedTimelineNode[]>(() => {
    const childrenByParent = new Map<string, TimelineSummary[]>();
    const roots: TimelineSummary[] = [];

    for (const t of timelines) {
      if (t.parent_timeline_id && timelineMap.has(t.parent_timeline_id)) {
        const list = childrenByParent.get(t.parent_timeline_id) ?? [];
        list.push(t);
        childrenByParent.set(t.parent_timeline_id, list);
      } else {
        roots.push(t);
      }
    }

    const flattened: OrderedTimelineNode[] = [];
    const visit = (node: TimelineSummary, depth: number) => {
      const parentTitle = node.parent_timeline_id
        ? (timelineMap.get(node.parent_timeline_id)?.title ?? null)
        : null;
      flattened.push({ item: node, depth, parentTitle });
      const children = childrenByParent.get(node.id) ?? [];
      for (const child of children) {
        visit(child, Math.min(depth + 1, 3));
      }
    };

    for (const root of roots) {
      visit(root, 0);
    }
    return flattened;
  }, [timelines, timelineMap]);

  const turnOptions = useMemo(() => {
    if (!activeTimeline) return [0];
    const maxTurn = Math.max(0, activeTimeline.latest_turn);
    return Array.from({ length: maxTurn + 1 }, (_, i) => i);
  }, [activeTimeline]);

  const otherComparableTimelines = useMemo(() => {
    if (!activeTimeline) return [];
    return timelines.filter((t) => t.id !== activeTimeline.id);
  }, [timelines, activeTimeline]);

  const chartData = useMemo<ChartRow[]>(() => {
    if (comparisonData) {
      return comparisonData.series.map((pt) => ({
        turn_number: pt.turn_number,
        base_bread_price: pt.base?.bread_price ?? null,
        other_bread_price: pt.other?.bread_price ?? null,
        base_food_reserve: pt.base?.food_reserve ?? null,
        other_food_reserve: pt.other?.food_reserve ?? null,
        base_avg_trust: pt.base?.avg_trust ?? null,
        other_avg_trust: pt.other?.avg_trust ?? null,
        base_avg_morale: pt.base?.avg_morale ?? null,
        other_avg_morale: pt.other?.avg_morale ?? null,
        base_city_tension: pt.base?.city_tension ?? null,
        other_city_tension: pt.other?.city_tension ?? null,
        base_crime_count: pt.base?.crime_count ?? null,
        other_crime_count: pt.other?.crime_count ?? null,
        base_secrets_revealed_count: pt.base?.secrets_revealed_count ?? null,
        other_secrets_revealed_count: pt.other?.secrets_revealed_count ?? null,
        base_gini_wealth: pt.base?.gini_wealth ?? null,
        other_gini_wealth: pt.other?.gini_wealth ?? null,
      }));
    }

    if (!activeTimeline) return [];
    return activeTimeline.turns.map((turn) => ({
      turn_number: turn.turn_number,
      base_bread_price: turn.metrics.bread_price,
      other_bread_price: null,
      base_food_reserve: turn.metrics.food_reserve,
      other_food_reserve: null,
      base_avg_trust: turn.metrics.avg_trust,
      other_avg_trust: null,
      base_avg_morale: turn.metrics.avg_morale,
      other_avg_morale: null,
      base_city_tension: turn.metrics.city_tension,
      other_city_tension: null,
      base_crime_count: turn.metrics.crime_count,
      other_crime_count: null,
      base_secrets_revealed_count: turn.metrics.secrets_revealed_count,
      other_secrets_revealed_count: null,
      base_gini_wealth: turn.metrics.gini_wealth,
      other_gini_wealth: null,
    }));
  }, [comparisonData, activeTimeline]);

  const baseLabel = comparisonData?.base_timeline.title ?? activeTimeline?.title ?? 'Base';
  const otherLabel = comparisonData?.other_timeline.title ?? 'Comparada';
  const forkTurnMarker = comparisonData?.common_fork_turn ?? null;

  const handleRename = async () => {
    if (!activeTimeline || !renameTitle.trim()) return;
    setBusyAction('rename');
    try {
      await renameTimeline(activeTimeline.id, renameTitle.trim());
      setRenameSaved(true);
      window.setTimeout(() => setRenameSaved(false), 1800);
    } finally {
      setBusyAction(null);
    }
  };

  const handleFork = async () => {
    if (!activeTimeline || !forkTitle.trim()) return;
    setBusyAction('fork');
    try {
      playPaperRustle();
      await forkTimeline(activeTimeline.id, forkFromTurn, forkTitle.trim());
    } finally {
      setBusyAction(null);
    }
  };

  const handleExport = async () => {
    if (!activeTimeline) return;
    setBusyAction('export');
    try {
      await exportMarkdown(activeTimeline.id);
    } finally {
      setBusyAction(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyAction(`del-${id}`);
    try {
      await deleteTimeline(id);
      setConfirmDeleteId(null);
    } finally {
      setBusyAction(null);
    }
  };

  const handleCompareChange = (targetId: string) => {
    if (!activeTimeline) return;
    if (!targetId) {
      clearComparison();
    } else {
      void loadComparison(activeTimeline.id, targetId);
    }
  };

  const renderChronicleTree = (compact: boolean) => {
    if (orderedTimelines.length === 0) {
      return (
        <div className="rounded-lg border border-dashed border-[#b6a78d]/20 p-6 text-center text-xs text-[#b6a78d]">
          Todavía no hay crónicas persistidas en el archivo.
        </div>
      );
    }

    return (
      <div className="flex flex-col gap-2">
        {orderedTimelines.map(({ item, depth, parentTitle }) => {
          const isActive = activeTimeline?.id === item.id;
          const isCompared = comparisonTargetId === item.id;

          return (
            <div
              key={item.id}
              style={{ marginLeft: `${depth * (compact ? 14 : 20)}px` }}
              className={cn(
                'flex flex-col gap-2.5 rounded-lg border p-3 transition sm:flex-row sm:items-center sm:justify-between',
                isActive
                  ? 'border-[#c99348]/65 bg-[#1e1913]'
                  : isCompared
                    ? 'border-sky-400/55 bg-sky-950/20'
                    : 'border-[#b6a78d]/16 bg-[#0d0c0b] hover:border-[#b6a78d]/35',
              )}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {depth > 0 && <GitBranch className="h-3.5 w-3.5 shrink-0 text-sky-400" />}
                  <span className="truncate font-serif text-base font-semibold text-[#e7dcc6]">
                    {item.title}
                  </span>
                  {isActive && (
                    <span className="rounded-sm border border-[#c99348]/55 bg-[#c99348]/15 px-1.5 py-0.5 font-mono text-[9.5px] uppercase text-[#e7c78f]">
                      Activa
                    </span>
                  )}
                  {isCompared && (
                    <span className="rounded-sm border border-sky-400/50 bg-sky-500/15 px-1.5 py-0.5 font-mono text-[9.5px] uppercase text-sky-200">
                      Comparada
                    </span>
                  )}
                </div>

                <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[10.5px] text-[#b6a78d]">
                  <span className="tabular-nums">Turnos: {item.latest_turn}</span>
                  <span>•</span>
                  <span className="tabular-nums">Seed {item.seed}</span>
                  {parentTitle && item.forked_from_turn !== null && (
                    <>
                      <span>•</span>
                      <span className="text-sky-300">
                        Rama de «{parentTitle}» (T{item.forked_from_turn})
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                {!isActive && (
                  <button
                    type="button"
                    onClick={() => {
                      playPaperRustle();
                      void selectTimeline(item.id);
                    }}
                    className="rounded-sm border border-[#b6a78d]/25 bg-[#151311] px-2.5 py-1 font-mono text-[11px] text-[#e7dcc6] transition hover:border-[#c99348]/60 hover:text-[#e7c78f]"
                  >
                    Cargar
                  </button>
                )}

                {activeTimeline && !isActive && (
                  <button
                    type="button"
                    onClick={() => {
                      if (isCompared) {
                        clearComparison();
                      } else {
                        void loadComparison(activeTimeline.id, item.id);
                      }
                    }}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-sm border px-2.5 py-1 font-mono text-[11px] transition',
                      isCompared
                        ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                        : 'border-[#b6a78d]/25 bg-[#151311] text-sky-300 hover:border-sky-400/60',
                    )}
                  >
                    <GitCompare className="h-3 w-3" />
                    <span>{isCompared ? 'Comparando' : 'Comparar'}</span>
                  </button>
                )}

                {confirmDeleteId === item.id ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={busyAction === `del-${item.id}`}
                      onClick={() => {
                        void handleDelete(item.id);
                      }}
                      className="rounded-sm border border-[#8f2d2a] bg-[#8f2d2a]/45 px-2 py-1 font-mono text-[10px] text-[#fde8e3] hover:bg-[#8f2d2a]/70"
                    >
                      Confirmar
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="rounded-sm border border-[#b6a78d]/25 px-2 py-1 font-mono text-[10px] text-[#b6a78d]"
                    >
                      No
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(item.id)}
                    title="Eliminar crónica"
                    aria-label={`Eliminar crónica ${item.title}`}
                    className="rounded-sm border border-[#b6a78d]/20 bg-[#151311] p-1.5 text-[#b6a78d] transition hover:border-[#8f2d2a]/70 hover:text-[#f0b4b0]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  if (mode === 'drawer') {
    return (
      <div className="flex h-full flex-col overflow-hidden bg-[#12100e]">
        {/* Fixed Drawer Header */}
        <header className="shrink-0 border-b border-[#b6a78d]/15 bg-[#151311] px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <GitBranch className="h-4 w-4 shrink-0 text-[#c99348]" />
                <h2 className="truncate font-serif text-lg font-semibold text-[#e7dcc6]">
                  Ramas y Archivo Temporal
                </h2>
              </div>
              {activeTimeline && (
                <p className="mt-0.5 truncate font-mono text-[10.5px] text-[#b6a78d]">
                  Activa: {activeTimeline.title} · Turno {activeTimeline.latest_turn}
                </p>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setActiveStageTab('archive');
                  closeDrawer();
                }}
                className="inline-flex items-center gap-1.5 rounded-sm border border-[#c99348]/55 bg-[#c99348]/15 px-2.5 py-1.5 font-mono text-[11px] font-medium text-[#e7c78f] transition hover:bg-[#c99348]/25"
              >
                <BarChart3 className="h-3.5 w-3.5" />
                <span>Ver analítica completa</span>
              </button>

              <button
                type="button"
                onClick={closeDrawer}
                aria-label="Cerrar ramas y archivo temporal"
                title="Cerrar"
                className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-[#b6a78d]/25 bg-[#1c1916] text-[#b6a78d] transition hover:border-[#c99348]/50 hover:text-[#e7dcc6]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Scrollable Drawer Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          {!activeTimeline ? (
            <div className="rounded-lg border border-dashed border-[#b6a78d]/20 bg-[#151311] p-5 text-center text-xs text-[#b6a78d]">
              Selecciona una crónica guardada para renombrarla, exportarla o bifurcarla.
            </div>
          ) : (
            <section className="space-y-3.5 rounded-lg border border-[#b6a78d]/18 bg-[#151311] p-3.5">
              {/* Rename + Export */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="drawer-rename-timeline"
                    className="font-mono text-[10.5px] uppercase tracking-wider text-[#b6a78d]"
                  >
                    Renombrar crónica
                  </label>
                  <button
                    type="button"
                    disabled={busyAction === 'export'}
                    onClick={() => {
                      void handleExport();
                    }}
                    className="inline-flex items-center gap-1 rounded-sm border border-[#c99348]/45 bg-[#1c1916] px-2 py-1 font-mono text-[10.5px] text-[#e7c78f] transition hover:border-[#c99348] disabled:opacity-50"
                  >
                    <Download className="h-3 w-3" />
                    <span>Exportar .md</span>
                  </button>
                </div>

                <div className="flex gap-2">
                  <input
                    id="drawer-rename-timeline"
                    type="text"
                    value={renameTitle}
                    onChange={(e) =>
                      setDraftRename({ id: activeTimeline.id, value: e.target.value })
                    }
                    placeholder="Nombre del hito…"
                    className="min-w-0 flex-1 rounded-sm border border-[#b6a78d]/25 bg-[#0d0c0b] px-2.5 py-1.5 text-xs text-[#e7dcc6] focus:border-[#c99348] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={busyAction === 'rename' || !renameTitle.trim()}
                    onClick={() => {
                      void handleRename();
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded-sm border border-[#b6a78d]/25 bg-[#1c1916] px-2.5 py-1.5 font-mono text-[11px] text-[#e7c78f] transition hover:border-[#c99348]/60 disabled:opacity-50"
                  >
                    {renameSaved ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        <span>Guardado</span>
                      </>
                    ) : (
                      <>
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Guardar</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Fork from any turn */}
              <div className="space-y-2 rounded-md border border-[#b6a78d]/16 bg-[#0d0c0b] p-3">
                <div className="flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-sky-300">
                  <GitBranch className="h-3.5 w-3.5" />
                  <span>Bifurcar desde cualquier turno</span>
                </div>

                <div className="grid grid-cols-[110px_minmax(0,1fr)] gap-2">
                  <select
                    aria-label="Turno origen para bifurcar"
                    value={forkFromTurn}
                    onChange={(e) => {
                      const turnVal = Number(e.target.value);
                      setDraftForkTurn({ id: activeTimeline.id, value: turnVal });
                      setDraftForkTitle({
                        id: activeTimeline.id,
                        value: `${activeTimeline.title} (Rama T${turnVal})`,
                      });
                    }}
                    className="min-w-0 rounded-sm border border-[#b6a78d]/25 bg-[#151311] px-2 py-1.5 font-mono text-xs text-[#e7dcc6] focus:border-sky-400 focus:outline-none"
                  >
                    {turnOptions.map((t) => (
                      <option key={t} value={t}>
                        Turno {t}
                      </option>
                    ))}
                  </select>

                  <input
                    aria-label="Título de la nueva rama"
                    type="text"
                    value={forkTitle}
                    onChange={(e) =>
                      setDraftForkTitle({ id: activeTimeline.id, value: e.target.value })
                    }
                    className="min-w-0 rounded-sm border border-[#b6a78d]/25 bg-[#151311] px-2.5 py-1.5 text-xs text-[#e7dcc6] focus:border-sky-400 focus:outline-none"
                  />
                </div>

                <button
                  type="button"
                  disabled={busyAction === 'fork' || !forkTitle.trim()}
                  onClick={() => {
                    void handleFork();
                  }}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-sm border border-sky-400/50 bg-sky-500/15 px-3 py-1.5 font-mono text-xs font-medium text-sky-200 transition hover:bg-sky-500/25 disabled:opacity-50"
                >
                  <GitBranch className="h-3.5 w-3.5" />
                  <span>Bifurcar desde Turno {forkFromTurn}</span>
                </button>
              </div>

              {/* Quick Comparison Selector */}
              <div className="space-y-1.5">
                <label
                  htmlFor="drawer-compare-select"
                  className="flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-[#b6a78d]"
                >
                  <GitCompare className="h-3.5 w-3.5 text-sky-300" />
                  <span>Comparación rápida con otra rama</span>
                </label>
                <div className="flex items-center gap-2">
                  <select
                    id="drawer-compare-select"
                    disabled={otherComparableTimelines.length === 0}
                    value={comparisonTargetId ?? ''}
                    onChange={(e) => handleCompareChange(e.target.value)}
                    className="min-w-0 flex-1 rounded-sm border border-[#b6a78d]/25 bg-[#0d0c0b] px-2.5 py-1.5 font-mono text-xs text-[#e7dcc6] focus:border-sky-400 focus:outline-none disabled:opacity-50"
                  >
                    <option value="">Sin comparación activa</option>
                    {otherComparableTimelines.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title} (T{t.latest_turn})
                      </option>
                    ))}
                  </select>
                  {comparisonData && (
                    <button
                      type="button"
                      onClick={clearComparison}
                      className="rounded-sm border border-[#b6a78d]/25 bg-[#1c1916] px-2.5 py-1.5 font-mono text-[11px] text-[#b6a78d] hover:text-[#e7dcc6]"
                    >
                      Limpiar
                    </button>
                  )}
                </div>
                {comparisonData && (
                  <p className="font-mono text-[10.5px] text-sky-300">
                    Comparando con «{otherLabel}». Pulsa «Ver analítica completa» para ver las 4
                    gráficas superpuestas.
                  </p>
                )}
              </div>
            </section>
          )}

          {/* Hierarchical Chronicles List */}
          <section className="space-y-2.5 rounded-lg border border-[#b6a78d]/18 bg-[#151311] p-3.5">
            <div className="flex items-center justify-between border-b border-[#b6a78d]/15 pb-2">
              <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-[#c99348]">
                <FolderOpen className="h-3.5 w-3.5" />
                <span>Crónicas Guardadas ({timelines.length})</span>
              </div>
            </div>
            {renderChronicleTree(true)}
          </section>
        </div>
      </div>
    );
  }

  // Full-screen 'stage' mode (Archivo y Analítica)
  return (
    <div className="h-full w-full space-y-5 overflow-y-auto bg-[#090d12] p-4 lg:p-5">
      {/* Top Management Bar in one clean row */}
      <section className="rounded-xl border border-slate-800 bg-[#10151e] p-4 shadow-xl">
        <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-2 xl:grid-cols-[minmax(220px,1.25fr)_auto_minmax(300px,1.6fr)_minmax(220px,1.15fr)]">
          {/* 1. Rename chronicle */}
          <div className="min-w-0">
            <label
              htmlFor="stage-rename-timeline-input"
              className="mb-1 block font-mono text-[10.5px] uppercase tracking-wider text-slate-400"
            >
              Renombrar crónica
            </label>
            <div className="flex gap-1.5">
              <input
                id="stage-rename-timeline-input"
                type="text"
                disabled={!activeTimeline}
                value={renameTitle}
                onChange={(e) =>
                  activeTimeline &&
                  setDraftRename({ id: activeTimeline.id, value: e.target.value })
                }
                placeholder="Título del hito…"
                className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-[#0b0f16] px-3 py-1.5 text-xs text-slate-100 focus:border-amber-400 focus:outline-none disabled:opacity-50"
              />
              <button
                type="button"
                disabled={!activeTimeline || busyAction === 'rename' || !renameTitle.trim()}
                onClick={() => {
                  void handleRename();
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-mono text-xs text-amber-200 transition hover:border-amber-400/60 disabled:opacity-50"
              >
                {renameSaved ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Guardado</span>
                  </>
                ) : (
                  <>
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Guardar</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* 2. Export Markdown (.md) */}
          <div className="flex flex-col">
            <span className="mb-1 block font-mono text-[10.5px] uppercase tracking-wider text-slate-400">
              Expediente
            </span>
            <button
              type="button"
              disabled={!activeTimeline || busyAction === 'export'}
              onClick={() => {
                void handleExport();
              }}
              className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-amber-400/50 bg-amber-500/15 px-3.5 py-1.5 font-mono text-xs text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Exportar Markdown (.md)</span>
            </button>
          </div>

          {/* 3. Fork from turn N */}
          <div className="min-w-0">
            <label
              htmlFor="stage-fork-turn-select"
              className="mb-1 block font-mono text-[10.5px] uppercase tracking-wider text-sky-300"
            >
              Bifurcar desde turno N
            </label>
            <div className="flex gap-1.5">
              <select
                id="stage-fork-turn-select"
                disabled={!activeTimeline}
                value={forkFromTurn}
                onChange={(e) => {
                  if (!activeTimeline) return;
                  const turnVal = Number(e.target.value);
                  setDraftForkTurn({ id: activeTimeline.id, value: turnVal });
                  setDraftForkTitle({
                    id: activeTimeline.id,
                    value: `${activeTimeline.title} (Rama T${turnVal})`,
                  });
                }}
                className="w-28 shrink-0 rounded-lg border border-slate-700 bg-[#0b0f16] px-2 py-1.5 font-mono text-xs text-slate-100 focus:border-sky-400 focus:outline-none disabled:opacity-50"
              >
                {turnOptions.map((t) => (
                  <option key={t} value={t}>
                    Turno {t}
                  </option>
                ))}
              </select>
              <input
                aria-label="Título de la nueva rama"
                type="text"
                disabled={!activeTimeline}
                value={forkTitle}
                onChange={(e) =>
                  activeTimeline &&
                  setDraftForkTitle({ id: activeTimeline.id, value: e.target.value })
                }
                placeholder="Nombre de la rama…"
                className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-[#0b0f16] px-2.5 py-1.5 text-xs text-slate-100 focus:border-sky-400 focus:outline-none disabled:opacity-50"
              />
              <button
                type="button"
                disabled={!activeTimeline || busyAction === 'fork' || !forkTitle.trim()}
                onClick={() => {
                  void handleFork();
                }}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-sky-400/50 bg-sky-500/15 px-3 py-1.5 font-mono text-xs font-medium text-sky-200 transition hover:bg-sky-500/25 disabled:opacity-50"
              >
                <GitBranch className="h-3.5 w-3.5" />
                <span>Bifurcar T{forkFromTurn}</span>
              </button>
            </div>
          </div>

          {/* 4. Compare with another branch */}
          <div className="min-w-0">
            <label
              htmlFor="stage-compare-timeline-select"
              className="mb-1 block font-mono text-[10.5px] uppercase tracking-wider text-slate-400"
            >
              Comparar con otra rama
            </label>
            <div className="flex gap-1.5">
              <select
                id="stage-compare-timeline-select"
                disabled={!activeTimeline || otherComparableTimelines.length === 0}
                value={comparisonTargetId ?? ''}
                onChange={(e) => handleCompareChange(e.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-[#0b0f16] px-3 py-1.5 font-mono text-xs text-slate-200 focus:border-sky-400 focus:outline-none disabled:opacity-50"
              >
                <option value="">Sin comparación</option>
                {otherComparableTimelines.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} (T{t.latest_turn})
                  </option>
                ))}
              </select>
              {comparisonData && (
                <button
                  type="button"
                  onClick={clearComparison}
                  title="Limpiar comparación"
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-slate-300 hover:border-rose-400/50 hover:text-rose-200"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Limpiar</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {comparisonData && (
          <div className="mt-3 flex flex-wrap items-center gap-4 rounded-lg border border-sky-500/30 bg-sky-950/20 px-3.5 py-2 font-mono text-[11px] text-slate-300">
            <span className="flex items-center gap-2">
              <span className="h-0.5 w-5 bg-[#d99b43]" />
              Base sólida: <strong className="text-amber-200">{baseLabel}</strong>
            </span>
            <span className="flex items-center gap-2">
              <span className="h-0.5 w-5 border-t-2 border-dashed border-[#6ba3d6]" />
              Comparada punteada: <strong className="text-sky-200">{otherLabel}</strong>
            </span>
            {forkTurnMarker !== null && (
              <span className="text-amber-300">
                Punto de bifurcación común: Turno {forkTurnMarker}
              </span>
            )}
          </div>
        )}
      </section>

      {/* Wide 4 Recharts Grid */}
      <section className="space-y-4 rounded-xl border border-slate-800 bg-[#10151e] p-5 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-amber-300">
            <TrendingUp className="h-4 w-4" />
            <span>Analítica Económica y Moral por Turno</span>
          </div>
          <span className="font-mono text-[11px] text-slate-400">
            Series históricas de precios, cohesión vecinal, conflicto y desigualdad
          </span>
        </div>

        {chartData.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-800 p-10 text-center text-xs text-slate-500">
            Ejecuta al menos un turno para generar las series históricas de métricas.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {/* Chart 1: Bread Price & Food Reserve */}
            <article className="rounded-xl border border-slate-800 bg-[#0b0f16] p-4">
              <h3 className="font-serif text-base font-semibold text-amber-100">
                Precio del Pan y Reserva Alimentaria
              </h3>
              <p className="mt-0.5 mb-3 text-xs text-slate-400">
                Mide la escasez material: cuando baja la reserva de grano, el precio del pan sube y
                ahoga a los hogares.
              </p>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height={240}>
                  <LineChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="turn_number" stroke="#94a3b8" fontSize={11} />
                    <YAxis yAxisId="left" stroke="#d99b43" fontSize={11} />
                    <YAxis yAxisId="right" orientation="right" stroke="#4f8f6e" fontSize={11} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    {forkTurnMarker !== null && (
                      <ReferenceLine
                        yAxisId="left"
                        x={forkTurnMarker}
                        stroke="#e7b463"
                        strokeDasharray="3 3"
                        label={{ value: `Bif. T${forkTurnMarker}`, fill: '#f3d28f', fontSize: 10 }}
                      />
                    )}
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="base_bread_price"
                      name={`Pan (${baseLabel})`}
                      stroke="#d99b43"
                      strokeWidth={2.2}
                      dot={{ r: 3 }}
                      connectNulls
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="base_food_reserve"
                      name={`Reserva (${baseLabel})`}
                      stroke="#4f8f6e"
                      strokeWidth={2}
                      dot={{ r: 2.5 }}
                      connectNulls
                    />
                    {comparisonData && (
                      <>
                        <Line
                          yAxisId="left"
                          type="monotone"
                          dataKey="other_bread_price"
                          name={`Pan (${otherLabel})`}
                          stroke="#6ba3d6"
                          strokeWidth={2}
                          strokeDasharray="5 4"
                          dot={{ r: 2.5 }}
                          connectNulls
                        />
                        <Line
                          yAxisId="right"
                          type="monotone"
                          dataKey="other_food_reserve"
                          name={`Reserva (${otherLabel})`}
                          stroke="#b43b37"
                          strokeWidth={2}
                          strokeDasharray="5 4"
                          dot={{ r: 2.5 }}
                          connectNulls
                        />
                      </>
                    )}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </article>

            {/* Chart 2: Average Trust & Average Morale */}
            <article className="rounded-xl border border-slate-800 bg-[#0b0f16] p-4">
              <h3 className="font-serif text-base font-semibold text-amber-100">
                Confianza Media y Moral Media
              </h3>
              <p className="mt-0.5 mb-3 text-xs text-slate-400">
                Mide la cohesión cívica: muestra si la cooperación entre vecinos resiste o se
                quiebra bajo la presión.
              </p>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height={240}>
                  <LineChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="turn_number" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    {forkTurnMarker !== null && (
                      <ReferenceLine
                        x={forkTurnMarker}
                        stroke="#e7b463"
                        strokeDasharray="3 3"
                        label={{ value: `Bif. T${forkTurnMarker}`, fill: '#f3d28f', fontSize: 10 }}
                      />
                    )}
                    <Line
                      type="monotone"
                      dataKey="base_avg_trust"
                      name={`Confianza (${baseLabel})`}
                      stroke="#d99b43"
                      strokeWidth={2.2}
                      dot={{ r: 3 }}
                      connectNulls
                    />
                    <Line
                      type="monotone"
                      dataKey="base_avg_morale"
                      name={`Moral (${baseLabel})`}
                      stroke="#5aa888"
                      strokeWidth={2}
                      dot={{ r: 2.5 }}
                      connectNulls
                    />
                    {comparisonData && (
                      <>
                        <Line
                          type="monotone"
                          dataKey="other_avg_trust"
                          name={`Confianza (${otherLabel})`}
                          stroke="#6ba3d6"
                          strokeWidth={2}
                          strokeDasharray="5 4"
                          dot={{ r: 2.5 }}
                          connectNulls
                        />
                        <Line
                          type="monotone"
                          dataKey="other_avg_morale"
                          name={`Moral (${otherLabel})`}
                          stroke="#b43b37"
                          strokeWidth={2}
                          strokeDasharray="5 4"
                          dot={{ r: 2.5 }}
                          connectNulls
                        />
                      </>
                    )}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </article>

            {/* Chart 3: Urban Tension, Crimes & Revealed Secrets */}
            <article className="rounded-xl border border-slate-800 bg-[#0b0f16] p-4">
              <h3 className="font-serif text-base font-semibold text-amber-100">
                Tensión Urbana, Crímenes y Secretos Revelados
              </h3>
              <p className="mt-0.5 mb-3 text-xs text-slate-400">
                Mide el deterioro del orden: cruza la crispación ambiental con hurtos, delaciones y
                escándalos destapados.
              </p>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height={240}>
                  <LineChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="turn_number" stroke="#94a3b8" fontSize={11} />
                    <YAxis yAxisId="tension" stroke="#d99b43" fontSize={11} />
                    <YAxis
                      yAxisId="counts"
                      orientation="right"
                      stroke="#b43b37"
                      fontSize={11}
                      allowDecimals={false}
                    />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    {forkTurnMarker !== null && (
                      <ReferenceLine
                        yAxisId="tension"
                        x={forkTurnMarker}
                        stroke="#e7b463"
                        strokeDasharray="3 3"
                        label={{ value: `Bif. T${forkTurnMarker}`, fill: '#f3d28f', fontSize: 10 }}
                      />
                    )}
                    <Line
                      yAxisId="tension"
                      type="monotone"
                      dataKey="base_city_tension"
                      name={`Tensión (${baseLabel})`}
                      stroke="#d99b43"
                      strokeWidth={2.2}
                      dot={{ r: 3 }}
                      connectNulls
                    />
                    <Line
                      yAxisId="counts"
                      type="monotone"
                      dataKey="base_crime_count"
                      name={`Crímenes (${baseLabel})`}
                      stroke="#b43b37"
                      strokeWidth={2}
                      dot={{ r: 2.5 }}
                      connectNulls
                    />
                    <Line
                      yAxisId="counts"
                      type="monotone"
                      dataKey="base_secrets_revealed_count"
                      name={`Secretos (${baseLabel})`}
                      stroke="#e7b463"
                      strokeWidth={1.8}
                      dot={{ r: 2.5 }}
                      connectNulls
                    />
                    {comparisonData && (
                      <>
                        <Line
                          yAxisId="tension"
                          type="monotone"
                          dataKey="other_city_tension"
                          name={`Tensión (${otherLabel})`}
                          stroke="#6ba3d6"
                          strokeWidth={2}
                          strokeDasharray="5 4"
                          dot={{ r: 2.5 }}
                          connectNulls
                        />
                        <Line
                          yAxisId="counts"
                          type="monotone"
                          dataKey="other_crime_count"
                          name={`Crímenes (${otherLabel})`}
                          stroke="#d4554f"
                          strokeWidth={1.8}
                          strokeDasharray="5 4"
                          dot={{ r: 2 }}
                          connectNulls
                        />
                        <Line
                          yAxisId="counts"
                          type="monotone"
                          dataKey="other_secrets_revealed_count"
                          name={`Secretos (${otherLabel})`}
                          stroke="#94a3b8"
                          strokeWidth={1.8}
                          strokeDasharray="5 4"
                          dot={{ r: 2 }}
                          connectNulls
                        />
                      </>
                    )}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </article>

            {/* Chart 4: Gini Wealth Inequality Index */}
            <article className="rounded-xl border border-slate-800 bg-[#0b0f16] p-4">
              <h3 className="font-serif text-base font-semibold text-amber-100">
                Índice de Gini (Desigualdad de Riqueza)
              </h3>
              <p className="mt-0.5 mb-3 text-xs text-slate-400">
                Mide la concentración de zlotys de 0 a 1: cuanto más cerca de 1, mayor brecha entre
                acaudalados y desposeídos.
              </p>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height={240}>
                  <LineChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="turn_number" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} domain={[0, 1]} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    {forkTurnMarker !== null && (
                      <ReferenceLine
                        x={forkTurnMarker}
                        stroke="#e7b463"
                        strokeDasharray="3 3"
                        label={{ value: `Bif. T${forkTurnMarker}`, fill: '#f3d28f', fontSize: 10 }}
                      />
                    )}
                    <Line
                      type="monotone"
                      dataKey="base_gini_wealth"
                      name={`Gini (${baseLabel})`}
                      stroke="#d99b43"
                      strokeWidth={2.4}
                      dot={{ r: 3 }}
                      connectNulls
                    />
                    {comparisonData && (
                      <Line
                        type="monotone"
                        dataKey="other_gini_wealth"
                        name={`Gini (${otherLabel})`}
                        stroke="#6ba3d6"
                        strokeWidth={2.2}
                        strokeDasharray="5 4"
                        dot={{ r: 2.5 }}
                        connectNulls
                      />
                    )}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </article>
          </div>
        )}
      </section>

      {/* Complete Saved Chronicles Tree */}
      <section className="space-y-3 rounded-xl border border-slate-800 bg-[#10151e] p-5 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-amber-300">
            <FolderOpen className="h-4 w-4" />
            <span>Árbol de Crónicas Guardadas ({timelines.length})</span>
          </div>
          <span className="font-mono text-[11px] text-slate-400">
            Carga, compara o depura cualquier línea temporal y sus bifurcaciones
          </span>
        </div>

        {renderChronicleTree(false)}
      </section>
    </div>
  );
}
