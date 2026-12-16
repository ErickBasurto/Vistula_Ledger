import { useMemo, useState } from 'react';
import {
  forceCollide,
  forceManyBody,
  forceRadial,
  forceSimulation,
  type SimulationNodeDatum,
} from 'd3';
import {
  AlertCircle,
  ArrowLeftRight,
  Coins,
  Eye,
  Filter,
  GitCompare,
  Network,
  ScrollText,
} from 'lucide-react';
import { useLedgerStore } from '../../store/useLedgerStore';
import { CharacterEmblem } from '../emblems/CharacterEmblem';
import { cn } from '../../lib/cn';
import { playPaperRustle } from '../../lib/audio';
import type { ActionType, CharacterDef, DebtRecord, EventRecord } from '../../types/api';

const GRAPH_WIDTH = 760;
const GRAPH_HEIGHT = 560;
const CENTER_X = GRAPH_WIDTH / 2;
const CENTER_Y = GRAPH_HEIGHT / 2;
const NODE_RADIUS = 23;

interface GraphNode extends SimulationNodeDatum {
  id: string;
  char: CharacterDef;
  x: number;
  y: number;
}

interface DirectedEdge {
  id: string;
  sourceId: string;
  targetId: string;
  trust: number;
  reverseTrust: number;
  hasIncident: boolean;
  incidentKind: ActionType | null;
  hasActiveDebt: boolean;
  pathD: string;
  labelX: number;
  labelY: number;
  tone: 'positive' | 'amber' | 'neutral' | 'hostile';
}

interface SelectedPair {
  aId: string;
  bId: string;
}

function classifyEdgeTone(trust: number): DirectedEdge['tone'] {
  if (trust >= 45) return 'positive';
  if (trust >= 20) return 'amber';
  if (trust <= -20) return 'hostile';
  return 'neutral';
}

function describeRelationship(ab: number, ba: number): { label: string; colorClass: string } {
  if (ab >= 20 && ba >= 20) {
    return { label: 'Confianza mutua', colorClass: 'text-emerald-300 border-emerald-500/40 bg-emerald-950/40' };
  }
  if (ab <= -20 && ba <= -20) {
    return { label: 'Hostilidad abierta', colorClass: 'text-rose-300 border-rose-500/40 bg-rose-950/40' };
  }
  if ((ab >= 20 && ba <= -20) || (ba >= 20 && ab <= -20)) {
    return { label: 'Traición unilateral', colorClass: 'text-amber-300 border-amber-500/40 bg-amber-950/40' };
  }
  if (ab >= 20 || ba >= 20) {
    return { label: 'Afinidad asimétrica', colorClass: 'text-amber-200 border-amber-500/30 bg-amber-950/25' };
  }
  if (ab <= -20 || ba <= -20) {
    return { label: 'Recelo unilateral', colorClass: 'text-rose-200 border-rose-500/30 bg-rose-950/25' };
  }
  return { label: 'Equilibrio frío', colorClass: 'text-slate-300 border-slate-700 bg-slate-900/60' };
}

function buildQuadraticEdgeGeometry(
  sx: number,
  sy: number,
  tx: number,
  ty: number
): { pathD: string; labelX: number; labelY: number } {
  const dx = tx - sx;
  const dy = ty - sy;
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist;
  const uy = dy / dist;
  const nx = -uy;
  const ny = ux;

  const curveOffset = Math.min(44, Math.max(22, dist * 0.14));
  const mx = (sx + tx) / 2;
  const my = (sy + ty) / 2;
  const cx = mx + nx * curveOffset;
  const cy = my + ny * curveOffset;

  const startDx = cx - sx;
  const startDy = cy - sy;
  const startLen = Math.hypot(startDx, startDy) || 1;
  const startX = sx + (startDx / startLen) * (NODE_RADIUS + 3);
  const startY = sy + (startDy / startLen) * (NODE_RADIUS + 3);

  const endDx = tx - cx;
  const endDy = ty - cy;
  const endLen = Math.hypot(endDx, endDy) || 1;
  const endX = tx - (endDx / endLen) * (NODE_RADIUS + 7);
  const endY = ty - (endDy / endLen) * (NODE_RADIUS + 7);

  // Quadratic Bezier midpoint at t = 0.5
  const labelX = 0.25 * startX + 0.5 * cx + 0.25 * endX;
  const labelY = 0.25 * startY + 0.5 * cy + 0.25 * endY;

  return {
    pathD: `M ${startX.toFixed(1)} ${startY.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${endX.toFixed(1)} ${endY.toFixed(1)}`,
    labelX,
    labelY,
  };
}

