import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, Compass, Flame } from 'lucide-react';

import { cn } from '../../lib/cn';
import { useLedgerStore } from '../../store/useLedgerStore';
import type { AgentState, CharacterDef, DistrictDef, DistrictId } from '../../types/api';
import { CharacterEmblem } from '../emblems/CharacterEmblem';

interface Point2D {
  x: number;
  y: number;
}

const VIEWBOX_WIDTH = 1160;
const VIEWBOX_HEIGHT = 660;
const VIEWBOX_RATIO = VIEWBOX_WIDTH / VIEWBOX_HEIGHT;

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
      'Columnatas neoclásicas donde se redactan edictos, salvoconductos y legajos reservados.',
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
      'Templo gótico de bóvedas oscuras donde se reparten vigilias, caridad y confesiones.',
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
      'Buhardillas heladas iluminadas por quinqués donde circulan manuscritos y panfletos.',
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
      'Sótano abovedado de terciopelo gastado, coñac turbio y apuestas sobre el colapso urbano.',
    x: 945,
    y: 465,
    flavor_tag: 'Lujuria, juego y olvido',
    is_chaos_landmark: true,
  },
];

// Proyección táctica limpia sobre lienzo 1160x660 (4 distritos al norte del Vístula, 3 al sur)
const CANONICAL_TACTICAL_POSITIONS: Record<DistrictId, Point2D> = {
  stocznia: { x: 165, y: 165 },
  ratusz: { x: 445, y: 130 },
  rynek: { x: 730, y: 165 },
  kosciol: { x: 985, y: 145 },
  kamienice: { x: 235, y: 480 },
  poddasze: { x: 580, y: 505 },
  cisne_negro: { x: 945, y: 465 },
};

const BRIDGES = [
  { x: 295, y: 317, rot: 4, name: 'Most Żelazny' },
  { x: 580, y: 310, rot: -7, name: 'Most Kierbedzia' },
  { x: 865, y: 316, rot: 5, name: 'Most Poniatowskiego' },
] as const;

const GASLIGHT_LAMPS: Point2D[] = [
  { x: 295, y: 266 },
  { x: 295, y: 368 },
  { x: 580, y: 258 },
  { x: 580, y: 362 },
  { x: 865, y: 265 },
  { x: 865, y: 368 },
  { x: 165, y: 215 },
  { x: 445, y: 182 },
  { x: 730, y: 214 },
  { x: 985, y: 196 },
  { x: 235, y: 426 },
  { x: 580, y: 452 },
  { x: 945, y: 414 },
];

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function resolveDistrictPositions(districts: DistrictDef[]): Record<DistrictId, Point2D> {
  const result: Record<DistrictId, Point2D> = {
    ...CANONICAL_TACTICAL_POSITIONS,
  };

  for (const d of districts) {
    if (d.id in CANONICAL_TACTICAL_POSITIONS) {
      result[d.id] = CANONICAL_TACTICAL_POSITIONS[d.id];
      continue;
    }

    const projectedX = clamp((d.x / 1000) * VIEWBOX_WIDTH, 125, 1035);
    const rawY = clamp((d.y / 620) * VIEWBOX_HEIGHT, 105, 545);
    const safeY = rawY >= 255 && rawY <= 390 ? (rawY < 322 ? 235 : 415) : rawY;
    result[d.id] = { x: projectedX, y: safeY };
  }

  return result;
}

