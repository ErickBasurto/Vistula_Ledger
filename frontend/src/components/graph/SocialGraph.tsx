import { useEffect, useMemo, useRef, useState } from 'react';
import {
  forceCollide,
  forceManyBody,
  forceRadial,
  forceSimulation,
  type SimulationNodeDatum,
} from 'd3';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  Coins,
  Eye,
  Filter,
  GitCompare,
  Landmark,
  Lock,
  Network,
  PanelRight,
  ScrollText,
  Wheat,
  X,
} from 'lucide-react';
import { useLedgerStore } from '../../store/useLedgerStore';
import { CharacterEmblem } from '../emblems/CharacterEmblem';
import { cn } from '../../lib/cn';
import { playPaperRustle } from '../../lib/audio';
import type {
  ActionType,
  CharacterDef,
  DebtRecord,
  DistrictDef,
  DistrictId,
  EventRecord,
} from '../../types/api';

const DEFAULT_WIDTH = 960;
const DEFAULT_HEIGHT = 560;
const NODE_RADIUS = 23;

const EDGE_PALETTE = {
  positive: '#34d399',
  amber: '#f0b354',
  neutral: '#7b8fa8',
  hostile: '#e0524d',
} as const;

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

function getEdgeStrokeWidth(tone: DirectedEdge['tone'], trust: number, emphasized: boolean): number {
  const magnitude = Math.min(1, Math.abs(trust) / 100);
  if (tone === 'positive' || tone === 'hostile') {
    if (emphasized) return 3.6;
    return Number((2.4 + magnitude * 0.7).toFixed(2));
  }
  if (tone === 'amber') {
    if (emphasized) return 3.2;
    return Number((2.1 + magnitude * 0.6).toFixed(2));
  }
  return emphasized ? 2.2 : 1.4;
}

function getEdgeBaseOpacity(edge: DirectedEdge): number {
  if (edge.tone === 'positive') return 0.86;
  if (edge.tone === 'amber') return 0.82;
  if (edge.tone === 'hostile') return 0.88;
  return edge.hasIncident || edge.hasActiveDebt ? 0.62 : 0.4;
}

/**
 * Strips honorific/clerical prefixes (e.g., "Dra.", "Padre") before deriving
 * a 3-letter fallback monogram so "Dra. Agnieszka" yields "AGN", never "DRA".
 */
function getCharacterCode(shortName: string): string {
  const cleaned = shortName
    .trim()
    .replace(/^(?:dra?\.?|padre|prof\.?|sor|don|sr\.?|sra\.?)\s+/i, '');
  const letters = cleaned.replace(/[^a-zA-ZáéíóúüñĄĆĘŁŃÓŚŹŻąćęłńóśźż]/g, '');
  return (letters || cleaned).slice(0, 3).toUpperCase();
}

function describeRelationship(ab: number, ba: number): { label: string; colorClass: string } {
  if (ab >= 20 && ba >= 20) {
    return {
      label: 'Confianza mutua',
      colorClass: 'text-emerald-300 border-emerald-500/40 bg-emerald-950/40',
    };
  }
  if (ab <= -20 && ba <= -20) {
    return {
      label: 'Hostilidad abierta',
      colorClass: 'text-rose-300 border-rose-500/40 bg-rose-950/40',
    };
  }
  if ((ab >= 20 && ba <= -20) || (ba >= 20 && ab <= -20)) {
    return {
      label: 'Traición unilateral',
      colorClass: 'text-amber-300 border-amber-500/40 bg-amber-950/40',
    };
  }
  if (ab >= 20 || ba >= 20) {
    return {
      label: 'Afinidad asimétrica',
      colorClass: 'text-amber-200 border-amber-500/30 bg-amber-950/25',
    };
  }
  if (ab <= -20 || ba <= -20) {
    return {
      label: 'Recelo unilateral',
      colorClass: 'text-rose-200 border-rose-500/30 bg-rose-950/25',
    };
  }
  return {
    label: 'Equilibrio frío',
    colorClass: 'text-slate-300 border-slate-700 bg-slate-900/60',
  };
}

function buildQuadraticEdgeGeometry(
  sx: number,
  sy: number,
  tx: number,
  ty: number,
): { pathD: string; labelX: number; labelY: number } {
  const dx = tx - sx;
  const dy = ty - sy;
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist;
  const uy = dy / dist;
  const nx = -uy;
  const ny = ux;

  const curveOffset = Math.min(46, Math.max(20, dist * 0.14));
  const mx = (sx + tx) / 2;
  const my = (sy + ty) / 2;
  const cx = mx + nx * curveOffset;
  const cy = my + ny * curveOffset;

  const startDx = cx - sx;
  const startDy = cy - sy;
  const startLen = Math.hypot(startDx, startDy) || 1;
  const startX = sx + (startDx / startLen) * (NODE_RADIUS + 4);
  const startY = sy + (startDy / startLen) * (NODE_RADIUS + 4);

  const endDx = tx - cx;
  const endDy = ty - cy;
  const endLen = Math.hypot(endDx, endDy) || 1;
  const endX = tx - (endDx / endLen) * (NODE_RADIUS + 8);
  const endY = ty - (endDy / endLen) * (NODE_RADIUS + 8);

  const labelX = 0.25 * startX + 0.5 * cx + 0.25 * endX;
  const labelY = 0.25 * startY + 0.5 * cy + 0.25 * endY;

  return {
    pathD: `M ${startX.toFixed(1)} ${startY.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${endX.toFixed(1)} ${endY.toFixed(1)}`,
    labelX,
    labelY,
  };
}

