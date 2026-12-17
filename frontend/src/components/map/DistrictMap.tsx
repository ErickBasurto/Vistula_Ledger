import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  AlertTriangle,
  Coins,
  Compass,
  Eye,
  Flame,
  Hammer,
  HandCoins,
  HeartHandshake,
  Landmark,
  Lock,
  Megaphone,
  Pin,
  RotateCw,
  Scale,
  Skull,
  Wheat,
} from 'lucide-react';

import { cn } from '../../lib/cn';
import { useLedgerStore } from '../../store/useLedgerStore';
import type {
  ActionType,
  AgentState,
  CharacterDef,
  DistrictDef,
  DistrictId,
} from '../../types/api';
import { CharacterEmblem } from '../emblems/CharacterEmblem';

interface Point2D {
  x: number;
  y: number;
}

interface BridgeConfig {
  x: number;
  y: number;
  rot: number;
  name: string;
  labelX: number;
  labelY: number;
  labelWidth: number;
}

const VIEWBOX_WIDTH = 1160;
const VIEWBOX_HEIGHT = 660;
const VIEWBOX_RATIO = VIEWBOX_WIDTH / VIEWBOX_HEIGHT;

const COMPASS_CENTER: Point2D = { x: 70, y: 588 };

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

// Puentes con placas horizontales situadas por encima del estribo norte, fuera del cauce y lejos de fichas
const BRIDGES: readonly BridgeConfig[] = [
  {
    x: 295,
    y: 319,
    rot: 4,
    name: 'Most Żelazny',
    labelX: 295,
    labelY: 249,
    labelWidth: 92,
  },
  {
    x: 580,
    y: 310,
    rot: -7,
    name: 'Most Kierbedzia',
    labelX: 580,
    labelY: 241,
    labelWidth: 106,
  },
  {
    x: 865,
    y: 314,
    rot: 5,
    name: 'Most Poniatowskiego',
    labelX: 865,
    labelY: 245,
    labelWidth: 126,
  },
];

// Faroles ribereños (en los flancos de los estribos para no tocar placas) y faroles de distrito
const GASLIGHT_LAMPS: readonly Point2D[] = [
  { x: 267, y: 274 },
  { x: 323, y: 277 },
  { x: 269, y: 369 },
  { x: 321, y: 371 },
  { x: 551, y: 263 },
  { x: 608, y: 259 },
  { x: 555, y: 358 },
  { x: 609, y: 355 },
  { x: 837, y: 267 },
  { x: 894, y: 271 },
  { x: 839, y: 362 },
  { x: 892, y: 365 },
  { x: 165, y: 222 },
  { x: 445, y: 186 },
  { x: 730, y: 222 },
  { x: 985, y: 202 },
  { x: 235, y: 422 },
  { x: 580, y: 448 },
  { x: 945, y: 408 },
];

// Reflejos cálidos temblorosos sobre el agua bajo los faroles ribereños
const WATER_REFLECTIONS: readonly { x: number; y: number; width: number; dur: string }[] = [
  { x: 266, y: 294, width: 16, dur: '3.6s' },
  { x: 324, y: 298, width: 14, dur: '4.2s' },
  { x: 269, y: 344, width: 15, dur: '3.9s' },
  { x: 551, y: 286, width: 16, dur: '4.4s' },
  { x: 609, y: 282, width: 14, dur: '3.5s' },
  { x: 555, y: 334, width: 15, dur: '4.1s' },
  { x: 837, y: 290, width: 15, dur: '3.8s' },
  { x: 894, y: 294, width: 14, dur: '4.5s' },
  { x: 891, y: 340, width: 14, dur: '3.7s' },
  { x: 158, y: 304, width: 18, dur: '4.8s' },
  { x: 432, y: 314, width: 16, dur: '4.3s' },
  { x: 1024, y: 305, width: 18, dur: '4.6s' },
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
      return [{ x: 98, y: -12 }];
    case 2:
      return [
        { x: -100, y: -12 },
        { x: 100, y: -12 },
      ];
    case 3:
      return [
        { x: 0, y: -78 },
        { x: -102, y: -10 },
        { x: 102, y: -10 },
      ];
    case 4:
      return [
        { x: -78, y: -68 },
        { x: 78, y: -68 },
        { x: -106, y: -4 },
        { x: 106, y: -4 },
      ];
    case 5:
      return [
        { x: 0, y: -80 },
        { x: -84, y: -56 },
        { x: 84, y: -56 },
        { x: -108, y: 12 },
        { x: 108, y: 12 },
      ];
    case 6:
      return [
        { x: -78, y: -68 },
        { x: 78, y: -68 },
        { x: -110, y: -10 },
        { x: 110, y: -10 },
        { x: -108, y: 38 },
        { x: 108, y: 38 },
      ];
    case 7:
      return [
        { x: 0, y: -80 },
        { x: -80, y: -62 },
        { x: 80, y: -62 },
        { x: -110, y: -8 },
        { x: 110, y: -8 },
        { x: -108, y: 40 },
        { x: 108, y: 40 },
      ];
    case 8:
      return [
        { x: 0, y: -80 },
        { x: -80, y: -62 },
        { x: 80, y: -62 },
        { x: -110, y: -8 },
        { x: 110, y: -8 },
        { x: -108, y: 40 },
        { x: 108, y: 40 },
        { x: 0, y: 84 },
      ];
    default: {
      const base: Point2D[] = [
        { x: 0, y: -80 },
        { x: -80, y: -62 },
        { x: 80, y: -62 },
        { x: -110, y: -8 },
        { x: 110, y: -8 },
        { x: -108, y: 40 },
        { x: 108, y: 40 },
        { x: -74, y: 84 },
        { x: 74, y: 84 },
      ];
      const extraCount = count - base.length;
      for (let i = 0; i < extraCount; i += 1) {
        const angle = -Math.PI + ((i + 0.5) / Math.max(extraCount, 1)) * Math.PI * 2;
        const rx = 148;
        const ry = 102;
        base.push({
          x: Math.cos(angle) * rx,
          y: Math.sin(angle) * ry,
        });
      }
      return base;
    }
  }
}