function getCollisionFreeOffsets(count: number): Point2D[] {
  switch (count) {
    case 0:
      return [];
    case 1:
      return [{ x: 94, y: -14 }];
    case 2:
      return [
        { x: -96, y: -14 },
        { x: 96, y: -14 },
      ];
    case 3:
      return [
        { x: 0, y: -76 },
        { x: -98, y: -14 },
        { x: 98, y: -14 },
      ];
    case 4:
      return [
        { x: -74, y: -68 },
        { x: 74, y: -68 },
        { x: -102, y: -8 },
        { x: 102, y: -8 },
      ];
    case 5:
      return [
        { x: 0, y: -78 },
        { x: -82, y: -58 },
        { x: 82, y: -58 },
        { x: -106, y: 12 },
        { x: 106, y: 12 },
      ];
    case 6:
      return [
        { x: -76, y: -68 },
        { x: 76, y: -68 },
        { x: -106, y: -10 },
        { x: 106, y: -10 },
        { x: -104, y: 46 },
        { x: 104, y: 46 },
      ];
    case 7:
      return [
        { x: 0, y: -78 },
        { x: -78, y: -64 },
        { x: 78, y: -64 },
        { x: -106, y: -8 },
        { x: 106, y: -8 },
        { x: -104, y: 48 },
        { x: 104, y: 48 },
      ];
    case 8:
      return [
        { x: 0, y: -78 },
        { x: -78, y: -64 },
        { x: 78, y: -64 },
        { x: -106, y: -8 },
        { x: 106, y: -8 },
        { x: -104, y: 48 },
        { x: 104, y: 48 },
        { x: 0, y: 86 },
      ];
    default: {
      const base: Point2D[] = [
        { x: 0, y: -78 },
        { x: -78, y: -64 },
        { x: 78, y: -64 },
        { x: -106, y: -8 },
        { x: 106, y: -8 },
        { x: -104, y: 48 },
        { x: 104, y: 48 },
        { x: -72, y: 84 },
        { x: 72, y: 84 },
      ];
      const extraCount = count - base.length;
      for (let i = 0; i < extraCount; i += 1) {
        const angle = -Math.PI + ((i + 0.5) / Math.max(extraCount, 1)) * Math.PI * 2;
        const rx = 148;
        const ry = 104;
        base.push({
          x: Math.cos(angle) * rx,
          y: Math.sin(angle) * ry,
        });
      }
      return base;
    }
  }
}

function DistrictSilhouette({
  id,
  selected,
  isChaos,
}: {
  id: DistrictId;
  selected: boolean;
  isChaos: boolean;
}) {
  const fill = isChaos ? '#1e1418' : '#151b24';
  const stroke = selected
    ? isChaos
      ? '#e26a63'
      : '#e7b463'
    : isChaos
      ? '#8b3b39'
      : '#5b6c82';
  const windowFill = isChaos ? '#d4554f' : '#e7b463';

  switch (id) {
    case 'stocznia':
      return (
        <g>
          <path
            d="M-38,16 L-38,-10 L-23,-19 L-8,-10 L-8,16 Z M-4,16 L-4,-7 L25,-7 L25,16 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={1.6}
          />
          <path
            d="M8,-7 L23,-34 L40,-23 M23,-34 L23,-8"
            fill="none"
            stroke={stroke}
            strokeWidth={1.7}
          />
          <rect x="-28" y="-4" width="6" height="7" fill={windowFill} opacity={0.78} />
          <rect x="-19" y="-4" width="6" height="7" fill={windowFill} opacity={0.55} />
          <rect x="6" y="2" width="11" height="6" fill={windowFill} opacity={0.68} />
        </g>
      );
    case 'ratusz':
      return (
        <g>
          <path
            d="M-35,16 L-35,-5 L-11,-5 L-11,-27 L0,-40 L11,-27 L11,-5 L35,-5 L35,16 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={1.6}
          />
          <line x1="0" y1="-40" x2="0" y2="-48" stroke={stroke} strokeWidth={1.4} />
          <circle cx="0" cy="-17" r="4.8" fill={windowFill} opacity={0.85} />
          <rect x="-27" y="2" width="5" height="9" fill={windowFill} opacity={0.62} />
          <rect x="22" y="2" width="5" height="9" fill={windowFill} opacity={0.62} />
        </g>
      );
    case 'rynek':
      return (
        <g>
          <path
            d="M-39,16 L-39,-6 L-24,-19 L-10,-6 L-10,-15 L4,-25 L18,-15 L18,-4 L37,-11 L37,16 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={1.6}
          />
          <rect x="-29" y="3" width="6" height="8" fill={windowFill} opacity={0.72} />
          <rect x="-2" y="-5" width="7" height="8" fill={windowFill} opacity={0.88} />
          <rect x="24" y="2" width="6" height="8" fill={windowFill} opacity={0.64} />
        </g>
      );
    case 'kosciol':
      return (
        <g>
          <path
            d="M-29,16 L-29,-9 L-18,-40 L-8,-9 L8,-9 L18,-35 L29,-9 L29,16 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={1.6}
          />
          <line x1="-18" y1="-40" x2="-18" y2="-47" stroke={stroke} strokeWidth={1.4} />
          <line x1="-22" y1="-43" x2="-14" y2="-43" stroke={stroke} strokeWidth={1.4} />
          <circle cx="0" cy="1" r="5" fill={windowFill} opacity={0.82} />
        </g>
      );
    case 'kamienice':
      return (
        <g>
          <path
            d="M-37,16 L-37,-14 L-24,-22 L-12,-14 L-12,16 Z M-12,16 L-12,-18 L0,-26 L12,-18 L12,16 Z M12,16 L12,-12 L24,-20 L37,-12 L37,16 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={1.6}
          />
          <rect x="-29" y="-4" width="5" height="6" fill={windowFill} opacity={0.72} />
          <rect x="-3" y="-8" width="6" height="7" fill={windowFill} opacity={0.82} />
          <rect x="21" y="-2" width="5" height="6" fill={windowFill} opacity={0.55} />
        </g>
      );
    case 'poddasze':
      return (
        <g>
          <path
            d="M-35,16 L-30,-6 L-16,-25 L16,-25 L30,-6 L35,16 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={1.6}
          />
          <path
            d="M-12,-25 L-8,-33 L-2,-25 M6,-25 L10,-32 L16,-25"
            fill="none"
            stroke={stroke}
            strokeWidth={1.3}
          />
          <rect x="-14" y="-12" width="10" height="8" fill={windowFill} opacity={0.85} />
          <rect x="6" y="-10" width="9" height="7" fill={windowFill} opacity={0.68} />
        </g>
      );
    case 'cisne_negro':
      return (
        <g>
          <path
            d="M-35,16 L-35,-8 L-14,-21 L10,-16 L33,-24 L33,16 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={1.6}
          />
          <path d="M-24,-6 Q0,4 24,-6" fill="none" stroke="#d4554f" strokeWidth={2} />
          <circle cx="0" cy="-26" r="6" fill="none" stroke="#d4554f" strokeWidth={1.4} />
          <rect x="-18" y="3" width="8" height="8" fill={windowFill} opacity={0.86} />
          <rect x="10" y="3" width="8" height="8" fill={windowFill} opacity={0.86} />
        </g>
      );
  }
}