function formatTrustSigned(value: number): string {
  const rounded = Math.round(value);
  return rounded >= 0 ? `+${rounded}` : `${rounded}`;
}

function checkEdgeFocused(
  edge: DirectedEdge,
  hoveredNodeId: string | null,
  hoveredEdge: DirectedEdge | null,
  selectedPair: SelectedPair | null,
  selectedNodeId: string | null,
): boolean {
  if (hoveredNodeId !== null) {
    return edge.sourceId === hoveredNodeId || edge.targetId === hoveredNodeId;
  }
  if (hoveredEdge !== null) {
    return (
      edge.id === hoveredEdge.id ||
      (edge.sourceId === hoveredEdge.targetId && edge.targetId === hoveredEdge.sourceId)
    );
  }
  if (selectedPair !== null) {
    return (
      (edge.sourceId === selectedPair.aId && edge.targetId === selectedPair.bId) ||
      (edge.sourceId === selectedPair.bId && edge.targetId === selectedPair.aId)
    );
  }
  if (selectedNodeId !== null) {
    return edge.sourceId === selectedNodeId || edge.targetId === selectedNodeId;
  }
  return false;
}

export function SocialGraph() {
  const characters = useLedgerStore((s) => s.characters);
  const districts = useLedgerStore((s) => s.districts);
  const activeTimeline = useLedgerStore((s) => s.activeTimeline);
  const liveDecisions = useLedgerStore((s) => s.liveDecisions);
  const setInspectedCharacter = useLedgerStore((s) => s.setInspectedCharacter);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const [canvasSize, setCanvasSize] = useState<{ width: number; height: number }>({
    width: DEFAULT_WIDTH,
    height: DEFAULT_HEIGHT,
  });

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedPair, setSelectedPair] = useState<SelectedPair | null>(null);
  const [hoveredEdge, setHoveredEdge] = useState<DirectedEdge | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [hideNeutralEdges, setHideNeutralEdges] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;

    const updateSize = (w: number, h: number) => {
      const nextW = Math.round(w);
      const nextH = Math.round(h);
      if (nextW >= 240 && nextH >= 200) {
        setCanvasSize((prev) =>
          prev.width === nextW && prev.height === nextH ? prev : { width: nextW, height: nextH },
        );
      }
    };

    updateSize(el.clientWidth, el.clientHeight);

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        updateSize(entry.contentRect.width, entry.contentRect.height);
      }
    });
    observer.observe(el);

    return () => observer.disconnect();
  }, []);

  const graphWidth = canvasSize.width;
  const graphHeight = canvasSize.height;
  const centerX = graphWidth / 2;
  const centerY = graphHeight / 2;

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

  const districtNameById = useMemo(() => {
    const map = new Map<DistrictId, string>();
    for (const d of districts as DistrictDef[]) {
      map.set(d.id, d.name);
    }
    return map;
  }, [districts]);

  const layoutGeometry = useMemo(() => {
    const padX = Math.max(105, Math.min(130, graphWidth * 0.12));
    const padY = Math.max(88, Math.min(105, graphHeight * 0.15));
    const usableW = Math.max(120, graphWidth - padX * 2);
    const usableH = Math.max(120, graphHeight - padY * 2);
    const ringRadius = Math.max(68, Math.min(usableW, usableH) * 0.44);

    if (activeCharacters.length === 0) {
      return { nodes: [] as GraphNode[], ringRadius };
    }

    const sorted = [...activeCharacters].sort((a, b) => {
      if (a.block !== b.block) return a.block.localeCompare(b.block);
      return a.id.localeCompare(b.id);
    });

    const simNodes: GraphNode[] = sorted.map((char, idx) => {
      const angle = (idx / sorted.length) * Math.PI * 2 - Math.PI / 2;
      return {
        id: char.id,
        char,
        x: centerX + Math.cos(angle) * ringRadius,
        y: centerY + Math.sin(angle) * ringRadius,
      };
    });

    const collideRadius = Math.min(
      NODE_RADIUS + 26,
      Math.max(NODE_RADIUS + 10, (Math.PI * ringRadius) / Math.max(4, sorted.length)),
    );

    const simulation = forceSimulation<GraphNode>(simNodes)
      .force('charge', forceManyBody<GraphNode>().strength(-120))
      .force('collide', forceCollide<GraphNode>(collideRadius))
      .force('radial', forceRadial<GraphNode>(ringRadius, centerX, centerY).strength(0.88))
      .stop();

    for (let i = 0; i < 120; i += 1) {
      simulation.tick();
      for (const n of simNodes) {
        n.x = Math.max(padX, Math.min(graphWidth - padX, n.x));
        n.y = Math.max(padY, Math.min(graphHeight - padY, n.y));
      }
    }

    for (const n of simNodes) {
      n.x = Math.max(padX, Math.min(graphWidth - padX, n.x));
      n.y = Math.max(padY, Math.min(graphHeight - padY, n.y));
    }

    return { nodes: simNodes, ringRadius };
  }, [activeCharacters, graphWidth, graphHeight, centerX, centerY]);

  const { nodes, ringRadius } = layoutGeometry;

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
              (ev.actor_id === dst.id && ev.target_id === src.id)),
        );

        const hasDebt = activeDebts.some(
          (d) =>
            (d.creditor_id === src.id && d.debtor_id === dst.id) ||
            (d.creditor_id === dst.id && d.debtor_id === src.id),
        );

        const tone = classifyEdgeTone(trust);
        const { pathD, labelX, labelY } = buildQuadraticEdgeGeometry(
          src.x,
          src.y,
          dst.x,
          dst.y,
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
      if (
        selectedNodeId &&
        (edge.sourceId === selectedNodeId || edge.targetId === selectedNodeId)
      ) {
        return true;
      }
      if (
        hoveredNodeId &&
        (edge.sourceId === hoveredNodeId || edge.targetId === hoveredNodeId)
      ) {
        return true;
      }
      if (hideNeutralEdges && edge.tone === 'neutral' && !edge.hasIncident && !edge.hasActiveDebt) {
        return false;
      }
      return true;
    });
  }, [edges, hideNeutralEdges, selectedNodeId, selectedPair, hoveredNodeId]);

  const activeFocusNodeId = hoveredNodeId ?? selectedNodeId;
  const hasAnyFocus =
    activeFocusNodeId !== null || hoveredEdge !== null || selectedPair !== null;

  const focusedNodeIds = useMemo(() => {
    const set = new Set<string>();
    if (hoveredNodeId !== null) {
      set.add(hoveredNodeId);
      for (const edge of visibleEdges) {
        if (edge.sourceId === hoveredNodeId) set.add(edge.targetId);
        if (edge.targetId === hoveredNodeId) set.add(edge.sourceId);
      }
      return set;
    }
    if (hoveredEdge !== null) {
      set.add(hoveredEdge.sourceId);
      set.add(hoveredEdge.targetId);
      return set;
    }
    if (selectedPair !== null) {
      set.add(selectedPair.aId);
      set.add(selectedPair.bId);
      return set;
    }
    if (selectedNodeId !== null) {
      set.add(selectedNodeId);
      for (const edge of visibleEdges) {
        if (edge.sourceId === selectedNodeId) set.add(edge.targetId);
        if (edge.targetId === selectedNodeId) set.add(edge.sourceId);
      }
      return set;
    }
    return set;
  }, [hoveredNodeId, hoveredEdge, selectedPair, selectedNodeId, visibleEdges]);

  const focusPair: SelectedPair | null = useMemo(() => {
    if (selectedPair) return selectedPair;
    if (hoveredEdge) return { aId: hoveredEdge.sourceId, bId: hoveredEdge.targetId };
    return null;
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
        (d.creditor_id === charB.id && d.debtor_id === charA.id),
    );

    const interactions = allPairEvents
      .filter(
        (ev) =>
          (ev.actor_id === charA.id && ev.target_id === charB.id) ||
          (ev.actor_id === charB.id && ev.target_id === charA.id),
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
      .sort(
        (a, b) =>
          Math.abs(b.outgoing) + Math.abs(b.incoming) - (Math.abs(a.outgoing) + Math.abs(a.incoming)),
      );
  }, [selectedNodeId, latestTurn, activeCharacters]);

  const focusedEdgesForLabels = useMemo(() => {
    if (!hasAnyFocus) return [];
    return visibleEdges.filter((edge) =>
      checkEdgeFocused(edge, hoveredNodeId, hoveredEdge, selectedPair, selectedNodeId),
    );
  }, [hasAnyFocus, visibleEdges, hoveredNodeId, hoveredEdge, selectedPair, selectedNodeId]);

  const hoveredNodeCard = useMemo(() => {
    if (!hoveredNodeId) return null;
    const node = nodes.find((n) => n.id === hoveredNodeId);
    if (!node) return null;

    const char = node.char;
    const agentState = latestTurn?.world_state.agents[char.id] ?? null;
    const districtId = agentState?.district ?? char.home_district;
    const districtName = districtNameById.get(districtId) ?? districtId;
    const zlotys = agentState?.zlotys ?? char.initial_zlotys;
    const rations = agentState?.rations ?? char.initial_rations;

    const charDebts = activeDebts.filter(
      (d) => d.debtor_id === char.id || d.creditor_id === char.id,
    );
    const owedTotal = charDebts
      .filter((d) => d.debtor_id === char.id)
      .reduce((acc, d) => acc + d.amount, 0);
    const creditTotal = charDebts
      .filter((d) => d.creditor_id === char.id)
      .reduce((acc, d) => acc + d.amount, 0);

    const trustMatrix = latestTurn?.world_state.trust_matrix ?? {};
    const trustRow = trustMatrix[char.id] ?? {};
    const otherIds = activeCharacters.filter((c) => c.id !== char.id).map((c) => c.id);

    let bestAlly: { name: string; score: number } | null = null;
    let worstRival: { name: string; score: number } | null = null;
    for (const otherId of otherIds) {
      const score = trustRow[otherId] ?? 0;
      const otherName = charById.get(otherId)?.short_name ?? otherId;
      if (!bestAlly || score > bestAlly.score) {
        bestAlly = { name: otherName, score };
      }
      if (!worstRival || score < worstRival.score) {
        worstRival = { name: otherName, score };
      }
    }

    const live = liveDecisions.find((d) => d.actor_id === char.id);
    const latestCharEvent = latestTurn?.events
      .filter((ev) => ev.event_kind === 'decision' && ev.actor_id === char.id)
      .slice(-1)[0];
    const excerpt =
      live?.decision.monologue ||
      latestCharEvent?.monologue ||
      latestCharEvent?.resolution_text ||
      (agentState?.last_action ? `Última acción: ${agentState.last_action}` : null) ||
      char.quote;

    const cardWidth = Math.min(276, Math.max(220, graphWidth - 24));
    const cardHeight = 228;
    const rightBound = isDrawerOpen
      ? Math.max(cardWidth + 24, graphWidth - 372)
      : graphWidth - 12;

    const preferLeft = node.x > rightBound * 0.54;
    let left = preferLeft
      ? node.x - NODE_RADIUS - 16 - cardWidth
      : node.x + NODE_RADIUS + 16;

    left = Math.max(12, Math.min(rightBound - cardWidth, left));

    const overlapsNodeX =
      left < node.x + NODE_RADIUS + 10 && left + cardWidth > node.x - NODE_RADIUS - 10;

    let top = node.y - cardHeight / 2;
    if (overlapsNodeX) {
      top =
        node.y < graphHeight / 2
          ? node.y + NODE_RADIUS + 34
          : node.y - NODE_RADIUS - 18 - cardHeight;
    }
    top = Math.max(12, Math.min(graphHeight - cardHeight - 12, top));

    return {
      char,
      agentState,
      districtName,
      zlotys,
      rations,
      owedTotal,
      creditTotal,
      bestAlly,
      worstRival,
      excerpt,
      left,
      top,
      cardWidth,
    };
  }, [
    hoveredNodeId,
    nodes,
    latestTurn,
    districtNameById,
    activeDebts,
    activeCharacters,
    charById,
    liveDecisions,
    graphWidth,
    graphHeight,
    isDrawerOpen,
  ]);

  const handleSelectNode = (nodeId: string) => {
    playPaperRustle();
    if (selectedNodeId && selectedNodeId !== nodeId) {
      setSelectedPair({ aId: selectedNodeId, bId: nodeId });
      setSelectedNodeId(null);
    } else {
      setSelectedNodeId(nodeId);
      setSelectedPair(null);
    }
    setIsDrawerOpen(true);
  };

  const handleSelectEdge = (edge: DirectedEdge) => {
    playPaperRustle();
    setSelectedPair({ aId: edge.sourceId, bId: edge.targetId });
    setSelectedNodeId(null);
    setIsDrawerOpen(true);
  };

  const handleClearFocus = () => {
    playPaperRustle();
    setSelectedNodeId(null);
    setSelectedPair(null);
    setHoveredEdge(null);
    setHoveredNodeId(null);
  };

  return (
    <div
      data-tour="social-graph"
      className="h-full w-full flex flex-col overflow-hidden bg-[#090d12]"
    >
      {/* Barra superior compacta */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-[#b6a78d]/15 bg-[#0e1218] px-4 py-2">
        <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-amber-200/90">
          <Network className="h-4 w-4 shrink-0 text-[#f0b354]" />
          <span>Grafo Direccional de Confianza y Traición</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setHideNeutralEdges((v) => !v)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded border px-2.5 py-1 font-mono text-[11px] transition',
              hideNeutralEdges
                ? 'border-[#f0b354]/60 bg-[#f0b354]/15 text-amber-200'
                : 'border-slate-700 bg-slate-900/75 text-slate-300 hover:border-slate-500',
            )}
          >
            <Filter className="h-3 w-3" />
            {hideNeutralEdges ? 'Mostrar todas' : 'Ocultar neutras'}
          </button>

          {(selectedNodeId || selectedPair) && (
            <button
              type="button"
              onClick={handleClearFocus}
              className="rounded border border-slate-700 bg-slate-900/75 px-2.5 py-1 font-mono text-[11px] text-slate-300 transition hover:border-[#f0b354]/50 hover:text-amber-200"
            >
              Limpiar foco
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              playPaperRustle();
              setIsDrawerOpen((v) => !v);
            }}
            aria-expanded={isDrawerOpen}
            className={cn(
              'inline-flex items-center gap-1.5 rounded border px-2.5 py-1 font-mono text-[11px] transition',
              isDrawerOpen
                ? 'border-[#c99348]/70 bg-[#c99348]/20 text-amber-100'
                : 'border-[#b6a78d]/30 bg-[#151a22] text-[#e7dcc6] hover:border-[#c99348]/60',
            )}
          >
            <PanelRight className="h-3.5 w-3.5" />
            <span>Detalle bilateral</span>
          </button>
        </div>
      </div>

      {/* Lienzo SVG responsivo + capa de nodos HTML + drawer lateral plegable */}
      <div ref={canvasRef} className="flex-1 min-h-0 relative overflow-hidden">
        {nodes.length === 0 ? (
          <div className="flex h-full items-center justify-center p-8 text-sm text-slate-400">
            Carga o inicia una crónica para trazar la red de lealtades.
          </div>
        ) : (
          <>
            <svg
              viewBox={`0 0 ${graphWidth} ${graphHeight}`}
              className="block h-full w-full select-none"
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
                  <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill={EDGE_PALETTE.positive} />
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
                  <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill={EDGE_PALETTE.amber} />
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
                  <path d="M 0 2 L 8 5 L 0 8 z" fill={EDGE_PALETTE.neutral} />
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
                  <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill={EDGE_PALETTE.hostile} />
                </marker>

                <radialGradient id="graph-bg-glow" cx="50%" cy="50%" r="55%">
                  <stop offset="0%" stopColor="#1b2638" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#090d12" stopOpacity="0" />
                </radialGradient>
              </defs>

              <rect width={graphWidth} height={graphHeight} fill="url(#graph-bg-glow)" />

              {/* Anillo orbital de referencia */}
              <circle
                cx={centerX}
                cy={centerY}
                r={ringRadius}
                fill="none"
                stroke="#1d2636"
                strokeWidth="1"
                strokeDasharray="4 6"
              />

              {/* Aristas Bézier cuadráticas direccionales */}
              <g>
                {visibleEdges.map((edge) => {
                  const focused = checkEdgeFocused(
                    edge,
                    hoveredNodeId,
                    hoveredEdge,
                    selectedPair,
                    selectedNodeId,
                  );
                  const isDirectHovered = hoveredEdge?.id === edge.id;
                  const dimmed = hasAnyFocus && !focused;

                  const strokeColor = EDGE_PALETTE[edge.tone];
                  const markerEnd = `url(#arrow-${edge.tone})`;
                  const baseOpacity = getEdgeBaseOpacity(edge);
                  const finalOpacity = dimmed
                    ? 0.08
                    : isDirectHovered
                      ? 1
                      : focused
                        ? Math.max(0.88, baseOpacity)
                        : baseOpacity;

                  const strokeWidth = getEdgeStrokeWidth(
                    edge.tone,
                    edge.trust,
                    isDirectHovered || focused,
                  );

                  return (
                    <g
                      key={edge.id}
                      onMouseEnter={() => setHoveredEdge(edge)}
                      onMouseLeave={() => setHoveredEdge(null)}
                      onClick={() => handleSelectEdge(edge)}
                      className="cursor-pointer"
                    >
                      {/* Área táctil amplia */}
                      <path d={edge.pathD} fill="none" stroke="transparent" strokeWidth={13} />

                      <path
                        d={edge.pathD}
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth={strokeWidth}
                        strokeOpacity={finalOpacity}
                        strokeDasharray={edge.hasIncident ? '7 5' : undefined}
                        markerEnd={markerEnd}
                      >
                        {edge.hasIncident && (
                          <animate
                            attributeName="stroke-dashoffset"
                            from="24"
                            to="0"
                            dur="1.1s"
                            repeatCount="indefinite"
                          />
                        )}
                      </path>
                    </g>
                  );
                })}
              </g>

              {/* Aros de foco SVG alrededor de nodos seleccionados */}
              <g pointerEvents="none">
                {nodes.map((node) => {
                  const isSelected = selectedNodeId === node.id;
                  const isInPair =
                    selectedPair !== null &&
                    (selectedPair.aId === node.id || selectedPair.bId === node.id);
                  const isHovered = hoveredNodeId === node.id;

                  if (!isSelected && !isInPair && !isHovered) return null;

                  return (
                    <circle
                      key={`halo-${node.id}`}
                      cx={node.x}
                      cy={node.y}
                      r={NODE_RADIUS + 6}
                      fill="none"
                      stroke="#f0b354"
                      strokeWidth="1.6"
                      strokeDasharray="3.5 3"
                    />
                  );
                })}
              </g>

              {/* Etiquetas numéricas en el punto medio de aristas enfocadas */}
              <g pointerEvents="none">
                {focusedEdgesForLabels.map((edge) => {
                  const strokeColor = EDGE_PALETTE[edge.tone];
                  return (
                    <g
                      key={`lbl-${edge.id}`}
                      transform={`translate(${edge.labelX}, ${edge.labelY})`}
                    >
                      <rect
                        x="-19"
                        y="-9"
                        width="38"
                        height="17"
                        rx="4"
                        fill="#090d12"
                        fillOpacity="0.94"
                        stroke={strokeColor}
                        strokeWidth="1"
                      />
                      <text
                        x="0"
                        y="3"
                        textAnchor="middle"
                        fill="#f4efe6"
                        fontSize="10"
                        fontFamily="monospace"
                        fontWeight="600"
                      >
                        {formatTrustSigned(edge.trust)}
                      </text>
                    </g>
                  );
                })}
              </g>
            </svg>

            {/* Capa HTML 1:1 en píxeles para nodos con CharacterEmblem */}
            <div className="pointer-events-none absolute inset-0">
              {nodes.map((node) => {
                const isSelected = selectedNodeId === node.id;
                const isInPair =
                  selectedPair !== null &&
                  (selectedPair.aId === node.id || selectedPair.bId === node.id);
                const isHovered = hoveredNodeId === node.id;
                const isConnected = focusedNodeIds.has(node.id);
                const dimmed = hasAnyFocus && !isConnected;
                const agentState = latestTurn?.world_state.agents[node.id];
                const ringColor =
                  isSelected || isInPair || isHovered
                    ? '#f0b354'
                    : node.char.accent_color || '#c99348';
                const fallbackCode = getCharacterCode(node.char.short_name);

                return (
                  <button
                    key={node.id}
                    type="button"
                    data-character-code={fallbackCode}
                    onMouseEnter={() => setHoveredNodeId(node.id)}
                    onMouseLeave={() => setHoveredNodeId(null)}
                    onClick={() => handleSelectNode(node.id)}
                    aria-label={`Inspeccionar a ${node.char.name}`}
                    style={{
                      left: `${node.x}px`,
                      top: `${node.y}px`,
                      transform: 'translate(-50%, -50%)',
                    }}
                    className={cn(
                      'pointer-events-auto absolute flex h-[46px] w-[46px] cursor-pointer items-center justify-center rounded-full transition-opacity duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f0b354]',
                      dimmed ? 'opacity-30 hover:opacity-95' : 'opacity-100',
                    )}
                  >
                    <span
                      className="flex h-[46px] w-[46px] items-center justify-center rounded-full bg-[#101620] shadow-[0_6px_18px_rgba(0,0,0,0.65)] transition-transform duration-150 hover:scale-105"
                      style={{
                        border: `${isSelected || isInPair ? 2.5 : 1.75}px solid ${ringColor}`,
                      }}
                    >
                      <CharacterEmblem
                        characterId={node.char.id}
                        isChaos={node.char.is_chaos}
                        size={34}
                        className={node.char.is_chaos ? undefined : 'rounded-full border-0 bg-transparent'}
                      />
                    </span>

                    {agentState?.secret_revealed && (
                      <span
                        title="Secreto revelado"
                        className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-[1.5px] border-[#090d12] bg-[#e0524d] shadow"
                      />
                    )}

                    <span
                      className={cn(
                        'pointer-events-none absolute left-1/2 top-full mt-1.5 -translate-x-1/2 whitespace-nowrap rounded border px-1.5 py-0.5 font-mono text-[10.5px] leading-none shadow-md',
                        isSelected || isInPair || isHovered
                          ? 'border-[#f0b354]/60 bg-[#090d12]/95 text-[#f7e3bd]'
                          : 'border-slate-800/90 bg-[#090d12]/90 text-slate-200',
                      )}
                    >
                      {node.char.short_name}
                    </span>
                  </button>
                );
              })}
            </div>
            {/* Tarjeta flotante rápida al pasar el cursor por un nodo */}
            <AnimatePresence>
              {hoveredNodeCard && (
                <motion.div
                  key={`graph-hover-${hoveredNodeCard.char.id}`}
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.14 }}
                  style={{
                    left: `${hoveredNodeCard.left}px`,
                    top: `${hoveredNodeCard.top}px`,
                    width: `${hoveredNodeCard.cardWidth}px`,
                  }}
                  className="pointer-events-none absolute z-30 rounded-md border border-[#c99348]/45 bg-[#0e1218]/96 p-3 text-left shadow-[0_18px_42px_rgba(0,0,0,0.85)] backdrop-blur-md"
                >
                  <div className="flex items-start justify-between gap-2 border-b border-[#b6a78d]/15 pb-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <CharacterEmblem
                        characterId={hoveredNodeCard.char.id}
                        isChaos={hoveredNodeCard.char.is_chaos}
                        size={28}
                      />
                      <div className="min-w-0">
                        <div className="truncate font-serif text-sm font-semibold text-[#f3e6cf]">
                          {hoveredNodeCard.char.name}
                        </div>
                        <div className="truncate text-[11px] text-[#b6a78d]">
                          {hoveredNodeCard.char.role}
                        </div>
                      </div>
                    </div>
                    <span className="shrink-0 rounded border border-[#b6a78d]/25 bg-[#171b23] px-1.5 py-0.5 font-mono text-[9.5px] text-[#d8cbb4]">
                      {hoveredNodeCard.districtName}
                    </span>
                  </div>

                  <div className="mt-1.5 truncate font-mono text-[10px] text-[#c99348]">
                    {hoveredNodeCard.char.ethical_doctrine}
                  </div>

                  <div className="mt-2 grid grid-cols-3 gap-1.5 font-mono text-[10.5px]">
                    <div className="rounded border border-[#b6a78d]/15 bg-[#131821] px-1.5 py-1">
                      <div className="flex items-center gap-1 text-[9px] uppercase text-[#b6a78d]/75">
                        <Coins className="h-2.5 w-2.5 text-[#c99348]" />
                        Złotys
                      </div>
                      <div className="font-semibold tabular-nums text-[#f2dfb7]">
                        {hoveredNodeCard.zlotys} zł
                      </div>
                    </div>
                    <div className="rounded border border-[#b6a78d]/15 bg-[#131821] px-1.5 py-1">
                      <div className="flex items-center gap-1 text-[9px] uppercase text-[#b6a78d]/75">
                        <Wheat className="h-2.5 w-2.5 text-emerald-400" />
                        Pan
                      </div>
                      <div
                        className={cn(
                          'font-semibold tabular-nums',
                          hoveredNodeCard.rations <= 0 ? 'text-rose-300' : 'text-emerald-200',
                        )}
                      >
                        {hoveredNodeCard.rations} rac.
                      </div>
                    </div>
                    <div className="rounded border border-[#b6a78d]/15 bg-[#131821] px-1.5 py-1">
                      <div className="flex items-center gap-1 text-[9px] uppercase text-[#b6a78d]/75">
                        <Landmark className="h-2.5 w-2.5 text-amber-300" />
                        Deuda
                      </div>
                      <div className="font-semibold tabular-nums text-amber-200">
                        {hoveredNodeCard.owedTotal > 0
                          ? `${hoveredNodeCard.owedTotal} zł`
                          : hoveredNodeCard.creditTotal > 0
                            ? `+${hoveredNodeCard.creditTotal} zł`
                            : '0 zł'}
                      </div>
                    </div>
                  </div>

                  <div className="mt-2 flex items-center justify-between gap-2 font-mono text-[10px]">
                    <span className="text-[#b6a78d]/80">Secreto:</span>
                    {hoveredNodeCard.agentState?.secret_revealed ? (
                      <span className="inline-flex items-center gap-1 rounded border border-rose-400/50 bg-rose-950/60 px-1.5 py-0.5 text-rose-200">
                        <AlertTriangle className="h-2.5 w-2.5" />
                        Expuesto
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded border border-[#b6a78d]/25 bg-[#161a22] px-1.5 py-0.5 text-[#b6a78d]">
                        <Lock className="h-2.5 w-2.5" />
                        Oculto
                      </span>
                    )}
                  </div>

                  {(hoveredNodeCard.bestAlly || hoveredNodeCard.worstRival) && (
                    <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-[#b6a78d]/12 pt-1.5 font-mono text-[9.5px]">
                      {hoveredNodeCard.bestAlly && (
                        <span className="truncate text-emerald-300">
                          Aliado: {hoveredNodeCard.bestAlly.name} (
                          {formatTrustSigned(hoveredNodeCard.bestAlly.score)})
                        </span>
                      )}
                      {hoveredNodeCard.worstRival && (
                        <span className="truncate text-rose-300">
                          Rival: {hoveredNodeCard.worstRival.name} (
                          {formatTrustSigned(hoveredNodeCard.worstRival.score)})
                        </span>
                      )}
                    </div>
                  )}

                  {hoveredNodeCard.excerpt && (
                    <p className="mt-2 line-clamp-2 border-l-2 border-[#c99348]/45 pl-2 font-serif text-[12px] italic leading-snug text-[#d9ceb8]">
                      «{hoveredNodeCard.excerpt}»
                    </p>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </>
        )}

        {/* Drawer lateral plegable derecho dentro del escenario del grafo */}
        <AnimatePresence>
          {isDrawerOpen && (
            <motion.aside
              initial={{ x: '100%', opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: '100%', opacity: 0 }}
              transition={{ type: 'spring', stiffness: 340, damping: 32 }}
              className="absolute inset-y-0 right-0 z-20 flex w-[min(360px,92vw)] flex-col border-l border-[#b6a78d]/20 bg-[#0e131b]/95 shadow-2xl backdrop-blur-md"
              aria-label="Detalle bilateral de lealtades"
            >
              <div className="shrink-0 flex items-center justify-between border-b border-slate-800/90 px-4 py-3">
                <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-[#f0b354]">
                  <ArrowLeftRight className="h-4 w-4" />
                  <span>Detalle bilateral</span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsDrawerOpen(false)}
                  aria-label="Cerrar detalle bilateral"
                  className="rounded border border-slate-800 bg-[#090d12] p-1 text-slate-400 transition hover:border-slate-600 hover:text-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4">
                {pairDetails ? (
                  <div className="flex flex-col gap-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                        Asimetría A ↔ B
                      </span>
                      <span
                        className={cn(
                          'rounded border px-2 py-0.5 font-mono text-[10px] uppercase',
                          pairDetails.summary.colorClass,
                        )}
                      >
                        {pairDetails.summary.label}
                      </span>
                    </div>

                    {/* Tarjetas A -> B y B -> A */}
                    <div className="grid grid-cols-1 gap-2.5">
                      <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0a0e15] p-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <CharacterEmblem
                            characterId={pairDetails.charA.id}
                            isChaos={pairDetails.charA.is_chaos}
                            size={30}
                          />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-medium text-slate-100">
                              {pairDetails.charA.short_name} → {pairDetails.charB.short_name}
                            </div>
                            <div className="text-[11px] text-slate-400">Confianza emitida</div>
                          </div>
                        </div>
                        <span
                          className={cn(
                            'font-mono text-base font-semibold',
                            pairDetails.trustAB >= 20
                              ? 'text-[#34d399]'
                              : pairDetails.trustAB <= -20
                                ? 'text-[#e0524d]'
                                : 'text-slate-300',
                          )}
                        >
                          {formatTrustSigned(pairDetails.trustAB)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0a0e15] p-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <CharacterEmblem
                            characterId={pairDetails.charB.id}
                            isChaos={pairDetails.charB.is_chaos}
                            size={30}
                          />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-medium text-slate-100">
                              {pairDetails.charB.short_name} → {pairDetails.charA.short_name}
                            </div>
                            <div className="text-[11px] text-slate-400">Confianza recíproca</div>
                          </div>
                        </div>
                        <span
                          className={cn(
                            'font-mono text-base font-semibold',
                            pairDetails.trustBA >= 20
                              ? 'text-[#34d399]'
                              : pairDetails.trustBA <= -20
                                ? 'text-[#e0524d]'
                                : 'text-slate-300',
                          )}
                        >
                          {formatTrustSigned(pairDetails.trustBA)}
                        </span>
                      </div>
                    </div>

                    {/* Botones de expediente */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setInspectedCharacter(pairDetails.charA.id)}
                        className="inline-flex items-center justify-center gap-1.5 rounded border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 font-mono text-[10.5px] text-amber-200 transition hover:bg-amber-500/20"
                      >
                        <ScrollText className="h-3 w-3 shrink-0" />
                        <span className="truncate">{pairDetails.charA.short_name}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setInspectedCharacter(pairDetails.charB.id)}
                        className="inline-flex items-center justify-center gap-1.5 rounded border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 font-mono text-[10.5px] text-amber-200 transition hover:bg-amber-500/20"
                      >
                        <ScrollText className="h-3 w-3 shrink-0" />
                        <span className="truncate">{pairDetails.charB.short_name}</span>
                      </button>
                    </div>

                    {/* Deudas activas */}
                    <div>
                      <div className="mb-2 flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-slate-400">
                        <Coins className="h-3.5 w-3.5 text-[#f0b354]" />
                        <span>Deudas activas ({pairDetails.debts.length})</span>
                      </div>
                      {pairDetails.debts.length === 0 ? (
                        <p className="rounded-lg border border-dashed border-slate-800 p-2.5 text-xs text-slate-400">
                          Sin pagarés pendientes entre ambos.
                        </p>
                      ) : (
                        <div className="flex flex-col gap-1.5">
                          {pairDetails.debts.map((debt) => {
                            const creditor =
                              charById.get(debt.creditor_id)?.short_name ?? debt.creditor_id;
                            const debtor =
                              charById.get(debt.debtor_id)?.short_name ?? debt.debtor_id;
                            return (
                              <div
                                key={debt.id}
                                className="flex items-center justify-between rounded border border-amber-500/30 bg-amber-950/20 px-2.5 py-1.5 text-xs"
                              >
                                <span className="text-slate-200">
                                  {debtor} debe a {creditor}
                                </span>
                                <span className="font-mono text-[#f0b354]">
                                  {debt.amount} zł{' '}
                                  {debt.defaulted ? '(Mora)' : `(T${debt.due_turn})`}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Últimas acciones cruzadas */}
                    <div>
                      <div className="mb-2 flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-slate-400">
                        <GitCompare className="h-3.5 w-3.5 text-sky-400" />
                        <span>Últimas acciones cruzadas</span>
                      </div>
                      {pairDetails.interactions.length === 0 ? (
                        <p className="rounded-lg border border-dashed border-slate-800 p-2.5 text-xs text-slate-400">
                          Aún no registran acciones directas entre sí.
                        </p>
                      ) : (
                        <div className="flex flex-col gap-1.5">
                          {pairDetails.interactions.map((ev, idx) => {
                            const actorName =
                              (ev.actor_id && charById.get(ev.actor_id)?.short_name) ||
                              ev.actor_id;
                            return (
                              <div
                                key={ev.id ?? `${ev.turn_number}-${idx}`}
                                className="rounded border border-slate-800 bg-[#0a0e15] p-2 text-xs"
                              >
                                <div className="flex items-center justify-between font-mono text-[10px] text-slate-400">
                                  <span>
                                    T{ev.turn_number} · {actorName} ·{' '}
                                    <span className="text-[#f0b354]">{ev.action_type}</span>
                                  </span>
                                  <span
                                    className={
                                      ev.trust_delta >= 0 ? 'text-[#34d399]' : 'text-[#e0524d]'
                                    }
                                  >
                                    {formatTrustSigned(ev.trust_delta)}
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
                  (() => {
                    const focusChar = charById.get(selectedNodeId)!;
                    return (
                      <div className="flex flex-col gap-4">
                        <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <CharacterEmblem
                              characterId={focusChar.id}
                              isChaos={focusChar.is_chaos}
                              size={38}
                            />
                            <div className="min-w-0">
                              <h3 className="truncate font-serif text-lg font-semibold text-amber-100">
                                {focusChar.name}
                              </h3>
                              <p className="truncate text-xs text-slate-400">
                                {focusChar.ethical_doctrine}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setInspectedCharacter(focusChar.id)}
                            className="inline-flex shrink-0 items-center gap-1 rounded border border-amber-500/40 px-2 py-1 font-mono text-[10px] text-amber-200 transition hover:bg-amber-500/15"
                          >
                            <ScrollText className="h-3 w-3" />
                            <span>Expediente</span>
                          </button>
                        </div>

                        <p className="text-xs text-slate-400">
                          Selecciona un segundo nodo en el grafo o pulsa una fila para inspeccionar
                          el par asimétrico <code className="text-[#f0b354]">A → B</code> vs{' '}
                          <code className="text-[#f0b354]">B → A</code>.
                        </p>

                        <div className="flex flex-col gap-1.5">
                          {selectedNodeConnections.map(({ other, outgoing, incoming }) => (
                            <button
                              key={other.id}
                              type="button"
                              onClick={() => {
                                playPaperRustle();
                                setSelectedPair({ aId: focusChar.id, bId: other.id });
                                setSelectedNodeId(null);
                              }}
                              className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0a0e15] px-2.5 py-2 text-left text-xs transition hover:border-amber-500/45"
                            >
                              <div className="flex min-w-0 items-center gap-2">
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
                                      ? 'text-[#34d399]'
                                      : outgoing <= -20
                                        ? 'text-[#e0524d]'
                                        : 'text-slate-400'
                                  }
                                >
                                  →{formatTrustSigned(outgoing)}
                                </span>
                                <span className="text-slate-600">/</span>
                                <span
                                  className={
                                    incoming >= 20
                                      ? 'text-[#34d399]'
                                      : incoming <= -20
                                        ? 'text-[#e0524d]'
                                        : 'text-slate-400'
                                  }
                                >
                                  ←{formatTrustSigned(incoming)}
                                </span>
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
                    <div className="rounded-full border border-slate-800 bg-[#0a0e15] p-3 text-[#f0b354]">
                      <Eye className="h-6 w-6" />
                    </div>
                    <div>
                      <h3 className="font-serif text-lg text-amber-100">Inspector de Lealtades</h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-400">
                        Haz clic sobre cualquier nodo o curva Bézier para inspeccionar la confianza
                        asimétrica <code className="text-[#f0b354]">A → B</code> vs{' '}
                        <code className="text-[#f0b354]">B → A</code>, deudas activas y delaciones.
                      </p>
                    </div>
                    <div className="mt-2 flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0a0e15] px-3 py-2 text-[11px] text-slate-400">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#f0b354]" />
                      <span>Cada par posee dos curvas opuestas: A → B y B → A.</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="shrink-0 border-t border-slate-800/80 px-4 py-2.5 font-mono text-[10px] text-slate-400">
                Clic en dos nodos seguidos o en una arista fija la relación bilateral.
              </div>
            </motion.aside>
          )}
        </AnimatePresence>
      </div>

      {/* Leyenda fija inferior FUERA del lienzo SVG */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t border-[#b6a78d]/15 bg-[#0e1218] px-4 py-2 font-mono text-[10.5px] text-slate-300">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded bg-[#34d399]" />
            <span>Confianza alta (≥45)</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded bg-[#f0b354]" />
            <span>Confianza (≥20)</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded bg-[#7b8fa8]" />
            <span>Neutra</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded bg-[#e0524d]" />
            <span>Hostilidad (≤-20)</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 border-t-2 border-dashed border-[#e0524d]" />
            <span>Rumor / delación reciente</span>
          </span>
        </div>

        <span className="text-[10px] text-slate-400">
          Pasa el ratón o haz clic en un nodo/arista para aislar sus vínculos
        </span>
      </div>
    </div>
  );
}