function avoidMapLandmarks(pt: Point2D): Point2D {
  let x = clamp(pt.x, 54, 1106);
  let y = clamp(pt.y, 44, 608);

  // Evitar la rosa de los vientos en la esquina inferior izquierda
  if (x < 120 && y > 536) {
    x = 126;
  }

  // Evitar las placas horizontales de los puentes
  for (const bridge of BRIDGES) {
    const halfW = bridge.labelWidth / 2 + 26;
    const halfH = 22;
    if (Math.abs(x - bridge.labelX) < halfW && Math.abs(y - bridge.labelY) < halfH) {
      y = bridge.labelY - halfH;
    }
  }

  return { x, y };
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
  const baseFill = isChaos ? '#1d1216' : '#131a24';
  const deepFill = isChaos ? '#140c0f' : '#0d131b';
  const roofFill = isChaos ? '#2a171e' : '#1c2635';
  const stroke = selected
    ? isChaos
      ? '#ef7b73'
      : '#f0c474'
    : isChaos
      ? '#9b4846'
      : '#6b7f98';
  const fineStroke = selected
    ? isChaos
      ? '#c85852'
      : '#c99348'
    : isChaos
      ? '#693130'
      : '#425368';
  const warmAmber = '#f2c36b';
  const softAmber = '#d99b43';
  const crimson = '#d4554f';
  const brass = '#e7b463';

  switch (id) {
    case 'stocznia':
      return (
        <g>
          {/* Línea de muelle y grada */}
          <line x1="-41" y1="20" x2="41" y2="20" stroke={fineStroke} strokeWidth={1.3} />
          <line x1="-38" y1="22.5" x2="36" y2="22.5" stroke={fineStroke} strokeWidth={0.7} opacity={0.55} />

          {/* Volutas de humo tenues de las dos chimeneas */}
          <path
            d="M-32,-31 C-34,-36 -28,-38 -25,-42 M-21,-36 C-23,-40 -17,-42 -13,-45"
            fill="none"
            stroke="#8ea3ba"
            strokeWidth={1.1}
            strokeLinecap="round"
            opacity={0.34}
          />
          <path
            d="M-30,-32 C-27,-35 -23,-36 -20,-40"
            fill="none"
            stroke="#8ea3ba"
            strokeWidth={0.8}
            strokeLinecap="round"
            opacity={0.22}
          />

          {/* Dos chimeneas industriales */}
          <path
            d="M-34.5,-6 L-33,-30 L-29.5,-30 L-28,-6 Z"
            fill={deepFill}
            stroke={stroke}
            strokeWidth={1.1}
          />
          <line x1="-33.3" y1="-25" x2="-29.2" y2="-25" stroke={fineStroke} strokeWidth={0.8} />
          <path
            d="M-23.5,-6 L-22,-35 L-18.5,-35 L-17,-6 Z"
            fill={deepFill}
            stroke={stroke}
            strokeWidth={1.1}
          />
          <line x1="-22.3" y1="-29" x2="-18.2" y2="-29" stroke={fineStroke} strokeWidth={0.8} />
          <line x1="-22.7" y1="-21" x2="-17.8" y2="-21" stroke={fineStroke} strokeWidth={0.8} />

          {/* Nave/almacén industrial con dientes de sierra */}
          <path
            d="M-39,20 L-39,-4 L-30,-12 L-30,-4 L-20,-12 L-20,-4 L-10,-12 L-10,-4 L-7,-4 L-7,20 Z"
            fill={baseFill}
            stroke={stroke}
            strokeWidth={1.35}
            strokeLinejoin="round"
          />
          {/* Ventanales industriales en claraboya y planta */}
          <rect x="-35.5" y="-1" width="5" height="6" fill={warmAmber} opacity={0.82} />
          <rect x="-26.5" y="-1" width="5" height="6" fill={warmAmber} opacity={0.55} />
          <rect x="-17.5" y="-1" width="5" height="6" fill={warmAmber} opacity={0.78} />
          <path d="M-29,20 L-29,11 Q-23,7.5 -17,11 L-17,20 Z" fill={deepFill} stroke={fineStroke} strokeWidth={0.9} />
          <rect x="-25" y="13" width="4" height="5" fill={softAmber} opacity={0.45} />

          {/* Grúa pórtico portuaria con pluma reticulada y gancho */}
          <path
            d="M11,20 L16,-4 L26,-4 L31,20 M14,8 L28,8 M15,1 L27,1"
            fill="none"
            stroke={stroke}
            strokeWidth={1.25}
          />
          {/* Cabina de la grúa */}
          <rect x="15" y="-12" width="11" height="8" rx="1" fill={roofFill} stroke={stroke} strokeWidth={1.15} />
          <rect x="19.5" y="-10" width="4.5" height="3.8" fill={warmAmber} opacity={0.88} />
          {/* Pluma reticulada en voladizo y contrapeso */}
          <path
            d="M21,-12 L39,-31 L36,-33 L18,-12 M18,-12 L6,-22 L8,-24 L21,-12"
            fill="none"
            stroke={stroke}
            strokeWidth={1.15}
            strokeLinejoin="round"
          />
          <path
            d="M22,-15 L26,-16 L27,-21 L32,-22 L33,-27 L37,-28"
            fill="none"
            stroke={fineStroke}
            strokeWidth={0.85}
          />
          {/* Cable y gancho */}
          <line x1="37.5" y1="-31.5" x2="37.5" y2="-11" stroke={brass} strokeWidth={0.85} opacity={0.85} />
          <path
            d="M36.3,-11 L38.7,-11 L38.7,-8.8 C38.7,-6.8 35.8,-6.8 35.8,-8.4"
            fill="none"
            stroke={brass}
            strokeWidth={1.05}
            strokeLinecap="round"
          />

          {/* Casco de barco en grada (con puntales de madera) */}
          <line x1="1" y1="20" x2="3" y2="15" stroke={fineStroke} strokeWidth={1.1} />
          <line x1="10" y1="20" x2="10" y2="16" stroke={fineStroke} strokeWidth={1.1} />
          <line x1="19" y1="20" x2="17" y2="15" stroke={fineStroke} strokeWidth={1.1} />
          <path
            d="M-3,15 L-5,6 L22,6 L28,4 L24,15.5 Q10,17.5 -3,15 Z"
            fill={roofFill}
            stroke={stroke}
            strokeWidth={1.25}
            strokeLinejoin="round"
          />
          <line x1="-3.5" y1="10.5" x2="25.5" y2="10.5" stroke={fineStroke} strokeWidth={0.75} />
          <circle cx="3" cy="8.4" r="1.15" fill={warmAmber} opacity={0.82} />
          <circle cx="9.5" cy="8.4" r="1.15" fill={warmAmber} opacity={0.82} />
          <circle cx="16" cy="8.4" r="1.15" fill={warmAmber} opacity={0.62} />
        </g>
      );

    case 'ratusz':
      return (
        <g>
          {/* Escalones y basamento de piedra */}
          <rect x="-40" y="17" width="80" height="3.5" fill={roofFill} stroke={fineStroke} strokeWidth={0.9} />
          <line x1="-42" y1="20.5" x2="42" y2="20.5" stroke={stroke} strokeWidth={1.1} />

          {/* Cuerpo principal neoclásico/hanseático */}
          <rect x="-36" y="-5" width="72" height="22" fill={baseFill} stroke={stroke} strokeWidth={1.35} />
          {/* Techo a dos aguas con vertientes */}
          <path
            d="M-38,-5 L-31,-13 L31,-13 L38,-5 Z"
            fill={roofFill}
            stroke={stroke}
            strokeWidth={1.2}
            strokeLinejoin="round"
          />
          {/* Remates laterales */}
          <line x1="-32" y1="-13" x2="-32" y2="-17" stroke={fineStroke} strokeWidth={1} />
          <line x1="32" y1="-13" x2="32" y2="-17" stroke={fineStroke} strokeWidth={1} />

          {/* Torre central histórica del reloj */}
          <rect x="-11" y="-29" width="22" height="24" fill={baseFill} stroke={stroke} strokeWidth={1.35} />
          {/* Chapitel y aguja */}
          <path
            d="M-12.5,-29 L0,-41 L12.5,-29 Z"
            fill={roofFill}
            stroke={stroke}
            strokeWidth={1.25}
            strokeLinejoin="round"
          />
          <line x1="0" y1="-41" x2="0" y2="-47" stroke={brass} strokeWidth={1.2} />
          <circle cx="0" cy="-42.5" r="1.3" fill={brass} />
          {/* Esfera de reloj iluminada en ámbar */}
          <circle cx="0" cy="-18.5" r="5.6" fill="#2b2113" stroke={brass} strokeWidth={1.15} />
          <circle cx="0" cy="-18.5" r="4.3" fill={warmAmber} opacity={0.9} />
          <line x1="0" y1="-18.5" x2="0" y2="-21.4" stroke="#1b140b" strokeWidth={1} strokeLinecap="round" />
          <line x1="0" y1="-18.5" x2="2.4" y2="-17.5" stroke="#1b140b" strokeWidth={0.95} strokeLinecap="round" />

          {/* Frontón triangular sobre el pórtico */}
          <path
            d="M-17,-4 L0,-11.5 L17,-4 Z"
            fill={roofFill}
            stroke={stroke}
            strokeWidth={1.15}
            strokeLinejoin="round"
          />

          {/* Columnata simétrica */}
          {[-29, -22, -14, 14, 22, 29].map((cx) => (
            <g key={`col-${cx}`}>
              <line x1={cx} y1="-3.5" x2={cx} y2="16.5" stroke={stroke} strokeWidth={1.7} />
              <line x1={cx - 1.5} y1="-3.5" x2={cx + 1.5} y2="-3.5" stroke={brass} strokeWidth={0.9} opacity={0.65} />
            </g>
          ))}

          {/* Ventanas iluminadas del archivo en las alas */}
          <rect x="-27.2" y="1" width="3.5" height="6.5" rx="0.6" fill={warmAmber} opacity={0.72} />
          <rect x="-19.5" y="1" width="3.5" height="6.5" rx="0.6" fill={warmAmber} opacity={0.55} />
          <rect x="16" y="1" width="3.5" height="6.5" rx="0.6" fill={warmAmber} opacity={0.6} />
          <rect x="23.7" y="1" width="3.5" height="6.5" rx="0.6" fill={warmAmber} opacity={0.76} />

          {/* Gran arco de entrada central */}
          <path
            d="M-8,17 L-8,5.5 A8,8 0 0,1 8,5.5 L8,17 Z"
            fill={deepFill}
            stroke={stroke}
            strokeWidth={1.25}
          />
          <path
            d="M-5.2,17 L-5.2,7 A5.2,5.2 0 0,1 5.2,7 L5.2,17 Z"
            fill={warmAmber}
            opacity={0.28}
          />
          <circle cx="0" cy="4.2" r="1.4" fill={warmAmber} opacity={0.95} />
        </g>
      );

    case 'rynek':
      return (
        <g>
          {/* Adoquín del muelle y plaza */}
          <line x1="-41" y1="20" x2="41" y2="20" stroke={fineStroke} strokeWidth={1.3} />

          {/* Tres casas gremiales polacas con fachadas escalonadas */}
          {/* Casa izquierda */}
          <path
            d="M-38,20 L-38,-8 L-34,-8 L-34,-14 L-29,-14 L-29,-19 L-21,-19 L-21,-14 L-16,-14 L-16,-8 L-12,-8 L-12,20 Z"
            fill={baseFill}
            stroke={stroke}
            strokeWidth={1.25}
            strokeLinejoin="round"
          />
          {/* Casa central más alta */}
          <path
            d="M-12,20 L-12,-13 L-8,-13 L-8,-20 L-4,-20 L-4,-26 L4,-26 L4,-20 L8,-20 L8,-13 L12,-13 L12,20 Z"
            fill={roofFill}
            stroke={stroke}
            strokeWidth={1.35}
            strokeLinejoin="round"
          />
          {/* Casa derecha con ático */}
          <path
            d="M12,20 L12,-10 L16,-10 L16,-16 L22,-16 L22,-21 L28,-21 L28,-16 L34,-16 L34,-10 L37,-10 L37,20 Z"
            fill={baseFill}
            stroke={stroke}
            strokeWidth={1.25}
            strokeLinejoin="round"
          />

          {/* Ventanas cálidas superiores */}
          <rect x="-32" y="-5" width="4.5" height="6" fill={warmAmber} opacity={0.74} />
          <rect x="-23.5" y="-5" width="4.5" height="6" fill={warmAmber} opacity={0.5} />
          <rect x="-6.5" y="-12" width="4.8" height="6.5" fill={warmAmber} opacity={0.86} />
          <rect x="1.7" y="-12" width="4.8" height="6.5" fill={warmAmber} opacity={0.68} />
          <rect x="-2.4" y="-21" width="4.8" height="4.5" fill={warmAmber} opacity={0.6} />
          <rect x="17.5" y="-8" width="4.5" height="6" fill={warmAmber} opacity={0.78} />
          <rect x="26" y="-8" width="4.5" height="6" fill={warmAmber} opacity={0.56} />

          {/* Puesto de mercado izquierdo con toldo rayado */}
          <path d="M-36,9 L-14,9 L-12,14 L-38,14 Z" fill="#2c3747" stroke={stroke} strokeWidth={1} />
          <line x1="-32" y1="9" x2="-33" y2="14" stroke={brass} strokeWidth={1.6} opacity={0.8} />
          <line x1="-26" y1="9" x2="-26" y2="14" stroke={brass} strokeWidth={1.6} opacity={0.8} />
          <line x1="-20" y1="9" x2="-19" y2="14" stroke={brass} strokeWidth={1.6} opacity={0.8} />
          <line x1="-34" y1="14" x2="-34" y2="20" stroke={fineStroke} strokeWidth={1.1} />
          <line x1="-16" y1="14" x2="-16" y2="20" stroke={fineStroke} strokeWidth={1.1} />
          <rect x="-32" y="16" width="14" height="4" fill={deepFill} stroke={fineStroke} strokeWidth={0.8} />

          {/* Puesto de mercado derecho con toldo rayado */}
          <path d="M4,9 L24,9 L26,14 L2,14 Z" fill="#2c3747" stroke={stroke} strokeWidth={1} />
          <line x1="8" y1="9" x2="7" y2="14" stroke={brass} strokeWidth={1.6} opacity={0.8} />
          <line x1="14" y1="9" x2="14" y2="14" stroke={brass} strokeWidth={1.6} opacity={0.8} />
          <line x1="20" y1="9" x2="21" y2="14" stroke={brass} strokeWidth={1.6} opacity={0.8} />
          <line x1="5" y1="14" x2="5" y2="20" stroke={fineStroke} strokeWidth={1.1} />
          <line x1="23" y1="14" x2="23" y2="20" stroke={fineStroke} strokeWidth={1.1} />

          {/* Cajones y barriles de muelle */}
          <rect x="27" y="13.5" width="7" height="6.5" fill={deepFill} stroke={stroke} strokeWidth={0.95} />
          <line x1="27" y1="13.5" x2="34" y2="20" stroke={fineStroke} strokeWidth={0.7} />
          <ellipse cx="37.5" cy="16.5" rx="3.2" ry="3.6" fill={roofFill} stroke={stroke} strokeWidth={0.95} />
          <line x1="34.5" y1="15.5" x2="40.5" y2="15.5" stroke={brass} strokeWidth={0.7} opacity={0.6} />
          <line x1="34.5" y1="17.8" x2="40.5" y2="17.8" stroke={brass} strokeWidth={0.7} opacity={0.6} />

          {/* Farola de mercado encendida */}
          <line x1="-5" y1="20" x2="-5" y2="2" stroke={brass} strokeWidth={1.2} />
          <path d="M-7.5,2 L-2.5,2 L-3.5,-2 L-6.5,-2 Z" fill={warmAmber} stroke={brass} strokeWidth={0.7} />
          <circle cx="-5" cy="0" r="6.5" fill={warmAmber} opacity={0.22} />
        </g>
      );

    case 'kosciol':
      return (
        <g>
          {/* Halo cálido carmesí tenue */}
          <circle cx="0" cy="-6" r="30" fill={crimson} opacity={0.12} />

          {/* Basamento */}
          <line x1="-38" y1="20" x2="38" y2="20" stroke={fineStroke} strokeWidth={1.3} />

          {/* Nave central y contrafuertes laterales */}
          <path
            d="M-32,20 L-32,0 L-27,-4 L-27,20 M32,20 L32,0 L27,-4 L27,20"
            fill={deepFill}
            stroke={fineStroke}
            strokeWidth={1.1}
          />

          {/* Fachada gótica principal y dos torres gemelas con agujas estilizadas */}
          <path
            d="M-27,20 L-27,-12 L-19.5,-38 L-12,-12 L-12,-10 L0,-23 L12,-10 L12,-12 L19.5,-38 L27,-12 L27,20 Z"
            fill={baseFill}
            stroke={stroke}
            strokeWidth={1.35}
            strokeLinejoin="round"
          />

          {/* Aguja central fina del crucero */}
          <line x1="0" y1="-23" x2="0" y2="-33" stroke={stroke} strokeWidth={1.15} />
          <line x1="-2.8" y1="-29.5" x2="2.8" y2="-29.5" stroke={stroke} strokeWidth={1} />

          {/* Cruces finas en las dos agujas góticas */}
          <line x1="-19.5" y1="-38" x2="-19.5" y2="-45.5" stroke={brass} strokeWidth={1.15} />
          <line x1="-22.5" y1="-42.5" x2="-16.5" y2="-42.5" stroke={brass} strokeWidth={1.05} />
          <line x1="19.5" y1="-38" x2="19.5" y2="-45.5" stroke={brass} strokeWidth={1.15} />
          <line x1="16.5" y1="-42.5" x2="22.5" y2="-42.5" stroke={brass} strokeWidth={1.05} />

          {/* Rosetón circular luminoso en el centro */}
          <circle cx="0" cy="-5" r="6.8" fill="#2d1316" stroke={brass} strokeWidth={1.1} />
          <circle cx="0" cy="-5" r="5.3" fill={crimson} opacity={0.85} />
          <circle cx="0" cy="-5" r="2.5" fill={warmAmber} opacity={0.82} />
          <path
            d="M0,-10.5 L0,0.5 M-5.5,-5 L5.5,-5 M-3.8,-8.8 L3.8,-1.2 M-3.8,-1.2 L3.8,-8.8"
            stroke="#2a1114"
            strokeWidth={0.75}
          />

          {/* Ventanas ojivales (arcos apuntados) en las torres */}
          <path d="M-22,-1 L-22,-9 Q-19.5,-13 -17,-9 L-17,-1 Z" fill={warmAmber} opacity={0.62} />
          <path d="M17,-1 L17,-9 Q19.5,-13 22,-9 L22,-1 Z" fill={warmAmber} opacity={0.62} />
          <path d="M-22,12 L-22,6 Q-19.5,3 -17,6 L-17,12 Z" fill={crimson} opacity={0.55} />
          <path d="M17,12 L17,6 Q19.5,3 22,6 L22,12 Z" fill={crimson} opacity={0.55} />

          {/* Portal central en arco apuntado gótico */}
          <path
            d="M-7.5,20 L-7.5,11 Q0,3.5 7.5,11 L7.5,20 Z"
            fill={deepFill}
            stroke={stroke}
            strokeWidth={1.2}
          />
          <path
            d="M-4.2,20 L-4.2,12.5 Q0,7.8 4.2,12.5 L4.2,20 Z"
            fill={crimson}
            opacity={0.42}
          />
        </g>
      );

    case 'kamienice':
      return (
        <g>
          {/* Acera vecinal */}
          <line x1="-41" y1="20" x2="41" y2="20" stroke={fineStroke} strokeWidth={1.3} />

          {/* Chimeneas de ladrillo sobresaliendo de los tejados */}
          <rect x="-31" y="-26" width="4.5" height="9" fill={roofFill} stroke={stroke} strokeWidth={0.95} />
          <rect x="-11" y="-31" width="5" height="10" fill={roofFill} stroke={stroke} strokeWidth={0.95} />
          <rect x="8" y="-30" width="4.5" height="9" fill={roofFill} stroke={stroke} strokeWidth={0.95} />
          <rect x="27" y="-25" width="4.5" height="9" fill={roofFill} stroke={stroke} strokeWidth={0.95} />

          {/* Conjunto compacto de tres casas de vecindad */}
          {/* Edificio izquierdo */}
          <path
            d="M-38,20 L-38,-14 L-26,-21 L-14,-14 L-14,20 Z"
            fill={baseFill}
            stroke={stroke}
            strokeWidth={1.3}
            strokeLinejoin="round"
          />
          {/* Edificio central más alto con mansarda */}
          <path
            d="M-14,20 L-14,-17 L-10,-25 L10,-25 L14,-17 L14,20 Z"
            fill={roofFill}
            stroke={stroke}
            strokeWidth={1.35}
            strokeLinejoin="round"
          />
          {/* Edificio derecho */}
          <path
            d="M14,20 L14,-13 L26,-20 L38,-13 L38,20 Z"
            fill={baseFill}
            stroke={stroke}
            strokeWidth={1.3}
            strokeLinejoin="round"
          />

          {/* Buhardillas en los tejados */}
          <path d="M-29,-15 L-26,-19 L-23,-15 Z" fill={baseFill} stroke={stroke} strokeWidth={0.9} />
          <path d="M-7,-20 L-4,-24 L-1,-20 Z" fill={baseFill} stroke={stroke} strokeWidth={0.9} />
          <path d="M1,-20 L4,-24 L7,-20 Z" fill={baseFill} stroke={stroke} strokeWidth={0.9} />
          <path d="M23,-14 L26,-18 L29,-14 Z" fill={baseFill} stroke={stroke} strokeWidth={0.9} />

          {/* Cornisas horizontales entre plantas */}
          <line x1="-38" y1="-13" x2="-14" y2="-13" stroke={fineStroke} strokeWidth={0.8} />
          <line x1="-14" y1="-16" x2="14" y2="-16" stroke={fineStroke} strokeWidth={0.8} />
          <line x1="14" y1="-12" x2="38" y2="-12" stroke={fineStroke} strokeWidth={0.8} />

          {/* Ventanas encendidas en ámbar cálido (varias alturas e intensidades) */}
          <rect x="-33" y="-9" width="4.5" height="6" fill={warmAmber} opacity={0.82} />
          <rect x="-23.5" y="-9" width="4.5" height="6" fill={deepFill} stroke={fineStroke} strokeWidth={0.6} />
          <rect x="-33" y="1" width="4.5" height="6" fill={warmAmber} opacity={0.5} />
          <rect x="-23.5" y="1" width="4.5" height="6" fill={warmAmber} opacity={0.85} />
          <rect x="-33" y="11" width="4.5" height="5.5" fill={warmAmber} opacity={0.65} />

          <rect x="-9" y="-12" width="4.8" height="6.2" fill={warmAmber} opacity={0.9} />
          <rect x="4.2" y="-12" width="4.8" height="6.2" fill={warmAmber} opacity={0.62} />
          <rect x="-9" y="-2" width="4.8" height="6.2" fill={deepFill} stroke={fineStroke} strokeWidth={0.6} />
          <rect x="4.2" y="-2" width="4.8" height="6.2" fill={warmAmber} opacity={0.86} />

          <rect x="19" y="-8" width="4.5" height="6" fill={warmAmber} opacity={0.58} />
          <rect x="28.5" y="-8" width="4.5" height="6" fill={warmAmber} opacity={0.82} />
          <rect x="19" y="2" width="4.5" height="6" fill={warmAmber} opacity={0.78} />
          <rect x="28.5" y="2" width="4.5" height="6" fill={deepFill} stroke={fineStroke} strokeWidth={0.6} />
          <rect x="28.5" y="11" width="4.5" height="5.5" fill={warmAmber} opacity={0.64} />

          {/* Portal arqueado de patio interior + insignia discreta de clínica */}
          <path
            d="M-6.5,20 L-6.5,10 A6.5,6.5 0 0,1 6.5,10 L6.5,20 Z"
            fill={deepFill}
            stroke={stroke}
            strokeWidth={1.2}
          />
          <path
            d="M-4,20 L-4,11.5 A4,4 0 0,1 4,11.5 L4,20 Z"
            fill={warmAmber}
            opacity={0.26}
          />
          {/* Pequeña cruz de dispensario junto al portal */}
          <line x1="10.2" y1="11.5" x2="10.2" y2="15.5" stroke={crimson} strokeWidth={1.1} opacity={0.85} />
          <line x1="8.2" y1="13.5" x2="12.2" y2="13.5" stroke={crimson} strokeWidth={1.1} opacity={0.85} />
        </g>
      );

    case 'poddasze':
      return (
        <g>
          {/* Halo cálido discreto del ático clandestino */}
          <circle cx="0" cy="-4" r="28" fill={warmAmber} opacity={0.11} />
          <circle cx="0" cy="-4" r="19" fill={crimson} opacity={0.09} />

          {/* Cornisa inferior del edificio */}
          <line x1="-40" y1="20" x2="40" y2="20" stroke={fineStroke} strokeWidth={1.3} />

          {/* Chimenea del ático con tenue voluta de humo */}
          <path
            d="M26,-34 C28,-38 33,-39 35,-43"
            fill="none"
            stroke="#94a3b8"
            strokeWidth={1}
            strokeLinecap="round"
            opacity={0.32}
          />
          <rect x="21" y="-33" width="7" height="19" fill={deepFill} stroke={stroke} strokeWidth={1.15} />
          <line x1="20" y1="-33" x2="29" y2="-33" stroke={stroke} strokeWidth={1.3} />

          {/* Mansarda elevada en tejado de pizarra */}
          <path
            d="M-38,20 L-33,-6 L-19,-26 L19,-26 L33,-6 L38,20 Z"
            fill={baseFill}
            stroke={stroke}
            strokeWidth={1.4}
            strokeLinejoin="round"
          />
          {/* Textura sutil de tejas de pizarra */}
          <line x1="-26" y1="-16" x2="26" y2="-16" stroke={fineStroke} strokeWidth={0.75} strokeDasharray="4 3" opacity={0.7} />
          <line x1="-31" y1="-6" x2="31" y2="-6" stroke={fineStroke} strokeWidth={0.8} strokeDasharray="5 3" opacity={0.7} />
          <line x1="-35" y1="6" x2="35" y2="6" stroke={fineStroke} strokeWidth={0.75} strokeDasharray="4 4" opacity={0.6} />

          {/* Pequeña buhardilla lateral izquierda */}
          <path
            d="M-29,2 L-29,-7 L-24,-12 L-19,-7 L-19,2 Z"
            fill={roofFill}
            stroke={stroke}
            strokeWidth={1}
          />
          <rect x="-26" y="-5" width="4" height="5" fill={warmAmber} opacity={0.55} />

          {/* Gran ventanal iluminado del taller/escritorio */}
          <path
            d="M-15,12 L-15,-12 L0,-21 L15,-12 L15,12 Z"
            fill={roofFill}
            stroke={stroke}
            strokeWidth={1.35}
            strokeLinejoin="round"
          />
          <rect x="-12" y="-10" width="24" height="19" rx="1.2" fill={warmAmber} opacity={0.86} />
          {/* Gradiente interior sutil mediante velo carmesí */}
          <rect x="-12" y="-10" width="24" height="7" fill={crimson} opacity={0.22} />

          {/* Silueta sutil interior: lámpara colgante, prensa manual y pilas de panfletos */}
          <line x1="-2" y1="-10" x2="-2" y2="-5.5" stroke="#1b1214" strokeWidth={0.9} />
          <path d="M-5.5,-3 L1.5,-3 L-0.5,-5.5 L-3.5,-5.5 Z" fill="#1b1214" />
          {/* Escritorio y prensa tipográfica en silueta */}
          <rect x="-11.5" y="5" width="23" height="4" fill="#1a1114" />
          <circle cx="4.5" cy="1.8" r="3.1" fill="none" stroke="#1a1114" strokeWidth={1.25} />
          <line x1="4.5" y1="1.8" x2="9.5" y2="-1.5" stroke="#1a1114" strokeWidth={1.15} strokeLinecap="round" />
          <rect x="-9.5" y="1" width="5.5" height="4" fill="#1a1114" />

          {/* Parteluz y marcos del ventanal */}
          <line x1="0" y1="-10" x2="0" y2="9" stroke="#2c191c" strokeWidth={0.95} opacity={0.7} />
          <line x1="-12" y1="-1" x2="12" y2="-1" stroke="#2c191c" strokeWidth={0.85} opacity={0.65} />
          <line x1="-16.5" y1="12" x2="16.5" y2="12" stroke={brass} strokeWidth={1.2} opacity={0.8} />
        </g>
      );

    case 'cisne_negro':
      return (
        <g>
          {/* Halo nocturno carmesí y latón */}
          <circle cx="0" cy="-6" r="29" fill={crimson} opacity={0.13} />

          {/* Base */}
          <line x1="-40" y1="20" x2="40" y2="20" stroke={fineStroke} strokeWidth={1.3} />

          {/* Fachada escalonada Art-Déco */}
          <path
            d="M-35,20 L-35,-8 L-24,-8 L-24,-16 L-13,-16 L-13,-22 L13,-22 L13,-16 L24,-16 L24,-8 L35,-8 L35,20 Z"
            fill={baseFill}
            stroke={stroke}
            strokeWidth={1.35}
            strokeLinejoin="round"
          />
          {/* Molduras geométricas verticales Art-Déco en latón */}
          <line x1="-29" y1="-6" x2="-29" y2="19" stroke={brass} strokeWidth={0.75} opacity={0.42} />
          <line x1="-19" y1="-14" x2="-19" y2="-4" stroke={brass} strokeWidth={0.8} opacity={0.48} />
          <line x1="19" y1="-14" x2="19" y2="-4" stroke={brass} strokeWidth={0.8} opacity={0.48} />
          <line x1="29" y1="-6" x2="29" y2="19" stroke={brass} strokeWidth={0.75} opacity={0.42} />
          {/* Abanico geométrico Art-Déco sobre la marquesina */}
          <path
            d="M-11,-7 L0,-19 L11,-7 M-6,-7 L0,-19 L6,-7 M0,-7 L0,-19"
            fill="none"
            stroke={brass}
            strokeWidth={0.75}
            opacity={0.5}
          />

          {/* Emblema minimalista de cisne y media luna en carmesí y latón */}
          <g transform="translate(0, -31)">
            <path
              d="M5.5,-5.5 A7.5,7.5 0 1,0 5.5,5.5 A5.8,5.8 0 1,1 5.5,-5.5 Z"
              fill={brass}
              opacity={0.92}
            />
            <path
              d="M-3,3.5 C1.5,3.5 5.5,1.2 4.5,-2 C3.8,-4 1.5,-4.4 0.8,-2.8 C0.3,-1.6 1.7,-0.4 0.5,1 C-1,2.2 -3.8,1.8 -5.5,3.5 Z"
              fill={crimson}
            />
          </g>

          {/* Marquesina iluminada de cabaret con bombillas sutiles */}
          <path
            d="M-28,-5 L28,-5 L25,2.5 L-25,2.5 Z"
            fill="#2b1217"
            stroke={brass}
            strokeWidth={1.15}
          />
          <line x1="-26" y1="-1.2" x2="26" y2="-1.2" stroke={crimson} strokeWidth={1.2} opacity={0.85} />
          {[-21, -14, -7, 0, 7, 14, 21].map((bx) => (
            <circle key={`bulb-${bx}`} cx={bx} cy="1.2" r="1.05" fill={warmAmber} opacity={0.95} />
          ))}

          {/* Vitrinas laterales iluminadas */}
          <rect x="-27" y="6" width="8" height="10" rx="1" fill={crimson} opacity={0.38} stroke={brass} strokeWidth={0.75} />
          <rect x="19" y="6" width="8" height="10" rx="1" fill={crimson} opacity={0.38} stroke={brass} strokeWidth={0.75} />

          {/* Cortinajes arqueados de entrada */}
          <path
            d="M-12,20 L-12,11 A12,10 0 0,1 12,11 L12,20 Z"
            fill={warmAmber}
            opacity={0.3}
            stroke={brass}
            strokeWidth={1.1}
          />
          {/* Cortinas carmesí recogidas a ambos lados */}
          <path d="M-12,20 L-12,11 Q-7,11 -4,20 Z" fill={crimson} opacity={0.82} />
          <path d="M12,20 L12,11 Q7,11 4,20 Z" fill={crimson} opacity={0.82} />
          <path d="M-11.5,11 Q-5,14 -3.5,20 M11.5,11 Q5,14 3.5,20" fill="none" stroke={brass} strokeWidth={0.7} opacity={0.7} />
        </g>
      );
  }
}