export function DistrictMap() {
  const districts = useLedgerStore((s) => s.districts);
  const characters = useLedgerStore((s) => s.characters);
  const activeTimeline = useLedgerStore((s) => s.activeTimeline);
  const thinkingAgents = useLedgerStore((s) => s.thinkingAgents);
  const selectedDistrictId = useLedgerStore((s) => s.selectedDistrictId);
  const selectedCharacterId = useLedgerStore((s) => s.selectedCharacterId);
  const setSelectedDistrict = useLedgerStore((s) => s.setSelectedDistrict);
  const setSelectedCharacter = useLedgerStore((s) => s.setSelectedCharacter);

  const stageWrapperRef = useRef<HTMLDivElement | null>(null);
  const [stageBox, setStageBox] = useState<{ width: number; height: number } | null>(null);

  useEffect(() => {
    const node = stageWrapperRef.current;
    if (!node) return;

    const updateSize = () => {
      const rect = node.getBoundingClientRect();
      const availW = Math.floor(rect.width);
      const availH = Math.floor(rect.height);
      if (availW <= 40 || availH <= 40) {
        setStageBox(null);
        return;
      }

      if (availW / availH > VIEWBOX_RATIO) {
        const height = availH;
        const width = Math.floor(height * VIEWBOX_RATIO);
        setStageBox({ width, height });
      } else {
        const width = availW;
        const height = Math.floor(width / VIEWBOX_RATIO);
        setStageBox({ width, height });
      }
    };

    updateSize();

    const observer = new ResizeObserver(updateSize);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const effectiveDistricts = useMemo(
    () => (districts.length > 0 ? districts : FALLBACK_DISTRICTS),
    [districts],
  );

  const districtPositions = useMemo(
    () => resolveDistrictPositions(effectiveDistricts),
    [effectiveDistricts],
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

  const tokenPlacements = useMemo(() => {
    const list: Array<{
      char: CharacterDef;
      state: AgentState | null;
      districtId: DistrictId;
      districtCenter: Point2D;
      x: number;
      y: number;
    }> = [];

    (Object.keys(agentsByDistrict) as DistrictId[]).forEach((districtId) => {
      const occupants = agentsByDistrict[districtId];
      const center = districtPositions[districtId];
      const offsets = getCollisionFreeOffsets(occupants.length);

      occupants.forEach((entry, index) => {
        const offset = offsets[index] ?? { x: 0, y: -76 };
        list.push({
          char: entry.char,
          state: entry.state,
          districtId,
          districtCenter: center,
          x: clamp(center.x + offset.x, 58, 1102),
          y: clamp(center.y + offset.y, 48, 605),
        });
      });
    });

    return list;
  }, [agentsByDistrict, districtPositions]);

  return (
    <div
      data-tour="district-map"
      className="flex h-full w-full flex-col overflow-hidden bg-[#090d12]"
    >
      {/* Área del mapa centrada manteniendo proporción exacta 1160x660 */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-2 sm:p-3">
        <div
          ref={stageWrapperRef}
          className="relative flex h-full w-full items-center justify-center"
        >
          <div
            style={
              stageBox
                ? { width: `${stageBox.width}px`, height: `${stageBox.height}px` }
                : undefined
            }
            className="relative aspect-[1160/660] h-auto w-full max-h-full max-w-full select-none overflow-hidden rounded-lg border border-[#b6a78d]/20 bg-[#090d12] shadow-[0_24px_60px_rgba(0,0,0,0.65)]"
          >
            <svg
              viewBox="0 0 1160 660"
              preserveAspectRatio="xMidYMid meet"
              className="block h-full w-full"
              role="img"
              aria-label="Mapa nocturno táctico de los siete distritos del Vístula"
            >
              <defs>
                {/* Textura de grabado antiguo con <feTurbulence> */}
                <filter id="vistula-engraving" x="0%" y="0%" width="100%" height="100%">
                  <feTurbulence
                    type="fractalNoise"
                    baseFrequency="0.65"
                    numOctaves="3"
                    seed="17"
                    result="noise"
                  />
                  <feColorMatrix
                    type="matrix"
                    values="0 0 0 0 0.72  0 0 0 0 0.65  0 0 0 0 0.52  0 0 0 0.055 0"
                    in="noise"
                    result="tintedNoise"
                  />
                  <feComposite in="tintedNoise" in2="SourceGraphic" operator="over" />
                </filter>

                <radialGradient id="amber-gaslight" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#ffcf75" stopOpacity="0.62" />
                  <stop offset="38%" stopColor="#d99b43" stopOpacity="0.2" />
                  <stop offset="100%" stopColor="#d99b43" stopOpacity="0" />
                </radialGradient>

                <linearGradient id="vistula-water" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#0d1a27" />
                  <stop offset="50%" stopColor="#162a3e" />
                  <stop offset="100%" stopColor="#0c1824" />
                </linearGradient>

                <radialGradient id="map-vignette" cx="50%" cy="50%" r="72%">
                  <stop offset="55%" stopColor="#000000" stopOpacity="0" />
                  <stop offset="100%" stopColor="#030508" stopOpacity="0.72" />
                </radialGradient>
              </defs>

              {/* Fondo y retícula cartográfica nocturna */}
              <rect width="1160" height="660" fill="#0b1017" />
              <g opacity="0.13" stroke="#5b6d82" strokeWidth="0.65">
                {[110, 220, 330, 440, 550].map((y) => (
                  <line key={`h-${y}`} x1="0" y1={y} x2="1160" y2={y} strokeDasharray="3 8" />
                ))}
                {[145, 290, 435, 580, 725, 870, 1015].map((x) => (
                  <line key={`v-${x}`} x1={x} y1="0" x2={x} y2="660" strokeDasharray="3 8" />
                ))}
              </g>

              {/* Arterias urbanas norte/sur y ejes hacia los 3 puentes */}
              <g stroke="#222e3f" strokeWidth="2.1" fill="none" opacity="0.9">
                <path d="M95,180 Q305,130 445,142 T730,168 T1055,152" />
                <path d="M125,495 Q385,448 580,505 T945,465 T1085,482" />
                <path d="M165,165 Q240,225 295,270 L295,365 Q265,425 235,480" />
                <path d="M445,130 Q530,205 580,262 L580,358 Q580,432 580,505" />
                <path d="M730,165 Q815,220 865,268 L865,364 Q905,418 945,465" />
                <path d="M985,145 Q935,215 865,268" />
              </g>
              <g stroke="#394a62" strokeWidth="0.9" strokeDasharray="4 6" fill="none" opacity="0.55">
                <path d="M95,180 Q305,130 445,142 T730,168 T1055,152" />
                <path d="M125,495 Q385,448 580,505 T945,465 T1085,482" />
              </g>

              {/* Silueta nocturna del río Vístula y reflejos de agua */}
              <g>
                <path
                  d="M-30,338 C165,284 335,356 550,314 C765,272 955,354 1190,296"
                  fill="none"
                  stroke="#1c3247"
                  strokeWidth="84"
                  strokeLinecap="round"
                  opacity="0.45"
                />
                <path
                  d="M-30,338 C165,284 335,356 550,314 C765,272 955,354 1190,296"
                  fill="none"
                  stroke="url(#vistula-water)"
                  strokeWidth="64"
                  strokeLinecap="round"
                />
                <path
                  d="M-20,327 C170,275 340,346 555,304 C770,263 960,344 1185,287"
                  fill="none"
                  stroke="#4e789c"
                  strokeWidth="1.2"
                  strokeDasharray="18 14"
                  opacity="0.45"
                />
                <path
                  d="M-20,349 C160,295 330,366 545,325 C760,283 950,364 1185,307"
                  fill="none"
                  stroke="#2b4b68"
                  strokeWidth="1.1"
                  strokeDasharray="12 16"
                  opacity="0.6"
                />
                <path
                  d="M355,327 Q435,328 505,317 M650,304 Q725,296 795,306 M935,319 Q1015,324 1095,312"
                  fill="none"
                  stroke="#8bb7d9"
                  strokeWidth="0.9"
                  strokeDasharray="5 9"
                  opacity="0.35"
                />
                <text
                  x="438"
                  y="329"
                  textAnchor="middle"
                  fill="#6e93b5"
                  opacity="0.62"
                  fontSize="11.5"
                  letterSpacing="8"
                  fontFamily="serif"
                  fontStyle="italic"
                >
                  RÍO VÍSTULA
                </text>
              </g>

              {/* Tres puentes de hierro remachado */}
              {BRIDGES.map((bridge) => (
                <g
                  key={bridge.name}
                  transform={`translate(${bridge.x}, ${bridge.y}) rotate(${bridge.rot})`}
                >
                  <rect
                    x="-17"
                    y="-45"
                    width="34"
                    height="90"
                    rx="2"
                    fill="#18202c"
                    stroke="#61738a"
                    strokeWidth="1.7"
                  />
                  <path
                    d="M-17,-45 L17,-23 L-17,0 L17,23 L-17,45 M17,-45 L-17,-23 L17,0 L-17,23 L17,45"
                    fill="none"
                    stroke="#7b90ab"
                    strokeWidth="1.05"
                    opacity="0.78"
                  />
                  <line x1="-17" y1="-45" x2="-17" y2="45" stroke="#c99348" strokeWidth="0.8" opacity="0.45" />
                  <line x1="17" y1="-45" x2="17" y2="45" stroke="#c99348" strokeWidth="0.8" opacity="0.45" />
                  <text
                    x="24"
                    y="4"
                    fill="#8fa3ba"
                    opacity="0.72"
                    fontSize="8.5"
                    fontFamily="monospace"
                    letterSpacing="0.5"
                  >
                    {bridge.name}
                  </text>
                </g>
              ))}

              {/* Faroles de gas ámbar */}
              {GASLIGHT_LAMPS.map((lamp, idx) => (
                <g key={`lamp-${idx}`} pointerEvents="none">
                  <circle cx={lamp.x} cy={lamp.y} r="44" fill="url(#amber-gaslight)" />
                  <circle cx={lamp.x} cy={lamp.y} r="2.3" fill="#ffe29a" opacity="0.92" />
                </g>
              ))}

              {/* Líneas guía entre centro de distrito y fichas */}
              <g pointerEvents="none">
                {tokenPlacements.map((t) => (
                  <line
                    key={`tether-${t.char.id}`}
                    x1={t.districtCenter.x}
                    y1={t.districtCenter.y}
                    x2={t.x}
                    y2={t.y}
                    stroke={t.char.accent_color || '#d99b43'}
                    strokeWidth="1"
                    strokeDasharray="2 3"
                    opacity={selectedCharacterId === t.char.id ? 0.85 : 0.28}
                  />
                ))}
              </g>

              {/* Siete distritos arquitectónicos */}
              {effectiveDistricts.map((district) => {
                const pos = districtPositions[district.id];
                const isSelected = selectedDistrictId === district.id;
                const occupantsCount = agentsByDistrict[district.id]?.length ?? 0;

                return (
                  <g
                    key={district.id}
                    transform={`translate(${pos.x}, ${pos.y})`}
                    onClick={() => setSelectedDistrict(district.id, true)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedDistrict(district.id, true);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                    aria-label={`Distrito ${district.name}: ${district.subtitle}`}
                    className="cursor-pointer focus:outline-none"
                  >
                    <circle
                      r={isSelected ? 52 : 42}
                      fill={
                        district.is_chaos_landmark
                          ? isSelected
                            ? 'rgba(180,59,55,0.16)'
                            : 'rgba(180,59,55,0.08)'
                          : isSelected
                            ? 'rgba(217,155,67,0.13)'
                            : 'rgba(217,155,67,0.05)'
                      }
                      stroke={
                        isSelected
                          ? district.is_chaos_landmark
                            ? '#e26a63'
                            : '#e7b463'
                          : 'rgba(148,163,184,0.24)'
                      }
                      strokeWidth={isSelected ? 2 : 1}
                      strokeDasharray={isSelected ? undefined : '4 4'}
                    />

                    <DistrictSilhouette
                      id={district.id}
                      selected={isSelected}
                      isChaos={district.is_chaos_landmark}
                    />

                    {/* Placa del nombre del distrito */}
                    <g transform="translate(0, 34)">
                      <rect
                        x="-68"
                        y="-10"
                        width="136"
                        height="21"
                        rx="4"
                        fill="#0b0f16"
                        fillOpacity="0.93"
                        stroke={
                          isSelected
                            ? district.is_chaos_landmark
                              ? '#e26a63'
                              : '#e7b463'
                            : '#2b3647'
                        }
                        strokeWidth={isSelected ? '1.3' : '1'}
                      />
                      <text
                        x="0"
                        y="4"
                        textAnchor="middle"
                        fill={isSelected ? '#f6dfb1' : '#d8d0c2'}
                        fontSize="10.5"
                        fontFamily="serif"
                        fontWeight="600"
                      >
                        {district.name}
                      </text>
                    </g>

                    {/* Indicador de foco de caos */}
                    {district.is_chaos_landmark && (
                      <g transform="translate(-40, -34)">
                        <circle
                          r="9"
                          fill="#251113"
                          stroke="#d4554f"
                          strokeWidth="1"
                        />
                        <path
                          d="M0,-4.5 C2.5,-2 3.2,0.5 2.4,2.6 C1.8,4 0.8,4.6 0,4.6 C-1.4,4.6 -2.8,3.4 -2.8,1.5 C-2.8,-0.5 -1,-2.2 0,-4.5 Z"
                          fill="#e26a63"
                        />
                      </g>
                    )}

                    {/* Contador de ocupantes */}
                    {occupantsCount > 0 && (
                      <g transform="translate(40, -34)">
                        <circle r="10" fill="#121822" stroke="#d99b43" strokeWidth="1.1" />
                        <text
                          x="0"
                          y="3.5"
                          textAnchor="middle"
                          fill="#f3d28f"
                          fontSize="10"
                          fontFamily="monospace"
                        >
                          {occupantsCount}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}

              {/* Filtro de grabado antiguo y viñeta nocturna */}
              <rect
                width="1160"
                height="660"
                fill="transparent"
                filter="url(#vistula-engraving)"
                pointerEvents="none"
              />
              <rect width="1160" height="660" fill="url(#map-vignette)" pointerEvents="none" />
            </svg>

            {/* Capa HTML superpuesta de fichas de personajes */}
            <div className="pointer-events-none absolute inset-0">
              {tokenPlacements.map(({ char, state, districtId, x, y }) => {
                const isThinking = thinkingAgents.includes(char.id);
                const isSecretRevealed = state?.secret_revealed ?? false;
                const isCharSelected = selectedCharacterId === char.id;

                return (
                  <motion.button
                    key={char.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedCharacter(char.id, districtId, true);
                    }}
                    initial={false}
                    animate={{
                      left: `${(x / VIEWBOX_WIDTH) * 100}%`,
                      top: `${(y / VIEWBOX_HEIGHT) * 100}%`,
                      x: '-50%',
                      y: '-50%',
                      scale: isCharSelected ? 1.12 : 1,
                    }}
                    transition={{ type: 'spring', stiffness: 175, damping: 22 }}
                    className={cn(
                      'pointer-events-auto group absolute flex flex-col items-center gap-0.5 focus:outline-none',
                      isCharSelected ? 'z-30' : 'z-10 hover:z-20',
                    )}
                    title={`${char.name} (${char.short_name})`}
                    aria-label={`Inspeccionar a ${char.name}`}
                  >
                    <div className="relative flex items-center justify-center">
                      {isThinking && (
                        <motion.span
                          animate={{ scale: [1, 1.48, 1], opacity: [0.85, 0.15, 0.85] }}
                          transition={{ repeat: Infinity, duration: 1.4, ease: 'easeInOut' }}
                          className="absolute inset-0 rounded-full border-2 border-amber-400"
                        />
                      )}
                      <div
                        className={cn(
                          'rounded-full border bg-[#0d121a]/95 p-0.5 shadow-lg transition-colors',
                          isCharSelected
                            ? 'border-amber-300 ring-2 ring-amber-400/45'
                            : 'border-slate-600/85 group-hover:border-amber-400/85',
                        )}
                      >
                        <CharacterEmblem
                          characterId={char.id}
                          isChaos={char.is_chaos}
                          size={28}
                        />
                      </div>

                      {isSecretRevealed && (
                        <span
                          className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full border border-rose-300/70 bg-rose-700 text-white shadow"
                          title="Secreto expuesto"
                        >
                          <AlertTriangle className="h-2.5 w-2.5" />
                        </span>
                      )}
                    </div>

                    <span
                      className={cn(
                        'whitespace-nowrap rounded bg-[#0b0f16]/92 px-1.5 py-0.5 font-mono text-[9.5px] leading-none tracking-tight shadow',
                        isCharSelected
                          ? 'border border-amber-400/70 text-amber-200'
                          : 'border border-slate-700/75 text-slate-200 group-hover:border-amber-400/45',
                      )}
                    >
                      {char.short_name}
                    </span>
                  </motion.button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Leyenda externa fija fuera del lienzo SVG */}
      <footer className="shrink-0 border-t border-[#b6a78d]/15 bg-[#0e1218] px-4 py-2">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 font-mono text-[11px] text-[#b6a78d]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-1.5 text-[#e7dcc6]/90">
              <span className="h-2 w-2 animate-pulse rounded-full bg-amber-400" />
              Deliberando
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#e7dcc6]/90">
              <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />
              Secreto expuesto
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#e7dcc6]/90">
              <Flame className="h-3.5 w-3.5 text-rose-400" />
              Foco de caos
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#e7dcc6]/90">
              <span className="inline-block h-0.5 w-4 rounded bg-gradient-to-r from-[#61738a] via-[#c99348]/70 to-[#61738a]" />
              Puentes y arterias
            </span>
          </div>

          <span className="inline-flex items-center gap-1.5 text-[10.5px] text-[#b6a78d]/80">
            <Compass className="h-3.5 w-3.5 text-[#c99348]" />
            Haz clic en un distrito o personaje para abrir el Inspector (I)
          </span>
        </div>
      </footer>
    </div>
  );
}
