import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Building2,
  Coins,
  Eye,
  Flame,
  Lock,
  MapPin,
  ScrollText,
  Sparkles,
  Users,
  Wheat,
} from 'lucide-react';
import { useLedgerStore } from '../../store/useLedgerStore';
import { CharacterEmblem } from '../emblems/CharacterEmblem';
import { cn } from '../../lib/cn';
import { playPaperRustle } from '../../lib/audio';
import type { AgentState, CharacterDef, DistrictDef, DistrictId } from '../../types/api';

interface Point2D {
  x: number;
  y: number;
}

const FALLBACK_DISTRICTS: DistrictDef[] = [
  {
    id: 'stocznia',
    name: 'Stocznia nad Wisłą',
    subtitle: 'Astilleros y Muelles del Carbón',
    description: 'Grúas de hierro, sirenas de vapor y depósitos vigilados entre la bruma fluvial.',
    x: 165,
    y: 175,
    flavor_tag: 'Trabajo y contrabando',
    is_chaos_landmark: false,
  },
  {
    id: 'ratusz',
    name: 'Ratusz Miejski',
    subtitle: 'Casa Consistorial y Prefectura',
    description: 'Columnatas neoclásicas donde se redactan edictos, salvoconductos y delaciones.',
    x: 405,
    y: 140,
    flavor_tag: 'Orden y vigilancia',
    is_chaos_landmark: false,
  },
  {
    id: 'rynek',
    name: 'Stary Rynek',
    subtitle: 'Plaza del Mercado Viejo',
    description: 'Puestos de pan, cambistas y rumores que cotizan más rápido que el zloty.',
    x: 635,
    y: 190,
    flavor_tag: 'Comercio y especulación',
    is_chaos_landmark: false,
  },
  {
    id: 'kosciol',
    name: 'Kościół św. Anny',
    subtitle: 'Parroquia y Campanario',
    description: 'Santuario gótico de piedra oscura donde se reparte caridad y se confiesan culpas.',
    x: 840,
    y: 155,
    flavor_tag: 'Refugio y fervor',
    is_chaos_landmark: false,
  },
  {
    id: 'kamienice',
    name: 'Kamienice Północne',
    subtitle: 'Patios y Vecindarios Obreros',
    description: 'Pasajes estrechos, carboneras húmedas y solidaridad vigilada tras cada visillo.',
    x: 245,
    y: 455,
    flavor_tag: 'Vecindad y escasez',
    is_chaos_landmark: false,
  },
  {
    id: 'poddasze',
    name: 'Poddasze Literackie',
    subtitle: 'Buhardillas e Imprentas',
    description: 'Áticos iluminados por quinqués donde circulan panfletos clandestinos y versos.',
    x: 525,
    y: 475,
    flavor_tag: 'Agitación e ideas',
    is_chaos_landmark: false,
  },
  {
    id: 'cisne_negro',
    name: 'El Cisne Negro',
    subtitle: 'Cabaret Subterráneo y Garito',
    description: 'Salón de terciopelo gastado, ginebra turbia y apuestas sobre el colapso urbano.',
    x: 795,
    y: 440,
    flavor_tag: 'Caos y azar',
    is_chaos_landmark: true,
  },
];