interface BubbleDescriptor {
  label: string;
  toneClass: string;
  icon: typeof Hammer;
  excerpt: string | null;
}

function getActionBubbleDescriptor(
  actionType: ActionType | null,
  revealedSecret: boolean,
  excerpt: string | null,
): BubbleDescriptor | null {
  if (revealedSecret) {
    return {
      label: '¡Secreto!',
      toneClass:
        'border-rose-400/80 bg-[#2c1014]/95 text-rose-100 shadow-[0_6px_18px_rgba(190,45,55,0.45)]',
      icon: AlertTriangle,
      excerpt,
    };
  }
  if (!actionType) return null;

  switch (actionType) {
    case 'trabajar':
      return {
        label: 'Trabaja',
        toneClass: 'border-amber-400/65 bg-[#231a0d]/95 text-amber-200',
        icon: Hammer,
        excerpt,
      };
    case 'comerciar':
      return {
        label: 'Comercia',
        toneClass: 'border-amber-400/65 bg-[#231a0d]/95 text-amber-200',
        icon: Scale,
        excerpt,
      };
    case 'prestar':
      return {
        label: 'Presta',
        toneClass: 'border-emerald-400/65 bg-[#0e2219]/95 text-emerald-200',
        icon: HandCoins,
        excerpt,
      };
    case 'compartir':
      return {
        label: 'Comparte',
        toneClass: 'border-emerald-400/65 bg-[#0e2219]/95 text-emerald-200',
        icon: HeartHandshake,
        excerpt,
      };
    case 'robar':
      return {
        label: '¡Roba!',
        toneClass: 'border-rose-400/75 bg-[#2c1014]/95 text-rose-200',
        icon: Skull,
        excerpt,
      };
    case 'delatar':
      return {
        label: '¡Delata!',
        toneClass: 'border-rose-400/75 bg-[#2c1014]/95 text-rose-200',
        icon: Megaphone,
        excerpt,
      };
    case 'predicar_agitar':
      return {
        label: 'Predica/Agita',
        toneClass: 'border-fuchsia-400/70 bg-[#291024]/95 text-fuchsia-200',
        icon: Flame,
        excerpt,
      };
    case 'observar':
      return {
        label: 'Observa',
        toneClass: 'border-slate-400/60 bg-slate-900/95 text-slate-200',
        icon: Eye,
        excerpt,
      };
  }
}