export function SocialGraph() {
  const characters = useLedgerStore((s) => s.characters);
  const activeTimeline = useLedgerStore((s) => s.activeTimeline);
  const setInspectedCharacter = useLedgerStore((s) => s.setInspectedCharacter);

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedPair, setSelectedPair] = useState<SelectedPair | null>(null);
  const [hoveredEdge, setHoveredEdge] = useState<DirectedEdge | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [hideNeutralEdges, setHideNeutralEdges] = useState(false);

  const latestTurn = useMemo(() => {
    if (!activeTimeline || activeTimeline.turns.length === 0) return null;
    return activeTimeline.turns[activeTimeline.turns.length - 1];
  }, [activeTimeline]);

  const activeCharacters = useMemo(() => {
    if (!activeTimeline) return characters;
    const idSet = new Set(activeTimeline.active_character_ids);
    const filtered = characters.filter((c) => idSet.has(c.id));
    return filtered.length > 0 ? filtered : characters;
  }, [activeTimeline, characters]);

  const charById = useMemo(() => {
    const map = new Map<string, CharacterDef>();
    for (const c of characters) {
      map.set(c.id, c);
    }
    return map;
  }, [characters]);

  // Compute stable deterministic positions via d3.forceSimulation
  const nodes = useMemo(() => {
    if (activeCharacters.length === 0) return [];
    const sorted = [...activeCharacters].sort((a, b) => {
      if (a.block !== b.block) return a.block.localeCompare(b.block);
      return a.id.localeCompare(b.id);
    });

    const ringRadius = Math.min(GRAPH_WIDTH, GRAPH_HEIGHT) * 0.36;
    const simNodes: GraphNode[] = sorted.map((char, idx) => {
      const angle = (idx / sorted.length) * Math.PI * 2 - Math.PI / 2;
      return {
        id: char.id,
        char,
        x: CENTER_X + Math.cos(angle) * ringRadius,
        y: CENTER_Y + Math.sin(angle) * ringRadius,
      };
    });

    const simulation = forceSimulation<GraphNode>(simNodes)
      .force('charge', forceManyBody<GraphNode>().strength(-140))
      .force('collide', forceCollide<GraphNode>(NODE_RADIUS + 26))
      .force('radial', forceRadial<GraphNode>(ringRadius, CENTER_X, CENTER_Y).strength(0.85))
      .stop();

    for (let i = 0; i < 120; i += 1) {
      simulation.tick();
    }

    for (const n of simNodes) {
      n.x = Math.max(54, Math.min(GRAPH_WIDTH - 54, n.x));
      n.y = Math.max(54, Math.min(GRAPH_HEIGHT - 54, n.y));
    }

    return simNodes;
  }, [activeCharacters]);

  const recentEvents = useMemo(() => {
    if (!activeTimeline || activeTimeline.turns.length === 0) return [] as EventRecord[];
    const recentTurns = activeTimeline.turns.slice(-2);
    return recentTurns.flatMap((t) => t.events);
  }, [activeTimeline]);

  const allPairEvents = useMemo(() => {
    if (!activeTimeline) return [] as EventRecord[];
    return activeTimeline.turns.flatMap((t) => t.events);
  }, [activeTimeline]);

  const activeDebts = useMemo(() => {
    if (!latestTurn) return [] as DebtRecord[];
    return latestTurn.world_state.debts.filter((d) => !d.paid);
  }, [latestTurn]);

  const edges = useMemo(() => {
    const trustMatrix = latestTurn?.world_state.trust_matrix ?? {};
    const result: DirectedEdge[] = [];

    for (let i = 0; i < nodes.length; i += 1) {
      for (let j = 0; j < nodes.length; j += 1) {
        if (i === j) continue;
        const src = nodes[i];
        const dst = nodes[j];
        const trust = trustMatrix[src.id]?.[dst.id] ?? 0;
        const reverseTrust = trustMatrix[dst.id]?.[src.id] ?? 0;

        const pairIncident = recentEvents.find(
          (ev) =>
            (ev.action_type === 'delatar' || ev.action_type === 'predicar_agitar') &&
            ((ev.actor_id === src.id && ev.target_id === dst.id) ||
              (ev.actor_id === dst.id && ev.target_id === src.id))
        );

        const hasDebt = activeDebts.some(
          (d) =>
            (d.creditor_id === src.id && d.debtor_id === dst.id) ||
            (d.creditor_id === dst.id && d.debtor_id === src.id)
        );

        const tone = classifyEdgeTone(trust);
        const { pathD, labelX, labelY } = buildQuadraticEdgeGeometry(
          src.x,
          src.y,
          dst.x,
          dst.y
        );

        result.push({
          id: `${src.id}->${dst.id}`,
          sourceId: src.id,
          targetId: dst.id,
          trust,
          reverseTrust,
          hasIncident: Boolean(pairIncident),
          incidentKind: pairIncident?.action_type ?? null,
          hasActiveDebt: hasDebt,
          pathD,
          labelX,
          labelY,
          tone,
        });
      }
    }

    return result;
  }, [nodes, latestTurn, recentEvents, activeDebts]);

  const visibleEdges = useMemo(() => {
    return edges.filter((edge) => {
      if (
        selectedPair &&
        ((edge.sourceId === selectedPair.aId && edge.targetId === selectedPair.bId) ||
          (edge.sourceId === selectedPair.bId && edge.targetId === selectedPair.aId))
      ) {
        return true;
      }
      if (selectedNodeId && (edge.sourceId === selectedNodeId || edge.targetId === selectedNodeId)) {
        return true;
      }
      if (hideNeutralEdges && edge.tone === 'neutral' && !edge.hasIncident && !edge.hasActiveDebt) {
        return false;
      }
      return true;
    });
  }, [edges, hideNeutralEdges, selectedNodeId, selectedPair]);

  const focusPair: SelectedPair | null = useMemo(() => {
    if (hoveredEdge) return { aId: hoveredEdge.sourceId, bId: hoveredEdge.targetId };
    return selectedPair;
  }, [hoveredEdge, selectedPair]);

  const pairDetails = useMemo(() => {
    if (!focusPair) return null;
    const charA = charById.get(focusPair.aId);
    const charB = charById.get(focusPair.bId);
    if (!charA || !charB) return null;

    const trustMatrix = latestTurn?.world_state.trust_matrix ?? {};
    const trustAB = trustMatrix[charA.id]?.[charB.id] ?? 0;
    const trustBA = trustMatrix[charB.id]?.[charA.id] ?? 0;

    const pairDebts = activeDebts.filter(
      (d) =>
        (d.creditor_id === charA.id && d.debtor_id === charB.id) ||
        (d.creditor_id === charB.id && d.debtor_id === charA.id)
    );

    const interactions = allPairEvents
      .filter(
        (ev) =>
          (ev.actor_id === charA.id && ev.target_id === charB.id) ||
          (ev.actor_id === charB.id && ev.target_id === charA.id)
      )
      .slice(-5)
      .reverse();

    return {
      charA,
      charB,
      trustAB,
      trustBA,
      debts: pairDebts,
      interactions,
      summary: describeRelationship(trustAB, trustBA),
    };
  }, [focusPair, charById, latestTurn, activeDebts, allPairEvents]);

  const selectedNodeConnections = useMemo(() => {
    if (!selectedNodeId) return [];
    const trustMatrix = latestTurn?.world_state.trust_matrix ?? {};
    return activeCharacters
      .filter((c) => c.id !== selectedNodeId)
      .map((other) => ({
        other,
        outgoing: trustMatrix[selectedNodeId]?.[other.id] ?? 0,
        incoming: trustMatrix[other.id]?.[selectedNodeId] ?? 0,
      }))
      .sort((a, b) => Math.abs(b.outgoing) + Math.abs(b.incoming) - (Math.abs(a.outgoing) + Math.abs(a.incoming)));
  }, [selectedNodeId, latestTurn, activeCharacters]);

  const activeFocusNodeId = hoveredNodeId ?? selectedNodeId;

  return (
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_350px]">
      {/* Graph Canvas */}
      <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-[#0b0e14] shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#0f141d] px-4 py-2.5">
          <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-amber-200/90">
            <Network className="h-4 w-4 text-amber-400" />
            <span>Grafo Direccional de Confianza y Traición</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setHideNeutralEdges((v) => !v)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-[11px] transition',
                hideNeutralEdges
                  ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                  : 'border-slate-700 bg-slate-900/70 text-slate-300 hover:border-slate-500'
              )}
            >
              <Filter className="h-3 w-3" />
              {hideNeutralEdges ? 'Solo relevantes' : 'Ocultar neutras'}
            </button>

            {(selectedNodeId || selectedPair) && (
              <button
                type="button"
                onClick={() => {
                  setSelectedNodeId(null);
                  setSelectedPair(null);
                }}
                className="rounded-md border border-slate-700 bg-slate-900/70 px-2.5 py-1 font-mono text-[11px] text-slate-300 hover:border-amber-400/50 hover:text-amber-200"
              >
                Limpiar foco
              </button>
            )}
          </div>
        </div>

        <div className="relative aspect-[760/560] w-full bg-[#090d12]">
          {nodes.length === 0 ? (
            <div className="flex h-full items-center justify-center p-8 text-sm text-slate-500">
              Carga o inicia una crónica para trazar la red de lealtades.
            </div>
          ) : (
            <svg
              viewBox={`0 0 ${GRAPH_WIDTH} ${GRAPH_HEIGHT}`}
              className="h-full w-full select-none"
              role="img"
              aria-label="Grafo social direccional entre personajes"
            >
              <defs>
                <marker
                  id="arrow-positive"
                  viewBox="0 0 10 10"
                  refX="8.5"
                  refY="5"
                  markerWidth="6.5"
                  markerHeight="6.5"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#4f8f6e" />
                </marker>
                <marker
                  id="arrow-amber"
                  viewBox="0 0 10 10"
                  refX="8.5"
                  refY="5"
                  markerWidth="6.5"
                  markerHeight="6.5"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#d99b43" />
                </marker>
                <marker
                  id="arrow-neutral"
                  viewBox="0 0 10 10"
                  refX="8.5"
                  refY="5"
                  markerWidth="5.5"
                  markerHeight="5.5"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 2 L 8 5 L 0 8 z" fill="#5b697d" />
                </marker>
                <marker
                  id="arrow-hostile"
                  viewBox="0 0 10 10"
                  refX="8.5"
                  refY="5"
                  markerWidth="7"
                  markerHeight="7"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#b43b37" />
                </marker>

                <radialGradient id="graph-bg-glow" cx="50%" cy="50%" r="55%">
                  <stop offset="0%" stopColor="#1a2434" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#090d12" stopOpacity="0" />
                </radialGradient>
              </defs>

              <rect width={GRAPH_WIDTH} height={GRAPH_HEIGHT} fill="url(#graph-bg-glow)" />

              {/* Subtle orbital compass ring */}
              <circle
                cx={CENTER_X}
                cy={CENTER_Y}
                r={Math.min(GRAPH_WIDTH, GRAPH_HEIGHT) * 0.36}
                fill="none"
                stroke="#1d2636"
                strokeWidth="1"
                strokeDasharray="4 6"
              />

              {/* Directed Quadratic Bezier Edges */}
              <g>
                {visibleEdges.map((edge) => {
                  const isPairSelected =
                    selectedPair !== null &&
                    ((edge.sourceId === selectedPair.aId && edge.targetId === selectedPair.bId) ||
                      (edge.sourceId === selectedPair.bId && edge.targetId === selectedPair.aId));

                  const isNodeConnected =
                    activeFocusNodeId !== null &&
                    (edge.sourceId === activeFocusNodeId || edge.targetId === activeFocusNodeId);

                  const isHovered = hoveredEdge?.id === edge.id;
                  const dimmed =
                    (activeFocusNodeId !== null && !isNodeConnected && !isPairSelected) ||
                    (selectedPair !== null && !isPairSelected && !isHovered);

                  const strokeColor =
                    edge.tone === 'positive'
                      ? '#4f8f6e'
                      : edge.tone === 'amber'
                        ? '#d99b43'
                        : edge.tone === 'hostile'
                          ? '#b43b37'
                          : '#5b697d';

                  const markerEnd =
                    edge.tone === 'positive'
                      ? 'url(#arrow-positive)'
                      : edge.tone === 'amber'
                        ? 'url(#arrow-amber)'
                        : edge.tone === 'hostile'
                          ? 'url(#arrow-hostile)'
                          : 'url(#arrow-neutral)';

                  const baseOpacity =
                    edge.tone === 'neutral' && !edge.hasIncident && !edge.hasActiveDebt ? 0.24 : 0.72;

                  const strokeWidth = isHovered || isPairSelected ? 2.8 : edge.tone === 'neutral' ? 1.15 : 1.9;

                  return (
                    <g
                      key={edge.id}
                      onMouseEnter={() => setHoveredEdge(edge)}
                      onMouseLeave={() => setHoveredEdge(null)}
                      onClick={() => {
                        playPaperRustle();
                        setSelectedPair({ aId: edge.sourceId, bId: edge.targetId });
                        setSelectedNodeId(null);
                      }}
                      className="cursor-pointer"
                    >
                      {/* Invisible wider hit area for effortless hover/click */}
                      <path d={edge.pathD} fill="none" stroke="transparent" strokeWidth={12} />

                      <path
                        d={edge.pathD}
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth={strokeWidth}
                        strokeOpacity={dimmed ? 0.08 : isHovered || isPairSelected ? 1 : baseOpacity}
                        strokeDasharray={edge.hasIncident ? '6 5' : undefined}
                        markerEnd={markerEnd}
                      >
                        {edge.hasIncident && (
                          <animate
                            attributeName="stroke-dashoffset"
                            from="22"
                            to="0"
                            dur="1.15s"
                            repeatCount="indefinite"
                          />
                        )}
                      </path>

                      {(isHovered || isPairSelected) && (
                        <g transform={`translate(${edge.labelX}, ${edge.labelY})`} pointerEvents="none">
                          <rect
                            x="-22"
                            y="-10"
                            width="44"
                            height="18"
                            rx="4"
                            fill="#0a0e15"
                            stroke={strokeColor}
                            strokeWidth="1"
                          />
                          <text
                            x="0"
                            y="3"
                            textAnchor="middle"
                            fill="#f1ece3"
                            fontSize="10"
                            fontFamily="monospace"
                          >
                            {edge.trust >= 0 ? `+${Math.round(edge.trust)}` : Math.round(edge.trust)}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}
              </g>

              {/* Character Nodes */}
              <g>
                {nodes.map((node) => {
                  const isSelected = selectedNodeId === node.id;
                  const isInPair =
                    selectedPair !== null &&
                    (selectedPair.aId === node.id || selectedPair.bId === node.id);
                  const isHovered = hoveredNodeId === node.id;
                  const agentState = latestTurn?.world_state.agents[node.id];

                  return (
                    <g
                      key={node.id}
                      transform={`translate(${node.x}, ${node.y})`}
                      onMouseEnter={() => setHoveredNodeId(node.id)}
                      onMouseLeave={() => setHoveredNodeId(null)}
                      onClick={() => {
                        playPaperRustle();
                        if (selectedNodeId && selectedNodeId !== node.id) {
                          setSelectedPair({ aId: selectedNodeId, bId: node.id });
                          setSelectedNodeId(null);
                        } else {
                          setSelectedNodeId(node.id);
                          setSelectedPair(null);
                        }
                      }}
                      className="cursor-pointer"
                    >
                      {(isSelected || isInPair || isHovered) && (
                        <circle
                          r={NODE_RADIUS + 6}
                          fill="none"
                          stroke="#e7b463"
                          strokeWidth="1.5"
                          strokeDasharray="3 3"
                        />
                      )}

                      <circle
                        r={NODE_RADIUS}
                        fill="#111722"
                        stroke={node.char.accent_color || '#d99b43'}
                        strokeWidth={isSelected || isInPair ? 2.6 : 1.7}
                      />

                      <text
                        x="0"
                        y="4"
                        textAnchor="middle"
                        fill="#f3ead8"
                        fontSize="11.5"
                        fontFamily="serif"
                        fontWeight="700"
                      >
                        {node.char.short_name.slice(0, 3).toUpperCase()}
                      </text>

                      {agentState?.secret_revealed && (
                        <circle cx={NODE_RADIUS - 3} cy={-NODE_RADIUS + 3} r="5" fill="#b43b37" stroke="#090d12" strokeWidth="1.2" />
                      )}

                      <g transform={`translate(0, ${NODE_RADIUS + 14})`}>
                        <rect
                          x="-44"
                          y="-9"
                          width="88"
                          height="16"
                          rx="3"
                          fill="#090d12"
                          fillOpacity="0.88"
                        />
                        <text
                          x="0"
                          y="2.5"
                          textAnchor="middle"
                          fill={isSelected || isInPair ? '#f5dca8' : '#cbd5e1'}
                          fontSize="10"
                          fontFamily="monospace"
                        >
                          {node.char.short_name}
                        </text>
                      </g>
                    </g>
                  );
                })}
              </g>
            </svg>
          )}

          {/* Legend */}
          <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap items-center gap-3 rounded-lg border border-slate-800 bg-[#0b0f16]/90 px-3 py-1.5 font-mono text-[10px] text-slate-300">
            <span className="flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-[#4f8f6e]" />
              Confianza alta (≥45)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-[#d99b43]" />
              Confianza (≥20)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-[#5b697d]" />
              Neutra
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-[#b43b37]" />
              Hostilidad (≤-20)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-0.5 w-4 border-t-2 border-dashed border-rose-400" />
              Delación / agitación reciente
            </span>
          </div>
        </div>
      </div>

      {/* Interactive Relationship Inspector */}
      <aside className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#10151e] p-4 shadow-xl">
        {pairDetails ? (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-amber-300">
                <ArrowLeftRight className="h-4 w-4" />
                <span>Vínculo bilateral</span>
              </div>
              <span
                className={cn(
                  'rounded border px-2 py-0.5 font-mono text-[10px] uppercase',
                  pairDetails.summary.colorClass
                )}
              >
                {pairDetails.summary.label}
              </span>
            </div>

            {/* A <-> B cards */}
            <div className="grid grid-cols-1 gap-2.5">
              <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0b0f16] p-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <CharacterEmblem
                    characterId={pairDetails.charA.id}
                    isChaos={pairDetails.charA.is_chaos}
                    size={30}
                  />
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-slate-200">
                      {pairDetails.charA.short_name} → {pairDetails.charB.short_name}
                    </div>
                    <div className="text-[11px] text-slate-400">Confianza emitida</div>
                  </div>
                </div>
                <span
                  className={cn(
                    'font-mono text-base font-semibold',
                    pairDetails.trustAB >= 20
                      ? 'text-emerald-300'
                      : pairDetails.trustAB <= -20
                        ? 'text-rose-400'
                        : 'text-slate-300'
                  )}
                >
                  {pairDetails.trustAB >= 0
                    ? `+${Math.round(pairDetails.trustAB)}`
                    : Math.round(pairDetails.trustAB)}
                </span>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0b0f16] p-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <CharacterEmblem
                    characterId={pairDetails.charB.id}
                    isChaos={pairDetails.charB.is_chaos}
                    size={30}
                  />
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-slate-200">
                      {pairDetails.charB.short_name} → {pairDetails.charA.short_name}
                    </div>
                    <div className="text-[11px] text-slate-400">Confianza recíproca</div>
                  </div>
                </div>
                <span
                  className={cn(
                    'font-mono text-base font-semibold',
                    pairDetails.trustBA >= 20
                      ? 'text-emerald-300'
                      : pairDetails.trustBA <= -20
                        ? 'text-rose-400'
                        : 'text-slate-300'
                  )}
                >
                  {pairDetails.trustBA >= 0
                    ? `+${Math.round(pairDetails.trustBA)}`
                    : Math.round(pairDetails.trustBA)}
                </span>
              </div>
            </div>

            {/* Active Debts */}
            <div>
              <div className="mb-2 flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-slate-400">
                <Coins className="h-3.5 w-3.5 text-amber-400" />
                Deudas activas ({pairDetails.debts.length})
              </div>
              {pairDetails.debts.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-800 p-2.5 text-xs text-slate-500">
                  Sin pagarés pendientes entre ambos.
                </p>
              ) : (
                <div className="flex flex-col gap-1.5">
                  {pairDetails.debts.map((debt) => {
                    const creditor = charById.get(debt.creditor_id)?.short_name ?? debt.creditor_id;
                    const debtor = charById.get(debt.debtor_id)?.short_name ?? debt.debtor_id;
                    return (
                      <div
                        key={debt.id}
                        className="flex items-center justify-between rounded border border-amber-500/30 bg-amber-950/20 px-2.5 py-1.5 text-xs"
                      >
                        <span className="text-slate-200">
                          {debtor} debe a {creditor}
                        </span>
                        <span className="font-mono text-amber-300">
                          {debt.amount} zł {debt.defaulted ? '(Mora)' : `(T${debt.due_turn})`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Pair Actions History */}
            <div>
              <div className="mb-2 flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-slate-400">
                <GitCompare className="h-3.5 w-3.5 text-sky-400" />
                Últimas acciones cruzadas
              </div>
              {pairDetails.interactions.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-800 p-2.5 text-xs text-slate-500">
                  Aún no registran acciones directas entre sí.
                </p>
              ) : (
                <div className="flex max-h-44 flex-col gap-1.5 overflow-y-auto pr-1">
                  {pairDetails.interactions.map((ev, idx) => {
                    const actorName =
                      (ev.actor_id && charById.get(ev.actor_id)?.short_name) || ev.actor_id;
                    return (
                      <div
                        key={ev.id ?? `${ev.turn_number}-${idx}`}
                        className="rounded border border-slate-800 bg-[#0b0f16] p-2 text-xs"
                      >
                        <div className="flex items-center justify-between font-mono text-[10px] text-slate-400">
                          <span>
                            T{ev.turn_number} · {actorName} ·{' '}
                            <span className="text-amber-300">{ev.action_type}</span>
                          </span>
                          <span
                            className={
                              ev.trust_delta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                            }
                          >
                            {ev.trust_delta >= 0 ? `+${ev.trust_delta}` : ev.trust_delta}
                          </span>
                        </div>
                        <p className="mt-1 text-slate-300">{ev.resolution_text}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : selectedNodeId && charById.get(selectedNodeId) ? (
          <div className="flex flex-col gap-4">
            {(() => {
              const focusChar = charById.get(selectedNodeId)!;
              return (
                <>
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <div className="flex items-center gap-2.5">
                      <CharacterEmblem
                        characterId={focusChar.id}
                        isChaos={focusChar.is_chaos}
                        size={38}
                      />
                      <div>
                        <h3 className="font-serif text-lg font-semibold text-amber-100">
                          {focusChar.name}
                        </h3>
                        <p className="text-xs text-slate-400">{focusChar.ethical_doctrine}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setInspectedCharacter(focusChar.id)}
                      className="rounded border border-amber-500/40 px-2 py-1 font-mono text-[10px] text-amber-200 hover:bg-amber-500/15"
                    >
                      <ScrollText className="inline h-3 w-3 mr-1" />
                      Expediente
                    </button>
                  </div>

                  <p className="text-xs text-slate-400">
                    Selecciona otro nodo en el grafo o pulsa una fila para comparar el vínculo
                    asimétrico <code className="text-amber-300">A → B</code> y{' '}
                    <code className="text-amber-300">B → A</code>.
                  </p>

                  <div className="flex max-h-72 flex-col gap-1.5 overflow-y-auto pr-1">
                    {selectedNodeConnections.map(({ other, outgoing, incoming }) => (
                      <button
                        key={other.id}
                        type="button"
                        onClick={() => setSelectedPair({ aId: focusChar.id, bId: other.id })}
                        className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0b0f16] px-2.5 py-2 text-left text-xs transition hover:border-amber-500/40"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <CharacterEmblem
                            characterId={other.id}
                            isChaos={other.is_chaos}
                            size={24}
                          />
                          <span className="truncate text-slate-200">{other.short_name}</span>
                        </div>
                        <div className="flex items-center gap-2 font-mono text-[11px]">
                          <span
                            className={
                              outgoing >= 20
                                ? 'text-emerald-300'
                                : outgoing <= -20
                                  ? 'text-rose-400'
                                  : 'text-slate-400'
                            }
                          >
                            →{outgoing >= 0 ? `+${Math.round(outgoing)}` : Math.round(outgoing)}
                          </span>
                          <span className="text-slate-600">/</span>
                          <span
                            className={
                              incoming >= 20
                                ? 'text-emerald-300'
                                : incoming <= -20
                                  ? 'text-rose-400'
                                  : 'text-slate-400'
                            }
                          >
                            ←{incoming >= 0 ? `+${Math.round(incoming)}` : Math.round(incoming)}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </>
              );
            })()}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
            <div className="rounded-full border border-slate-800 bg-[#0b0f16] p-3 text-amber-400">
              <Eye className="h-6 w-6" />
            </div>
            <div>
              <h3 className="font-serif text-lg text-amber-100">Inspector de Lealtades</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                Pasa el cursor o haz clic sobre cualquier curva Bézier para inspeccionar la
                confianza asimétrica, deudas activas y delaciones recientes.
              </p>
            </div>
            <div className="mt-2 flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0b0f16] px-3 py-2 text-[11px] text-slate-400">
              <AlertCircle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
              <span>Cada par tiene dos curvas opuestas: A → B y B → A.</span>
            </div>
          </div>
        )}

        <div className="mt-4 border-t border-slate-800/80 pt-3 font-mono text-[10px] text-slate-500">
          Doble clic en dos nodos seguidos o clic directo en una arista fija la relación.
        </div>
      </aside>
    </div>
  );
}