const GASLIGHT_LAMPS: Point2D[] = [
  { x: 268, y: 295 },
  { x: 492, y: 312 },
  { x: 726, y: 300 },
  { x: 165, y: 215 },
  { x: 405, y: 185 },
  { x: 635, y: 230 },
  { x: 840, y: 195 },
  { x: 245, y: 415 },
  { x: 525, y: 430 },
  { x: 795, y: 398 },
];

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function resolveDistrictPositions(districts: DistrictDef[]): Record<DistrictId, Point2D> {
  const source = districts.length > 0 ? districts : FALLBACK_DISTRICTS;
  const maxX = Math.max(...source.map((d) => d.x), 1);
  const maxY = Math.max(...source.map((d) => d.y), 1);

  const scaleMode: 'unit' | 'percent' | 'svg' =
    maxX <= 1.5 && maxY <= 1.5 ? 'unit' : maxX <= 105 && maxY <= 105 ? 'percent' : 'svg';

  const result = {} as Record<DistrictId, Point2D>;
  for (const fallback of FALLBACK_DISTRICTS) {
    result[fallback.id] = { x: fallback.x, y: fallback.y };
  }

  for (const d of source) {
    const rawX =
      scaleMode === 'unit' ? d.x * 1000 : scaleMode === 'percent' ? d.x * 10 : d.x;
    const rawY =
      scaleMode === 'unit' ? d.y * 620 : scaleMode === 'percent' ? d.y * 6.2 : d.y;

    result[d.id] = {
      x: clamp(rawX, 95, 905),
      y: clamp(rawY, 85, 535),
    };
  }

  return result;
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
  const stroke = selected ? (isChaos ? '#d4554f' : '#e7b463') : isChaos ? '#7e3937' : '#58677b';
  const windowFill = isChaos ? '#d4554f' : '#e7b463';

  switch (id) {
    case 'stocznia':
      return (
        <g>
          <path
            d="M-36,16 L-36,-10 L-22,-18 L-8,-10 L-8,16 Z M-4,16 L-4,-6 L24,-6 L24,16 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={1.5}
          />
          <path
            d="M8,-6 L22,-32 L38,-22 M22,-32 L22,-8"
            fill="none"
            stroke={stroke}
            strokeWidth={1.6}
          />
          <rect x="-26" y="-4" width="6" height="7" fill={windowFill} opacity={0.75} />
          <rect x="-18" y="-4" width="6" height="7" fill={windowFill} opacity={0.55} />
          <rect x="6" y="2" width="10" height="6" fill={windowFill} opacity={0.65} />
        </g>
      );
    case 'ratusz':
      return (
        <g>
          <path
            d="M-34,16 L-34,-4 L-10,-4 L-10,-26 L0,-38 L10,-26 L10,-4 L34,-4 L34,16 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={1.5}
          />
          <line x1="0" y1="-38" x2="0" y2="-46" stroke={stroke} strokeWidth={1.4} />
          <circle cx="0" cy="-16" r="4.5" fill={windowFill} opacity={0.85} />
          <rect x="-26" y="2" width="5" height="9" fill={windowFill} opacity={0.6} />
          <rect x="21" y="2" width="5" height="9" fill={windowFill} opacity={0.6} />
        </g>
      );
    case 'rynek':
      return (
        <g>
          <path
            d="M-38,16 L-38,-6 L-24,-18 L-10,-6 L-10,-14 L4,-24 L18,-14 L18,-4 L36,-10 L36,16 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={1.5}
          />
          <rect x="-28" y="3" width="6" height="8" fill={windowFill} opacity={0.7} />
          <rect x="-2" y="-4" width="7" height="8" fill={windowFill} opacity={0.85} />
          <rect x="24" y="2" width="6" height="8" fill={windowFill} opacity={0.6} />
        </g>
      );
    case 'kosciol':
      return (
        <g>
          <path
            d="M-28,16 L-28,-8 L-18,-38 L-8,-8 L8,-8 L18,-34 L28,-8 L28,16 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={1.5}
          />
          <line x1="-18" y1="-38" x2="-18" y2="-45" stroke={stroke} strokeWidth={1.3} />
          <line x1="-22" y1="-42" x2="-14" y2="-42" stroke={stroke} strokeWidth={1.3} />
          <circle cx="0" cy="1" r="5" fill={windowFill} opacity={0.8} />
        </g>
      );
    case 'kamienice':
      return (
        <g>
          <path
            d="M-36,16 L-36,-14 L-24,-22 L-12,-14 L-12,16 Z M-12,16 L-12,-18 L0,-26 L12,-18 L12,16 Z M12,16 L12,-12 L24,-20 L36,-12 L36,16 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={1.5}
          />
          <rect x="-28" y="-4" width="5" height="6" fill={windowFill} opacity={0.7} />
          <rect x="-3" y="-8" width="6" height="7" fill={windowFill} opacity={0.8} />
          <rect x="21" y="-2" width="5" height="6" fill={windowFill} opacity={0.5} />
        </g>
      );
    case 'poddasze':
      return (
        <g>
          <path
            d="M-34,16 L-30,-6 L-16,-24 L16,-24 L30,-6 L34,16 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={1.5}
          />
          <path d="M-12,-24 L-8,-32 L-2,-24 M6,-24 L10,-31 L16,-24" fill="none" stroke={stroke} strokeWidth={1.3} />
          <rect x="-14" y="-12" width="10" height="8" fill={windowFill} opacity={0.85} />
          <rect x="6" y="-10" width="9" height="7" fill={windowFill} opacity={0.65} />
        </g>
      );
    case 'cisne_negro':
      return (
        <g>
          <path
            d="M-34,16 L-34,-8 L-14,-20 L10,-16 L32,-24 L32,16 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={1.6}
          />
          <path d="M-24,-6 Q0,4 24,-6" fill="none" stroke="#d4554f" strokeWidth={2} />
          <circle cx="0" cy="-25" r="6" fill="none" stroke="#d4554f" strokeWidth={1.4} />
          <rect x="-18" y="3" width="8" height="8" fill={windowFill} opacity={0.85} />
          <rect x="10" y="3" width="8" height="8" fill={windowFill} opacity={0.85} />
        </g>
      );
  }
}