function computeSafeBubblePercent(
  tokenX: number,
  tokenY: number,
  districtCenter: Point2D,
  indexInDistrict: number,
  occupantsCount: number,
): { leftPct: number; topPct: number } {
  const staggerRow = indexInDistrict % 2;
  const horizNudge = occupantsCount > 1 ? ((indexInDistrict % 3) - 1) * 18 : 0;
  let bx = tokenX + horizNudge;
  let by = tokenY < 105 ? tokenY + 34 + staggerRow * 18 : tokenY - 34 - staggerRow * 18;

  for (const bridge of BRIDGES) {
    const halfW = bridge.labelWidth / 2 + 42;
    const halfH = 22;
    if (Math.abs(bx - bridge.labelX) < halfW && Math.abs(by - bridge.labelY) < halfH) {
      by = by < bridge.labelY ? bridge.labelY - halfH : bridge.labelY + halfH;
    }
  }

  const plaqueY = districtCenter.y + 38;
  if (Math.abs(bx - districtCenter.x) < 76 && Math.abs(by - plaqueY) < 20) {
    by = tokenY <= plaqueY ? plaqueY - 22 : plaqueY + 22;
  }

  return {
    leftPct: clamp((bx / VIEWBOX_WIDTH) * 100, 8, 92),
    topPct: clamp((by / VIEWBOX_HEIGHT) * 100, 8, 92),
  };
}

function formatSignedTrust(val: number): string {
  const r = Math.round(val);
  return r >= 0 ? `+${r}` : `${r}`;
}

export function DistrictMap() {
  const districts = useLedgerStore((s) => s.districts);
  const characters = useLedgerStore((s) => s.characters);
  const activeTimeline = useLedgerStore((s) => s.activeTimeline);
  const thinkingAgents = useLedgerStore((s) => s.thinkingAgents);
  const liveDecisions = useLedgerStore((s) => s.liveDecisions);
  const isRunningTurn = useLedgerStore((s) => s.isRunningTurn);
  const replayBubblesNonce = useLedgerStore((s) => s.replayBubblesNonce);
  const keepBubblesVisible = useLedgerStore((s) => s.keepBubblesVisible);
  const triggerReplayBubbles = useLedgerStore((s) => s.triggerReplayBubbles);
  const toggleKeepBubblesVisible = useLedgerStore((s) => s.toggleKeepBubblesVisible);
  const selectedDistrictId = useLedgerStore((s) => s.selectedDistrictId);
  const selectedCharacterId = useLedgerStore((s) => s.selectedCharacterId);
  const setSelectedDistrict = useLedgerStore((s) => s.setSelectedDistrict);
  const setSelectedCharacter = useLedgerStore((s) => s.setSelectedCharacter);

  const stageWrapperRef = useRef<HTMLDivElement | null>(null);
  const [stageBox, setStageBox] = useState<{ width: number; height: number } | null>(null);
  const [hoveredCharId, setHoveredCharId] = useState<string | null>(null);
  const [expiredBubbleEpoch, setExpiredBubbleEpoch] = useState<string | null>(null);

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
      indexInDistrict: number;
      occupantsCount: number;
    }> = [];

    (Object.keys(agentsByDistrict) as DistrictId[]).forEach((districtId) => {
      const occupants = agentsByDistrict[districtId];
      const center = districtPositions[districtId];
      const offsets = getCollisionFreeOffsets(occupants.length);

      occupants.forEach((entry, index) => {
        const offset = offsets[index] ?? { x: 0, y: -78 };
        const safePoint = avoidMapLandmarks({
          x: center.x + offset.x,
          y: center.y + offset.y,
        });
        list.push({
          char: entry.char,
          state: entry.state,
          districtId,
          districtCenter: center,
          x: safePoint.x,
          y: safePoint.y,
          indexInDistrict: index,
          occupantsCount: occupants.length,
        });
      });
    });

    return list;
  }, [agentsByDistrict, districtPositions]);

  const districtNameById = useMemo(() => {
    const map = new Map<DistrictId, string>();
    for (const d of effectiveDistricts) {
      map.set(d.id, d.name);
    }
    return map;
  }, [effectiveDistricts]);

  const liveDecisionByActor = useMemo(() => {
    const map = new Map<string, (typeof liveDecisions)[number]>();
    for (const item of liveDecisions) {
      map.set(item.actor_id, item);
    }
    return map;
  }, [liveDecisions]);

  const latestEventByActor = useMemo(() => {
    const map = new Map<string, NonNullable<typeof latestTurn>['events'][number]>();
    if (!latestTurn) return map;
    for (const ev of latestTurn.events) {
      if (ev.event_kind === 'decision' && ev.actor_id) {
        map.set(ev.actor_id, ev);
      }
    }
    return map;
  }, [latestTurn]);

  const bubblesByCharId = useMemo(() => {
    const map = new Map<string, BubbleDescriptor>();
    for (const placement of tokenPlacements) {
      const charId = placement.char.id;
      const live = liveDecisionByActor.get(charId);
      if (live) {
        const desc = getActionBubbleDescriptor(
          live.decision.action_type,
          false,
          live.decision.monologue || live.decision.reasoning_tag,
        );
        if (desc) map.set(charId, desc);
        continue;
      }

      const ev = latestEventByActor.get(charId);
      if (ev) {
        const desc = getActionBubbleDescriptor(
          ev.action_type,
          ev.revealed_secret,
          ev.monologue || ev.resolution_text,
        );
        if (desc) map.set(charId, desc);
        continue;
      }

      if (placement.state?.last_action) {
        const desc = getActionBubbleDescriptor(
          placement.state.last_action,
          false,
          null,
        );
        if (desc) map.set(charId, desc);
      }
    }
    return map;
  }, [tokenPlacements, liveDecisionByActor, latestEventByActor]);

  const hasAnyBubbles = bubblesByCharId.size > 0;
  const bubbleEpochKey = `${activeTimeline?.id ?? 'none'}:${latestTurn?.turn_number ?? -1}:${replayBubblesNonce}:${liveDecisions.length}:${keepBubblesVisible ? 'pin' : 'auto'}`;
  const bubblesVisible =
    hasAnyBubbles && (keepBubblesVisible || isRunningTurn || expiredBubbleEpoch !== bubbleEpochKey);

  useEffect(() => {
    if (!hasAnyBubbles || keepBubblesVisible || isRunningTurn) {
      return;
    }
    const timer = window.setTimeout(() => {
      setExpiredBubbleEpoch(bubbleEpochKey);
    }, 7000);
    return () => window.clearTimeout(timer);
  }, [hasAnyBubbles, keepBubblesVisible, isRunningTurn, bubbleEpochKey]);

  const hoveredPlacement = useMemo(
    () => (hoveredCharId ? tokenPlacements.find((p) => p.char.id === hoveredCharId) ?? null : null),
    [hoveredCharId, tokenPlacements],
  );

  const hoveredDetails = useMemo(() => {
    if (!hoveredPlacement) return null;
    const { char, state, districtId, x, y } = hoveredPlacement;
    const zlotys = state?.zlotys ?? char.initial_zlotys;
    const rations = state?.rations ?? char.initial_rations;
    const activeDebts = (latestTurn?.world_state.debts ?? []).filter(
      (d) => !d.paid && (d.debtor_id === char.id || d.creditor_id === char.id),
    );
    const owedTotal = activeDebts
      .filter((d) => d.debtor_id === char.id)
      .reduce((acc, d) => acc + d.amount, 0);
    const creditTotal = activeDebts
      .filter((d) => d.creditor_id === char.id)
      .reduce((acc, d) => acc + d.amount, 0);
    const totalDebtVolume = owedTotal + creditTotal;

    const trustRow = latestTurn?.world_state.trust_matrix[char.id] ?? {};
    const activeIds =
      activeTimeline?.active_character_ids.filter((id) => id !== char.id) ??
      characters.filter((c) => c.id !== char.id).map((c) => c.id);

    let bestAlly: { name: string; score: number } | null = null;
    let worstRival: { name: string; score: number } | null = null;
    for (const otherId of activeIds) {
      const score = trustRow[otherId] ?? 0;
      const otherName = characterMap.get(otherId)?.short_name ?? otherId;
      if (!bestAlly || score > bestAlly.score) {
        bestAlly = { name: otherName, score };
      }
      if (!worstRival || score < worstRival.score) {
        worstRival = { name: otherName, score };
      }
    }

    const live = liveDecisionByActor.get(char.id);
    const ev = latestEventByActor.get(char.id);
    const bubble = bubblesByCharId.get(char.id);
    const rawExcerpt =
      live?.decision.monologue ||
      ev?.monologue ||
      ev?.resolution_text ||
      (bubble ? `Acción: ${bubble.label}` : null) ||
      char.quote;

    const xPct = (x / VIEWBOX_WIDTH) * 100;
    const yPct = (y / VIEWBOX_HEIGHT) * 100;
    const placeLeft = xPct > 62;
    const placeAbove = yPct > 55;

    return {
      char,
      state,
      districtName: districtNameById.get(districtId) ?? districtId,
      zlotys,
      rations,
      owedTotal,
      creditTotal,
      totalDebtVolume,
      bestAlly,
      worstRival,
      excerpt: rawExcerpt,
      placeLeft,
      placeAbove,
      xPct,
      yPct,
    };
  }, [
    hoveredPlacement,
    latestTurn,
    activeTimeline,
    characters,
    characterMap,
    liveDecisionByActor,
    latestEventByActor,
    bubblesByCharId,
    districtNameById,
  ]);

  const breadPrice = latestTurn?.world_state.bread_price ?? 0;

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
                  <stop offset="0%" stopColor="#ffcf75" stopOpacity="0.56" />
                  <stop offset="40%" stopColor="#d99b43" stopOpacity="0.16" />
                  <stop offset="100%" stopColor="#d99b43" stopOpacity="0" />
                </radialGradient>

                <radialGradient id="barge-lantern-glow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#ffe196" stopOpacity="0.9" />
                  <stop offset="45%" stopColor="#e5a74a" stopOpacity="0.32" />
                  <stop offset="100%" stopColor="#d99b43" stopOpacity="0" />
                </radialGradient>

                <linearGradient id="vistula-water" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#0c1926" />
                  <stop offset="35%" stopColor="#14293d" />
                  <stop offset="68%" stopColor="#162e44" />
                  <stop offset="100%" stopColor="#0b1723" />
                </linearGradient>

                <linearGradient id="vistula-deep-channel" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#09131e" />
                  <stop offset="50%" stopColor="#0e2030" />
                  <stop offset="100%" stopColor="#09131e" />
                </linearGradient>

                <radialGradient id="map-vignette" cx="50%" cy="50%" r="72%">
                  <stop offset="55%" stopColor="#000000" stopOpacity="0" />
                  <stop offset="100%" stopColor="#030508" stopOpacity="0.72" />
                </radialGradient>

                {/* Curva despejada del rótulo RÍO VÍSTULA entre Most Kierbedzia y Most Poniatowskiego */}
                <path id="vistula-label-curve" d="M 636,304 Q 730,295 822,308" />

                {/* Canal sur despejado para la barcaza nocturna */}
                <path
                  id="vistula-barge-route"
                  d="M -35,349 C 165,295 335,367 550,326 C 765,285 955,365 1195,308"
                />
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

              {/* Silueta nocturna del río Vístula, corrientes y reflejos vivos */}
              <g>
                {/* Ribera de mampostería / malecones tenues */}
                <path
                  d="M-30,338 C165,284 335,356 550,314 C765,272 955,354 1190,296"
                  fill="none"
                  stroke="#24384c"
                  strokeWidth="86"
                  strokeLinecap="round"
                  opacity="0.38"
                />
                <path
                  d="M-30,338 C165,284 335,356 550,314 C765,272 955,354 1190,296"
                  fill="none"
                  stroke="#42586e"
                  strokeWidth="68"
                  strokeLinecap="round"
                  opacity="0.28"
                />
                {/* Cauce principal */}
                <path
                  d="M-30,338 C165,284 335,356 550,314 C765,272 955,354 1190,296"
                  fill="none"
                  stroke="url(#vistula-water)"
                  strokeWidth="64"
                  strokeLinecap="round"
                />
                {/* Canal profundo central */}
                <path
                  d="M-30,338 C165,284 335,356 550,314 C765,272 955,354 1190,296"
                  fill="none"
                  stroke="url(#vistula-deep-channel)"
                  strokeWidth="30"
                  strokeLinecap="round"
                  opacity="0.62"
                />
                {/* Corrientes y ondas sutiles */}
                <path
                  d="M-20,324 C170,272 340,343 555,301 C770,260 960,341 1185,284"
                  fill="none"
                  stroke="#5b88ad"
                  strokeWidth="1.1"
                  strokeDasharray="16 14"
                  opacity="0.42"
                >
                  <animate
                    attributeName="stroke-dashoffset"
                    from="0"
                    to="-60"
                    dur="14s"
                    repeatCount="indefinite"
                  />
                </path>
                <path
                  d="M-20,351 C160,297 330,368 545,327 C760,285 950,366 1185,309"
                  fill="none"
                  stroke="#2f5678"
                  strokeWidth="1.05"
                  strokeDasharray="12 16"
                  opacity="0.58"
                >
                  <animate
                    attributeName="stroke-dashoffset"
                    from="0"
                    to="-56"
                    dur="18s"
                    repeatCount="indefinite"
                  />
                </path>
                <path
                  d="M70,314 Q145,304 215,314 M350,325 Q435,329 512,315 M935,321 Q1018,325 1104,311"
                  fill="none"
                  stroke="#8bb7d9"
                  strokeWidth="0.9"
                  strokeDasharray="6 10"
                  opacity="0.34"
                >
                  <animate
                    attributeName="opacity"
                    values="0.22;0.42;0.22"
                    dur="6.5s"
                    repeatCount="indefinite"
                  />
                </path>

                {/* Reflejos cálidos temblorosos de los faroles ribereños sobre el agua */}
                <g pointerEvents="none">
                  {WATER_REFLECTIONS.map((ref, idx) => (
                    <g key={`water-ref-${idx}`} transform={`translate(${ref.x}, ${ref.y})`}>
                      <line
                        x1={-ref.width / 2}
                        y1="0"
                        x2={ref.width / 2}
                        y2="0"
                        stroke="#ffcf75"
                        strokeWidth="1.4"
                        strokeLinecap="round"
                        opacity="0.34"
                      >
                        <animate
                          attributeName="opacity"
                          values="0.18;0.44;0.22;0.38;0.18"
                          dur={ref.dur}
                          repeatCount="indefinite"
                        />
                      </line>
                      <line
                        x1={-ref.width / 3}
                        y1="4"
                        x2={ref.width / 3}
                        y2="4"
                        stroke="#d99b43"
                        strokeWidth="1.05"
                        strokeLinecap="round"
                        opacity="0.26"
                      >
                        <animate
                          attributeName="opacity"
                          values="0.14;0.34;0.16;0.3;0.14"
                          dur={ref.dur}
                          repeatCount="indefinite"
                        />
                      </line>
                      <line
                        x1={-ref.width / 5}
                        y1="7.5"
                        x2={ref.width / 5}
                        y2="7.5"
                        stroke="#c99348"
                        strokeWidth="0.85"
                        strokeLinecap="round"
                        opacity="0.2"
                      />
                    </g>
                  ))}
                </g>

                {/* Rótulo único y despejado del RÍO VÍSTULA siguiendo la curva del agua */}
                <text
                  fill="#7ca3c4"
                  opacity="0.68"
                  fontSize="11.5"
                  letterSpacing="6.5"
                  fontFamily="serif"
                  fontStyle="italic"
                >
                  <textPath href="#vistula-label-curve" startOffset="50%" textAnchor="middle">
                    RÍO VÍSTULA
                  </textPath>
                </text>

                {/* Pequeña barcaza nocturna navegando suavemente bajo los puentes */}
                <g pointerEvents="none">
                  <animateMotion
                    dur="64s"
                    begin="-22s"
                    repeatCount="indefinite"
                    rotate="auto"
                  >
                    <mpath href="#vistula-barge-route" />
                  </animateMotion>
                  {/* Estela sutil tras la popa */}
                  <path
                    d="M-12,0 L-22,-2.6 M-12,0 L-22,2.6"
                    fill="none"
                    stroke="#8bb7d9"
                    strokeWidth="0.7"
                    opacity="0.34"
                  />
                  {/* Casco de la barcaza */}
                  <path
                    d="M-11,-2.6 L7,-2.6 L11.5,0 L7,2.6 L-11,2.6 Z"
                    fill="#18212d"
                    stroke="#6c8098"
                    strokeWidth="0.8"
                  />
                  {/* Lona de carga y caseta de popa */}
                  <rect x="-5" y="-1.7" width="8.5" height="3.4" rx="0.8" fill="#243040" />
                  <rect x="-9.5" y="-1.4" width="3" height="2.8" rx="0.4" fill="#131b25" />
                  {/* Diminuta luz ámbar de proa */}
                  <circle cx="10.2" cy="0" r="7.5" fill="url(#barge-lantern-glow)" />
                  <circle cx="10.2" cy="0" r="1.45" fill="#ffe5a3" />
                </g>
              </g>

              {/* Tres puentes de hierro remachado con estribos de piedra y celosía nítida */}
              {BRIDGES.map((bridge) => (
                <g key={bridge.name}>
                  <g transform={`translate(${bridge.x}, ${bridge.y}) rotate(${bridge.rot})`}>
                    {/* Sombra del tablero sobre el agua */}
                    <rect
                      x="-20"
                      y="-40"
                      width="40"
                      height="80"
                      rx="2"
                      fill="#05090e"
                      opacity="0.46"
                    />

                    {/* Estribo norte de piedra con sillares */}
                    <path
                      d="M-22,-51 L22,-51 L20,-39 L-20,-39 Z"
                      fill="#212b38"
                      stroke="#6d7e92"
                      strokeWidth="1.2"
                    />
                    <line x1="-18" y1="-45" x2="18" y2="-45" stroke="#3c4c60" strokeWidth="0.8" />
                    <line x1="-7" y1="-51" x2="-7" y2="-39" stroke="#3c4c60" strokeWidth="0.75" />
                    <line x1="7" y1="-51" x2="7" y2="-39" stroke="#3c4c60" strokeWidth="0.75" />
                    <line x1="-22" y1="-51" x2="22" y2="-51" stroke="#b6a78d" strokeWidth="0.9" opacity="0.45" />

                    {/* Estribo sur de piedra con sillares */}
                    <path
                      d="M-20,39 L20,39 L22,51 L-22,51 Z"
                      fill="#212b38"
                      stroke="#6d7e92"
                      strokeWidth="1.2"
                    />
                    <line x1="-18" y1="45" x2="18" y2="45" stroke="#3c4c60" strokeWidth="0.8" />
                    <line x1="-7" y1="39" x2="-7" y2="51" stroke="#3c4c60" strokeWidth="0.75" />
                    <line x1="7" y1="39" x2="7" y2="51" stroke="#3c4c60" strokeWidth="0.75" />
                    <line x1="-22" y1="51" x2="22" y2="51" stroke="#b6a78d" strokeWidth="0.9" opacity="0.45" />

                    {/* Tablero metálico central */}
                    <rect
                      x="-17"
                      y="-41"
                      width="34"
                      height="82"
                      rx="1.5"
                      fill="#151d28"
                      stroke="#687c94"
                      strokeWidth="1.5"
                    />

                    {/* Calzada interior */}
                    <rect x="-12.5" y="-41" width="25" height="82" fill="#101721" opacity="0.85" />
                    <line
                      x1="0"
                      y1="-39"
                      x2="0"
                      y2="39"
                      stroke="#4b5e76"
                      strokeWidth="0.75"
                      strokeDasharray="4 4"
                      opacity="0.6"
                    />

                    {/* Travesaños y celosía nítida de hierro remachado */}
                    {[-40, -20, 0, 20, 40].map((ty) => (
                      <line
                        key={`beam-${ty}`}
                        x1="-17"
                        y1={ty}
                        x2="17"
                        y2={ty}
                        stroke="#7288a2"
                        strokeWidth="1"
                        opacity="0.72"
                      />
                    ))}
                    <path
                      d="M-16.5,-40 L16.5,-20 L-16.5,0 L16.5,20 L-16.5,40 M16.5,-40 L-16.5,-20 L16.5,0 L-16.5,20 L16.5,40"
                      fill="none"
                      stroke="#89a0ba"
                      strokeWidth="0.95"
                      opacity="0.74"
                    />

                    {/* Vigas laterales con filo de latón y remaches */}
                    <line x1="-17" y1="-41" x2="-17" y2="41" stroke="#c99348" strokeWidth="0.95" opacity="0.55" />
                    <line x1="17" y1="-41" x2="17" y2="41" stroke="#c99348" strokeWidth="0.95" opacity="0.55" />
                    {[-30, -10, 10, 30].map((ry) => (
                      <g key={`rivet-${ry}`} fill="#d7ab67" opacity="0.72">
                        <circle cx="-15" cy={ry} r="0.85" />
                        <circle cx="15" cy={ry} r="0.85" />
                      </g>
                    ))}
                  </g>

                  {/* Placa horizontal nítida del puente sobre el estribo norte (fuera del cauce) */}
                  <g transform={`translate(${bridge.labelX}, ${bridge.labelY})`} pointerEvents="none">
                    <rect
                      x={-bridge.labelWidth / 2}
                      y="-9"
                      width={bridge.labelWidth}
                      height="18"
                      rx="3"
                      fill="#0b0f16"
                      fillOpacity="0.9"
                      stroke="#c99348"
                      strokeOpacity="0.4"
                      strokeWidth="0.9"
                    />
                    <circle
                      cx={-bridge.labelWidth / 2 + 4}
                      cy="0"
                      r="0.9"
                      fill="#c99348"
                      opacity="0.65"
                    />
                    <circle
                      cx={bridge.labelWidth / 2 - 4}
                      cy="0"
                      r="0.9"
                      fill="#c99348"
                      opacity="0.65"
                    />
                    <text
                      x="0"
                      y="3.1"
                      textAnchor="middle"
                      fill="#d8cbb4"
                      fontSize="9"
                      fontFamily="monospace"
                      letterSpacing="0.25"
                    >
                      {bridge.name}
                    </text>
                  </g>
                </g>
              ))}

              {/* Faroles de gas ámbar */}
              {GASLIGHT_LAMPS.map((lamp, idx) => (
                <g key={`lamp-${idx}`} pointerEvents="none">
                  <circle cx={lamp.x} cy={lamp.y} r="36" fill="url(#amber-gaslight)" />
                  <circle cx={lamp.x} cy={lamp.y} r="2.1" fill="#ffe29a" opacity="0.92" />
                </g>
              ))}

              {/* Rosa de los vientos discreta de latón en esquina inferior izquierda despejada */}
              <g
                transform={`translate(${COMPASS_CENTER.x}, ${COMPASS_CENTER.y})`}
                pointerEvents="none"
                opacity="0.78"
              >
                <circle
                  r="24"
                  fill="#0b0f16"
                  fillOpacity="0.58"
                  stroke="#c99348"
                  strokeOpacity="0.34"
                  strokeWidth="0.9"
                />
                <circle
                  r="19.5"
                  fill="none"
                  stroke="#c99348"
                  strokeOpacity="0.24"
                  strokeWidth="0.7"
                  strokeDasharray="2 3"
                />
                {/* Puntas secundarias */}
                <path
                  d="M0,-12 L2.5,-2.5 L12,0 L2.5,2.5 L0,12 L-2.5,2.5 L-12,0 L-2.5,-2.5 Z"
                  fill="#7c633c"
                  opacity="0.45"
                  transform="rotate(45)"
                />
                {/* Puntas cardinales principales */}
                <path d="M0,-19 L3.2,-3.2 L0,0 Z" fill="#e7b463" />
                <path d="M0,-19 L-3.2,-3.2 L0,0 Z" fill="#a87b3b" />
                <path d="M0,19 L3.2,3.2 L0,0 L-3.2,3.2 Z" fill="#6f5836" stroke="#c99348" strokeOpacity="0.4" strokeWidth="0.5" />
                <path d="M19,0 L3.2,3.2 L0,0 L3.2,-3.2 Z" fill="#7d643d" stroke="#c99348" strokeOpacity="0.4" strokeWidth="0.5" />
                <path d="M-19,0 L-3.2,3.2 L0,0 L-3.2,-3.2 Z" fill="#6f5836" stroke="#c99348" strokeOpacity="0.4" strokeWidth="0.5" />
                <circle r="2.1" fill="#0b0f16" stroke="#e7b463" strokeWidth="0.9" />

                <text
                  x="0"
                  y="-27"
                  textAnchor="middle"
                  fill="#e7b463"
                  fontSize="8.5"
                  fontFamily="serif"
                  fontWeight="600"
                >
                  N
                </text>
                <text
                  x="0"
                  y="33"
                  textAnchor="middle"
                  fill="#b69866"
                  fontSize="8"
                  fontFamily="serif"
                >
                  S
                </text>
                <text
                  x="29.5"
                  y="3"
                  textAnchor="middle"
                  fill="#b69866"
                  fontSize="8"
                  fontFamily="serif"
                >
                  E
                </text>
                <text
                  x="-29.5"
                  y="3"
                  textAnchor="middle"
                  fill="#b69866"
                  fontSize="8"
                  fontFamily="serif"
                >
                  O
                </text>
              </g>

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
                    {/* Medallón táctico de distrito */}
                    <circle
                      r={isSelected ? 54 : 46}
                      fill={
                        district.is_chaos_landmark
                          ? isSelected
                            ? 'rgba(180,59,55,0.17)'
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
                    <g transform="translate(0, 38)">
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
                      <g transform="translate(-43, -36)">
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
                      <g transform="translate(43, -36)">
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
                const isCriticalScarcity =
                  state !== null &&
                  (state.rations <= 0 || (breadPrice > 0 && state.zlotys < breadPrice));
                const hasRecentActivity =
                  liveDecisionByActor.has(char.id) ||
                  latestEventByActor.has(char.id) ||
                  Boolean(state?.last_action);

                return (
                  <motion.button
                    key={char.id}
                    type="button"
                    onMouseEnter={() => setHoveredCharId(char.id)}
                    onMouseLeave={() =>
                      setHoveredCharId((prev) => (prev === char.id ? null : prev))
                    }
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

                      {isCriticalScarcity && (
                        <span
                          className="absolute -left-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full border border-amber-300/70 bg-[#5c1e16] text-amber-200 shadow"
                          title="Escasez crítica (sin raciones o sin zł para pan)"
                        >
                          <AlertCircle className="h-2.5 w-2.5" />
                        </span>
                      )}

                      {hasRecentActivity && !isThinking && (
                        <span
                          className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border border-[#0b0f16] bg-emerald-400 shadow"
                          title="Actividad reciente en el turno"
                        />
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

            {/* Burbujas flotantes de acción sobre los personajes */}
            <div className="pointer-events-none absolute inset-0 z-30">
              <AnimatePresence>
                {bubblesVisible &&
                  tokenPlacements.map(
                    ({ char, districtCenter, x, y, indexInDistrict, occupantsCount }) => {
                      const bubble = bubblesByCharId.get(char.id);
                      if (!bubble) return null;
                      const Icon = bubble.icon;
                      const pos = computeSafeBubblePercent(
                        x,
                        y,
                        districtCenter,
                        indexInDistrict,
                        occupantsCount,
                      );

                      return (
                        <motion.div
                          key={`bubble-${char.id}-${bubble.label}`}
                          initial={{ opacity: 0, y: 6, scale: 0.88 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: -4, scale: 0.92 }}
                          transition={{ duration: 0.28, ease: 'easeOut' }}
                          style={{
                            left: `${pos.leftPct}%`,
                            top: `${pos.topPct}%`,
                            transform: 'translate(-50%, -50%)',
                          }}
                          className={cn(
                            'absolute inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium shadow-md backdrop-blur-sm',
                            bubble.toneClass,
                          )}
                        >
                          <Icon className="h-2.5 w-2.5 shrink-0" />
                          <span>{bubble.label}</span>
                        </motion.div>
                      );
                    },
                  )}
              </AnimatePresence>
            </div>

            {/* Tarjeta flotante rápida al pasar el cursor por una ficha */}
            <AnimatePresence>
              {hoveredDetails && (
                <motion.div
                  key={`hover-card-${hoveredDetails.char.id}`}
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.14 }}
                  style={{
                    ...(hoveredDetails.placeLeft
                      ? { right: `${clamp(100 - hoveredDetails.xPct + 3, 2, 70)}%` }
                      : { left: `${clamp(hoveredDetails.xPct + 3, 2, 70)}%` }),
                    ...(hoveredDetails.placeAbove
                      ? { bottom: `${clamp(100 - hoveredDetails.yPct - 3, 2, 64)}%` }
                      : { top: `${clamp(hoveredDetails.yPct - 3, 2, 64)}%` }),
                  }}
                  className="pointer-events-none absolute z-40 w-[272px] max-w-[86%] rounded-md border border-[#c99348]/45 bg-[#0e1218]/96 p-3 text-left shadow-[0_18px_42px_rgba(0,0,0,0.85)] backdrop-blur-md"
                >
                  <div className="flex items-start justify-between gap-2 border-b border-[#b6a78d]/15 pb-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <CharacterEmblem
                        characterId={hoveredDetails.char.id}
                        isChaos={hoveredDetails.char.is_chaos}
                        size={30}
                      />
                      <div className="min-w-0">
                        <div className="truncate font-serif text-sm font-semibold text-[#f3e6cf]">
                          {hoveredDetails.char.name}
                        </div>
                        <div className="truncate text-[11px] text-[#b6a78d]">
                          {hoveredDetails.char.role}
                        </div>
                      </div>
                    </div>
                    <span className="shrink-0 rounded border border-[#b6a78d]/25 bg-[#171b23] px-1.5 py-0.5 font-mono text-[9.5px] text-[#d8cbb4]">
                      {hoveredDetails.districtName}
                    </span>
                  </div>

                  <div className="mt-1.5 truncate font-mono text-[10px] text-[#c99348]">
                    {hoveredDetails.char.ethical_doctrine}
                  </div>

                  <div className="mt-2 grid grid-cols-3 gap-1.5 font-mono text-[10.5px]">
                    <div className="rounded border border-[#b6a78d]/15 bg-[#131821] px-1.5 py-1">
                      <div className="flex items-center gap-1 text-[9px] uppercase text-[#b6a78d]/75">
                        <Coins className="h-2.5 w-2.5 text-[#c99348]" />
                        Złotys
                      </div>
                      <div className="font-semibold tabular-nums text-[#f2dfb7]">
                        {hoveredDetails.zlotys} zł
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
                          hoveredDetails.rations <= 0 ? 'text-rose-300' : 'text-emerald-200',
                        )}
                      >
                        {hoveredDetails.rations} rac.
                      </div>
                    </div>
                    <div className="rounded border border-[#b6a78d]/15 bg-[#131821] px-1.5 py-1">
                      <div className="flex items-center gap-1 text-[9px] uppercase text-[#b6a78d]/75">
                        <Landmark className="h-2.5 w-2.5 text-amber-300" />
                        Deuda
                      </div>
                      <div className="font-semibold tabular-nums text-amber-200">
                        {hoveredDetails.owedTotal > 0
                          ? `${hoveredDetails.owedTotal} zł`
                          : hoveredDetails.creditTotal > 0
                            ? `+${hoveredDetails.creditTotal} zł`
                            : '0 zł'}
                      </div>
                    </div>
                  </div>

                  <div className="mt-2 flex items-center justify-between gap-2 font-mono text-[10px]">
                    <span className="text-[#b6a78d]/80">Secreto:</span>
                    {hoveredDetails.state?.secret_revealed ? (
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

                  {(hoveredDetails.bestAlly || hoveredDetails.worstRival) && (
                    <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-[#b6a78d]/12 pt-1.5 font-mono text-[9.5px]">
                      {hoveredDetails.bestAlly && (
                        <span className="truncate text-emerald-300">
                          Aliado: {hoveredDetails.bestAlly.name} (
                          {formatSignedTrust(hoveredDetails.bestAlly.score)})
                        </span>
                      )}
                      {hoveredDetails.worstRival && (
                        <span className="truncate text-rose-300">
                          Rival: {hoveredDetails.worstRival.name} (
                          {formatSignedTrust(hoveredDetails.worstRival.score)})
                        </span>
                      )}
                    </div>
                  )}

                  {hoveredDetails.excerpt && (
                    <p className="mt-2 line-clamp-2 border-l-2 border-[#c99348]/45 pl-2 font-serif text-[12px] italic leading-snug text-[#d9ceb8]">
                      «{hoveredDetails.excerpt}»
                    </p>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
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

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!hasAnyBubbles}
              onClick={triggerReplayBubbles}
              className={cn(
                'inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10.5px] transition',
                hasAnyBubbles
                  ? 'border-[#b6a78d]/25 bg-[#151a22] text-[#e7dcc6] hover:border-[#c99348]/60 hover:text-amber-200'
                  : 'cursor-not-allowed border-[#b6a78d]/12 bg-[#11151b] text-[#b6a78d]/40',
              )}
              title="Mostrar nuevamente las burbujas de acción sobre el mapa"
            >
              <RotateCw className="h-3 w-3" />
              <span>Repetir avisos</span>
            </button>

            <button
              type="button"
              onClick={toggleKeepBubblesVisible}
              aria-pressed={keepBubblesVisible}
              className={cn(
                'inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10.5px] transition',
                keepBubblesVisible
                  ? 'border-[#c99348]/70 bg-[#c99348]/20 text-amber-200'
                  : 'border-[#b6a78d]/25 bg-[#151a22] text-[#b6a78d] hover:border-[#c99348]/50 hover:text-[#e7dcc6]',
              )}
              title="Mantener visibles las burbujas de acción sin desvanecimiento"
            >
              <Pin className="h-3 w-3" />
              <span>Fijar avisos</span>
            </button>

            <span className="hidden items-center gap-1.5 text-[10.5px] text-[#b6a78d]/80 xl:inline-flex">
              <Compass className="h-3.5 w-3.5 text-[#c99348]" />
              Clic en distrito o personaje → Inspector (I)
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