export function DistrictMap() {
  const districts = useLedgerStore((s) => s.districts);
  const characters = useLedgerStore((s) => s.characters);
  const activeTimeline = useLedgerStore((s) => s.activeTimeline);
  const thinkingAgents = useLedgerStore((s) => s.thinkingAgents);
  const inspectedDistrictId = useLedgerStore((s) => s.inspectedDistrictId);
  const setInspectedCharacter = useLedgerStore((s) => s.setInspectedCharacter);
  const setInspectedDistrict = useLedgerStore((s) => s.setInspectedDistrict);

  const [localDistrictId, setLocalDistrictId] = useState<DistrictId>('rynek');
  const [selectedCharId, setSelectedCharId] = useState<string | null>(null);

  const selectedDistrictId = inspectedDistrictId ?? localDistrictId;

  const effectiveDistricts = useMemo(
    () => (districts.length > 0 ? districts : FALLBACK_DISTRICTS),
    [districts]
  );

  const districtPositions = useMemo(
    () => resolveDistrictPositions(effectiveDistricts),
    [effectiveDistricts]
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
      const count = occupants.length;
      occupants.forEach((entry, index) => {
        const ring = index >= 6 ? 1 : 0;
        const ringCount = ring === 0 ? Math.min(count, 6) : count - 6;
        const ringIndex = ring === 0 ? index : index - 6;
        const angle = (ringIndex / Math.max(ringCount, 1)) * Math.PI * 2 - Math.PI / 2;
        const rx = ring === 0 ? (count === 1 ? 54 : 62) : 92;
        const ry = ring === 0 ? (count === 1 ? 34 : 46) : 64;

        list.push({
          char: entry.char,
          state: entry.state,
          districtId,
          districtCenter: center,
          x: clamp(center.x + Math.cos(angle) * rx, 34, 966),
          y: clamp(center.y + Math.sin(angle) * ry, 34, 586),
        });
      });
    });

    return list;
  }, [agentsByDistrict, districtPositions]);

  const selectedDistrict = useMemo(
    () => effectiveDistricts.find((d) => d.id === selectedDistrictId) ?? effectiveDistricts[0],
    [effectiveDistricts, selectedDistrictId]
  );

  const selectedPlacement = useMemo(
    () => tokenPlacements.find((t) => t.char.id === selectedCharId) ?? null,
    [tokenPlacements, selectedCharId]
  );

  const districtOccupants = agentsByDistrict[selectedDistrict.id] ?? [];

  const handleSelectDistrict = (id: DistrictId) => {
    playPaperRustle();
    setLocalDistrictId(id);
    setSelectedCharId(null);
    setInspectedDistrict(id);
  };

  const handleSelectCharacter = (charId: string, districtId: DistrictId) => {
    playPaperRustle();
    setLocalDistrictId(districtId);
    setSelectedCharId(charId);
    setInspectedDistrict(districtId);
  };

  return (
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_340px]">
      {/* Nocturnal SVG Map Canvas */}
      <div className="relative overflow-hidden rounded-xl border border-amber-500/20 bg-[#0b0e13] shadow-[0_24px_60px_rgba(0,0,0,0.65)]">
        <div className="flex items-center justify-between border-b border-slate-800/80 bg-[#0e131b]/90 px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 font-mono uppercase tracking-widest text-amber-200/90">
            <MapPin className="h-3.5 w-3.5 text-amber-400" />
            <span>Plano Nocturno de la Ribera del Vístula</span>
          </div>
          <div className="flex items-center gap-3 font-mono text-[11px] text-slate-400">
            {latestTurn ? (
              <>
                <span>Turno {latestTurn.turn_number}</span>
                <span className="text-amber-300">
                  Pan {latestTurn.world_state.bread_price} zł
                </span>
                <span className="text-rose-300">
                  Tensión {Math.round(latestTurn.world_state.city_tension)}%
                </span>
              </>
            ) : (
              <span>Vista cartográfica</span>
            )}
          </div>
        </div>

        <div className="relative aspect-[1000/620] w-full select-none bg-[#090d12]">
          <svg
            viewBox="0 0 1000 620"
            className="h-full w-full"
            role="img"
            aria-label="Mapa nocturno de los siete distritos del Vístula"
          >
            <defs>
              {/* Antique engraving turbulence texture */}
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
                <stop offset="0%" stopColor="#ffcf75" stopOpacity="0.6" />
                <stop offset="35%" stopColor="#d99b43" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#d99b43" stopOpacity="0" />
              </radialGradient>

              <linearGradient id="vistula-water" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#0f1b28" />
                <stop offset="50%" stopColor="#16283b" />
                <stop offset="100%" stopColor="#0e1a27" />
              </linearGradient>

              <radialGradient id="map-vignette" cx="50%" cy="50%" r="70%">
                <stop offset="55%" stopColor="#000000" stopOpacity="0" />
                <stop offset="100%" stopColor="#030508" stopOpacity="0.72" />
              </radialGradient>
            </defs>

            {/* Parchment-slate drafting grid */}
            <rect width="1000" height="620" fill="#0b1017" />
            <g opacity="0.14" stroke="#5b6d82" strokeWidth="0.6">
              {[120, 240, 360, 480].map((y) => (
                <line key={`h-${y}`} x1="0" y1={y} x2="1000" y2={y} strokeDasharray="3 7" />
              ))}
              {[160, 320, 480, 640, 800].map((x) => (
                <line key={`v-${x}`} x1={x} y1="0" x2={x} y2="620" strokeDasharray="3 7" />
              ))}
            </g>

            {/* Subtle engraving street arteries */}
            <g stroke="#1c2533" strokeWidth="1.3" fill="none" opacity="0.8">
              <path d="M90,125 Q290,110 490,165 T910,130" />
              <path d="M110,490 Q360,420 550,485 T900,455" />
              <path d="M268,90 L268,530" />
              <path d="M492,80 L492,550" />
              <path d="M726,95 L726,520" />
            </g>

            {/* Meandering Vistula River */}
            <g>
              <path
                d="M-20,330 C140,260 280,360 460,305 C640,250 790,348 1020,275"
                fill="none"
                stroke="#1d3247"
                strokeWidth="76"
                strokeLinecap="round"
                opacity="0.45"
              />
              <path
                d="M-20,330 C140,260 280,360 460,305 C640,250 790,348 1020,275"
                fill="none"
                stroke="url(#vistula-water)"
                strokeWidth="62"
                strokeLinecap="round"
              />
              <path
                d="M-10,322 C150,254 285,352 465,297 C645,244 795,340 1015,268"
                fill="none"
                stroke="#466b8d"
                strokeWidth="1.2"
                strokeDasharray="16 12"
                opacity="0.45"
              />
              <path
                d="M-10,339 C135,270 275,368 458,314 C638,260 785,356 1015,284"
                fill="none"
                stroke="#2c4a66"
                strokeWidth="1"
                strokeDasharray="10 14"
                opacity="0.55"
              />
              <text
                x="500"
                y="309"
                textAnchor="middle"
                fill="#5f82a3"
                opacity="0.55"
                fontSize="11"
                letterSpacing="7"
                fontFamily="serif"
                fontStyle="italic"
              >
                RÍO VÍSTULA
              </text>
            </g>

            {/* Three Iron Truss Bridges */}
            {[
              { x: 268, y: 312, rot: 7, name: 'Most Żelazny' },
              { x: 492, y: 299, rot: -10, name: 'Most Kierbedzia' },
              { x: 726, y: 300, rot: 6, name: 'Most Poniatowskiego' },
            ].map((bridge) => (
              <g
                key={bridge.name}
                transform={`translate(${bridge.x}, ${bridge.y}) rotate(${bridge.rot})`}
              >
                <rect x="-15" y="-42" width="30" height="84" fill="#18202c" stroke="#536378" strokeWidth="1.6" />
                <path
                  d="M-15,-42 L15,-22 L-15,0 L15,22 L-15,42 M15,-42 L-15,-22 L15,0 L-15,22 L15,42"
                  fill="none"
                  stroke="#6f829a"
                  strokeWidth="1"
                  opacity="0.7"
                />
              </g>
            ))}

            {/* Ambient Amber Gaslights */}
            {GASLIGHT_LAMPS.map((lamp, idx) => (
              <g key={`lamp-${idx}`} pointerEvents="none">
                <circle cx={lamp.x} cy={lamp.y} r="42" fill="url(#amber-gaslight)" />
                <circle cx={lamp.x} cy={lamp.y} r="2.2" fill="#ffe29a" opacity="0.9" />
              </g>
            ))}

            {/* Tether lines from district center to resident tokens */}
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
                  opacity={selectedCharId === t.char.id ? 0.8 : 0.28}
                />
              ))}
            </g>

            {/* Seven Architectural Districts */}
            {effectiveDistricts.map((district) => {
              const pos = districtPositions[district.id];
              const isSelected = selectedDistrictId === district.id;
              const occupantsCount = agentsByDistrict[district.id]?.length ?? 0;

              return (
                <g
                  key={district.id}
                  transform={`translate(${pos.x}, ${pos.y})`}
                  onClick={() => handleSelectDistrict(district.id)}
                  className="cursor-pointer"
                >
                  <circle
                    r={isSelected ? 48 : 40}
                    fill={district.is_chaos_landmark ? 'rgba(180,59,55,0.08)' : 'rgba(217,155,67,0.05)'}
                    stroke={
                      isSelected
                        ? district.is_chaos_landmark
                          ? '#d4554f'
                          : '#e7b463'
                        : 'rgba(148,163,184,0.22)'
                    }
                    strokeWidth={isSelected ? 1.8 : 1}
                    strokeDasharray={isSelected ? undefined : '4 4'}
                  />

                  <DistrictSilhouette
                    id={district.id}
                    selected={isSelected}
                    isChaos={district.is_chaos_landmark}
                  />

                  {/* District nameplate */}
                  <g transform="translate(0, 32)">
                    <rect
                      x="-64"
                      y="-9"
                      width="128"
                      height="20"
                      rx="4"
                      fill="#0b0f16"
                      fillOpacity="0.9"
                      stroke={isSelected ? '#e7b463' : '#2a3444'}
                      strokeWidth="1"
                    />
                    <text
                      x="0"
                      y="4"
                      textAnchor="middle"
                      fill={isSelected ? '#f5dca8' : '#d5cfc4'}
                      fontSize="10.5"
                      fontFamily="serif"
                      fontWeight="600"
                    >
                      {district.name}
                    </text>
                  </g>

                  {occupantsCount > 0 && (
                    <g transform="translate(36, -32)">
                      <circle r="9.5" fill="#121822" stroke="#d99b43" strokeWidth="1" />
                      <text
                        x="0"
                        y="3.5"
                        textAnchor="middle"
                        fill="#f3d28f"
                        fontSize="9.5"
                        fontFamily="monospace"
                      >
                        {occupantsCount}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* Subtle engraving texture & vignette overlay */}
            <rect
              width="1000"
              height="620"
              fill="transparent"
              filter="url(#vistula-engraving)"
              pointerEvents="none"
            />
            <rect width="1000" height="620" fill="url(#map-vignette)" pointerEvents="none" />
          </svg>

          {/* Animated Character Tokens Overlay */}
          <div className="pointer-events-none absolute inset-0">
            {tokenPlacements.map(({ char, state, districtId, x, y }) => {
              const isThinking = thinkingAgents.includes(char.id);
              const isSecretRevealed = state?.secret_revealed ?? false;
              const isCharSelected = selectedCharId === char.id;

              return (
                <motion.button
                  key={char.id}
                  type="button"
                  onClick={() => handleSelectCharacter(char.id, districtId)}
                  initial={false}
                  animate={{
                    left: `${(x / 1000) * 100}%`,
                    top: `${(y / 620) * 100}%`,
                    scale: isCharSelected ? 1.12 : 1,
                  }}
                  transition={{ type: 'spring', stiffness: 170, damping: 22 }}
                  style={{ transform: 'translate(-50%, -50%)' }}
                  className={cn(
                    'pointer-events-auto group absolute flex flex-col items-center gap-0.5 focus:outline-none',
                    isCharSelected && 'z-20'
                  )}
                  title={`${char.name} (${char.short_name})`}
                >
                  <div className="relative flex items-center justify-center">
                    {isThinking && (
                      <motion.span
                        animate={{ scale: [1, 1.45, 1], opacity: [0.8, 0.15, 0.8] }}
                        transition={{ repeat: Infinity, duration: 1.4, ease: 'easeInOut' }}
                        className="absolute inset-0 rounded-full border-2 border-amber-400"
                      />
                    )}
                    <div
                      className={cn(
                        'rounded-full border bg-[#0d121a]/95 p-0.5 shadow-lg transition-colors',
                        isCharSelected
                          ? 'border-amber-300 ring-2 ring-amber-400/40'
                          : 'border-slate-600/80 group-hover:border-amber-400/80'
                      )}
                    >
                      <CharacterEmblem characterId={char.id} isChaos={char.is_chaos} size={30} />
                    </div>

                    {isSecretRevealed && (
                      <span
                        className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full border border-rose-300/60 bg-rose-700 text-white shadow"
                        title="Secreto revelado"
                      >
                        <AlertTriangle className="h-2.5 w-2.5" />
                      </span>
                    )}
                  </div>

                  <span
                    className={cn(
                      'rounded bg-[#0b0f16]/90 px-1.5 py-0.5 font-mono text-[9.5px] leading-none tracking-tight shadow',
                      isCharSelected
                        ? 'border border-amber-400/60 text-amber-200'
                        : 'border border-slate-700/70 text-slate-200'
                    )}
                  >
                    {char.short_name}
                  </span>
                </motion.button>
              );
            })}
          </div>

          {/* Compass / Legend Chip */}
          <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap items-center gap-3 rounded-lg border border-slate-800/90 bg-[#0b0f16]/85 px-3 py-1.5 font-mono text-[10px] text-slate-300 backdrop-blur-sm">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
              Deliberando
            </span>
            <span className="flex items-center gap-1.5">
              <AlertTriangle className="h-3 w-3 text-rose-400" />
              Secreto expuesto
            </span>
            <span className="flex items-center gap-1.5">
              <Flame className="h-3 w-3 text-rose-400" />
              Foco de caos
            </span>
          </div>
        </div>
      </div>

      {/* Inspection Side/Bottom Panel */}
      <aside className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#10151e] p-4 shadow-xl">
        {selectedPlacement ? (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <button
                type="button"
                onClick={() => setSelectedCharId(null)}
                className="font-mono text-[11px] uppercase tracking-wider text-amber-300/90 hover:text-amber-200"
              >
                ← {selectedDistrict.name}
              </button>
              <span className="rounded border border-slate-700 bg-slate-900/70 px-2 py-0.5 font-mono text-[10px] text-slate-300">
                {selectedPlacement.char.block_label}
              </span>
            </div>

            <div className="flex items-start gap-3">
              <CharacterEmblem
                characterId={selectedPlacement.char.id}
                isChaos={selectedPlacement.char.is_chaos}
                size={46}
              />
              <div className="min-w-0">
                <h3 className="font-serif text-xl font-semibold text-amber-100">
                  {selectedPlacement.char.name}
                </h3>
                <p className="text-xs text-slate-400">{selectedPlacement.char.role}</p>
                <p className="mt-1 font-mono text-[11px] text-amber-300/80">
                  {selectedPlacement.char.ethical_doctrine}
                </p>
              </div>
            </div>

            {/* Resources Grid */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-lg border border-slate-800 bg-[#0b0f16] p-2.5">
                <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-slate-400">
                  <Coins className="h-3.5 w-3.5 text-amber-400" />
                  Zlotys
                </div>
                <div className="mt-1 font-mono text-lg font-semibold text-amber-100">
                  {selectedPlacement.state?.zlotys ?? selectedPlacement.char.initial_zlotys} zł
                </div>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#0b0f16] p-2.5">
                <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-slate-400">
                  <Wheat className="h-3.5 w-3.5 text-emerald-400" />
                  Raciones
                </div>
                <div className="mt-1 font-mono text-lg font-semibold text-emerald-100">
                  {selectedPlacement.state?.rations ?? selectedPlacement.char.initial_rations}
                </div>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#0b0f16] p-2.5">
                <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-slate-400">
                  <Sparkles className="h-3.5 w-3.5 text-sky-400" />
                  Moral
                </div>
                <div className="mt-1 font-mono text-lg font-semibold text-sky-100">
                  {Math.round(selectedPlacement.state?.morale ?? selectedPlacement.char.initial_morale)}%
                </div>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#0b0f16] p-2.5">
                <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-slate-400">
                  <Eye className="h-3.5 w-3.5 text-rose-400" />
                  Sospecha
                </div>
                <div className="mt-1 font-mono text-lg font-semibold text-rose-200">
                  {Math.round(
                    selectedPlacement.state?.suspicion ?? selectedPlacement.char.initial_suspicion
                  )}
                  %
                </div>
              </div>
            </div>

            {selectedPlacement.state?.last_action && (
              <div className="rounded-lg border border-slate-800/80 bg-slate-900/40 px-3 py-2 text-xs text-slate-300">
                Última acción:{' '}
                <span className="font-mono uppercase text-amber-300">
                  {selectedPlacement.state.last_action}
                </span>
              </div>
            )}

            {/* Secret Status */}
            {selectedPlacement.state?.secret_revealed ? (
              <div className="rounded-lg border border-rose-500/40 bg-rose-950/35 p-3">
                <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-rose-300">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Secreto revelado
                </div>
                <p className="mt-1.5 font-serif text-sm italic leading-relaxed text-rose-100">
                  «{selectedPlacement.state.secret}»
                </p>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-[#0b0f16] px-3 py-2.5 text-xs text-slate-400">
                <Lock className="h-3.5 w-3.5 text-slate-500" />
                <span>Secreto aún sellado bajo discreción.</span>
              </div>
            )}

            <button
              type="button"
              onClick={() => setInspectedCharacter(selectedPlacement.char.id)}
              className="mt-1 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-amber-400/50 bg-amber-500/15 px-4 py-2.5 font-mono text-xs font-medium uppercase tracking-wider text-amber-200 transition hover:bg-amber-500/25"
            >
              <ScrollText className="h-4 w-4" />
              Ver expediente
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="border-b border-slate-800 pb-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-amber-300">
                  <Building2 className="h-3.5 w-3.5" />
                  {selectedDistrict.flavor_tag}
                </span>
                {selectedDistrict.is_chaos_landmark && (
                  <span className="rounded border border-rose-500/40 bg-rose-950/50 px-2 py-0.5 font-mono text-[10px] uppercase text-rose-300">
                    Foco Caos
                  </span>
                )}
              </div>
              <h3 className="mt-1 font-serif text-2xl font-semibold text-amber-100">
                {selectedDistrict.name}
              </h3>
              <p className="text-xs text-slate-400">{selectedDistrict.subtitle}</p>
            </div>

            <p className="font-serif text-[15px] leading-relaxed text-slate-300">
              {selectedDistrict.description}
            </p>

            <div>
              <div className="mb-2 flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-slate-400">
                <span className="flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-amber-400" />
                  Ocupantes ({districtOccupants.length})
                </span>
                <span>Pulsa para inspeccionar</span>
              </div>

              {districtOccupants.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-800 p-4 text-center text-xs text-slate-500">
                  Calles desiertas bajo el toque de queda.
                </div>
              ) : (
                <div className="flex max-h-64 flex-col gap-2 overflow-y-auto pr-1">
                  {districtOccupants.map(({ char, state }) => (
                    <div
                      key={char.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/90 bg-[#0b0f16] p-2.5 transition hover:border-amber-500/40"
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectCharacter(char.id, selectedDistrict.id)}
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                      >
                        <CharacterEmblem characterId={char.id} isChaos={char.is_chaos} size={32} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-medium text-slate-100">
                              {char.name}
                            </span>
                            {state?.secret_revealed && (
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                            )}
                          </div>
                          <div className="flex items-center gap-2 font-mono text-[10px] text-slate-400">
                            <span>{state?.zlotys ?? char.initial_zlotys} zł</span>
                            <span>•</span>
                            <span>{state?.rations ?? char.initial_rations} rac.</span>
                            <span>•</span>
                            <span>Mor {Math.round(state?.morale ?? char.initial_morale)}%</span>
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setInspectedCharacter(char.id)}
                        title="Ver expediente completo"
                        className="shrink-0 rounded border border-slate-700 px-2 py-1 font-mono text-[10px] text-amber-300 transition hover:border-amber-400 hover:bg-amber-500/10"
                      >
                        Expediente
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        <div className="mt-4 border-t border-slate-800/80 pt-3 font-mono text-[10px] text-slate-500">
          Haz clic en cualquier distrito o ficha para inspeccionar lealtades, raciones y sospechas.
        </div>
      </aside>
    </div>
  );
}
