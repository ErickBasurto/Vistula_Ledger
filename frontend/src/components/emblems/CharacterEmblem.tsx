import type { ReactNode } from 'react';

import { cn } from '../../lib/cn';
import type { CharacterDef } from '../../types/api';

export type EmblemKey =
  | 'inspector_scale'
  | 'judicial_gavel'
  | 'archive_quill'
  | 'wheat_loaf'
  | 'clandestine_key'
  | 'shipyard_anchor'
  | 'civic_caduceus'
  | 'broken_owl_book'
  | 'postal_seal'
  | 'coal_pick'
  | 'needle_purse'
  | 'dock_rope'
  | 'ascetic_cross'
  | 'night_swan'
  | 'underground_candelabra'
  | 'incendiary_press';

const EXACT_CHARACTER_EMBLEMS: Record<string, EmblemKey> = {
  tadeusz_kowalski: 'inspector_scale',
  helena_nowak: 'judicial_gavel',
  marek_zielinski: 'archive_quill',
  zofia_wisniewska: 'wheat_loaf',
  wiktor_kaminski: 'clandestine_key',
  stanislaw_lewandowski: 'shipyard_anchor',
  agnieszka_wojcik: 'civic_caduceus',
  janusz_szymanski: 'broken_owl_book',
  katarzyna_dabrowska: 'postal_seal',
  piotr_mazur: 'coal_pick',
  ewa_krawczyk: 'needle_purse',
  borys_kozlowski: 'dock_rope',
  kazimierz_borowski: 'ascetic_cross',
  maximilian_zielony: 'night_swan',
  fiodor_dostoyevski: 'underground_candelabra',
  wanda_kowalczyk: 'incendiary_press',
};

const NON_CHAOS_KEYS: EmblemKey[] = [
  'inspector_scale',
  'judicial_gavel',
  'archive_quill',
  'wheat_loaf',
  'clandestine_key',
  'shipyard_anchor',
  'civic_caduceus',
  'broken_owl_book',
  'postal_seal',
  'coal_pick',
  'needle_purse',
  'dock_rope',
  'ascetic_cross',
];

const CHAOS_KEYS: EmblemKey[] = [
  'night_swan',
  'underground_candelabra',
  'incendiary_press',
];

const KEYWORD_MATCHERS: Array<{ pattern: RegExp; key: EmblemKey }> = [
  { pattern: /(inspect|racion|balanza|comisar|krol|kowal)/i, key: 'inspector_scale' },
  { pattern: /(juez|magistr|mazo|tribunal|sedz)/i, key: 'judicial_gavel' },
  { pattern: /(archiv|secretar|escrib|pluma|kronik|notar)/i, key: 'archive_quill' },
  { pattern: /(panad|harina|espiga|hogaza|piekar|chleb|mlyn)/i, key: 'wheat_loaf' },
  { pattern: /(contraband|llave|mercado_negro|szmug|clandest|tomasz)/i, key: 'clandestine_key' },
  { pattern: /(ancla|astiller|stocz|barco|armador|kapitan|mariner)/i, key: 'shipyard_anchor' },
  { pattern: /(medic|doctor|enferm|botan|caduc|lekark|aptekar)/i, key: 'civic_caduceus' },
  { pattern: /(profes|filosof|bibliotec|buho|libro|uczon|maestr)/i, key: 'broken_owl_book' },
  { pattern: /(carter|postal|correo|sobre|telegraf|liston)/i, key: 'postal_seal' },
  { pattern: /(miner|carbon|pico|wegiel|fogoner|herrero)/i, key: 'coal_pick' },
  { pattern: /(costur|sastre|aguja|lavand|krawc|moned)/i, key: 'needle_purse' },
  { pattern: /(estibad|muelle|soga|cuerda|doker|carga)/i, key: 'dock_rope' },
  { pattern: /(sacerd|cura|padre|monj|ascet|cruz|kosciol|ksiadz)/i, key: 'ascetic_cross' },
  { pattern: /(cisne|cantin|tabern|copa|barman|swan|cabaret)/i, key: 'night_swan' },
  { pattern: /(candelabr|poet|subterr|desvan|poddasz|vela|dramaturg)/i, key: 'underground_candelabra' },
  { pattern: /(imprent|panflet|incendi|agitad|prensa|drukar|rebel)/i, key: 'incendiary_press' },
];

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function resolveEmblemKey(characterId: string, isChaos = false): EmblemKey {
  const exact = EXACT_CHARACTER_EMBLEMS[characterId];
  if (exact) {
    return exact;
  }
  for (const matcher of KEYWORD_MATCHERS) {
    if (matcher.pattern.test(characterId)) {
      return matcher.key;
    }
  }
  const pool = isChaos ? CHAOS_KEYS : NON_CHAOS_KEYS;
  return pool[hashString(characterId) % pool.length];
}

function renderWoodcutGlyph(key: EmblemKey): ReactNode {
  switch (key) {
    case 'inspector_scale':
      return (
        <>
          <path d="M16 4v21M11 25h10M7 9h18" />
          <path d="M7 9l-3 7h6l-3-7zM25 9l-3 7h6l-3-7z" />
          <circle cx="16" cy="6.5" r="1.5" />
          <path d="M12.5 28h7" />
        </>
      );
    case 'judicial_gavel':
      return (
        <>
          <path d="M9 11l6-6 6 6-6 6-6-6z" />
          <path d="M17.5 13.5l8.5 8.5-2 2-8.5-8.5" />
          <path d="M6 26h14M8 23h10" />
          <path d="M11 7l2 2M17 13l2 2" />
        </>
      );
    case 'archive_quill':
      return (
        <>
          <path d="M24 5c-7 1-12 6-14 14l4 4c8-2 13-7 14-14l-4-4z" />
          <path d="M10 19l-4 7 7-4" />
          <path d="M14 15l8-8" />
          <path d="M6 27h19" />
        </>
      );
    case 'wheat_loaf':
      return (
        <>
          <path d="M16 5v22" />
          <path d="M16 8c-3-1-5-3-5-5 3 0 5 2 5 5zM16 8c3-1 5-3 5-5-3 0-5 2-5 5z" />
          <path d="M16 13c-3.5-1-5.5-3-5.5-5 3.5 0 5.5 2 5.5 5zM16 13c3.5-1 5.5-3 5.5-5-3.5 0-5.5 2-5.5 5z" />
          <path d="M7 22c0-3.5 4-5.5 9-5.5s9 2 9 5.5v3H7v-3z" />
          <path d="M11 19l2 2M16 18.5l2 2M21 19l-1.5 2" />
        </>
      );
    case 'clandestine_key':
      return (
        <>
          <circle cx="11" cy="12" r="5" />
          <circle cx="11" cy="12" r="2" />
          <path d="M15.5 14.5L26 25l-2 2-2.5-2.5-2 2-2-2" />
          <path d="M22 21l2.5-2.5" />
        </>
      );
    case 'shipyard_anchor':
      return (
        <>
          <circle cx="16" cy="7" r="2.2" />
          <path d="M16 9.5V26M11 13h10" />
          <path d="M7.5 19c0 5 3.8 7.5 8.5 7.5s8.5-2.5 8.5-7.5" />
          <path d="M6 20l1.5-2.5L10 20M22 20l2.5-2.5L26 20" />
        </>
      );
    case 'civic_caduceus':
      return (
        <>
          <path d="M16 5v22" />
          <path d="M8 9c3 0 5 1.5 8 3 3-1.5 5-3 8-3" />
          <path d="M12 13c4 1 4 4 0 5s-4 4 0 5" />
          <path d="M20 13c-4 1-4 4 0 5s4 4 0 5" />
          <circle cx="16" cy="5.5" r="1.4" />
        </>
      );
    case 'broken_owl_book':
      return (
        <>
          <path d="M6 9l10 2.5L26 9v14l-10 2.5L6 23V9z" />
          <path d="M16 11.5v14" />
          <circle cx="11.5" cy="15.5" r="1.8" />
          <circle cx="20.5" cy="15.5" r="1.8" />
          <path d="M14.5 19.5l1.5 2 1.5-2" />
          <path d="M9 6l2.5 2.5M23 6l-2.5 2.5" />
        </>
      );
    case 'postal_seal':
      return (
        <>
          <rect x="5" y="9" width="22" height="14" rx="1.2" />
          <path d="M5 10l11 7.5L27 10" />
          <circle cx="16" cy="17.5" r="3" />
          <path d="M14.8 17.5h2.4M16 16.3v2.4" />
        </>
      );
    case 'coal_pick':
      return (
        <>
          <path d="M8 9c5-3 11-3 16 0" />
          <path d="M16 7.5L10 26" />
          <path d="M17 24l3-4 4 2 2 4h-9z" />
          <path d="M20 20l2 3" />
        </>
      );
    case 'needle_purse':
      return (
        <>
          <path d="M9 24L23 6" />
          <circle cx="21.5" cy="8" r="1.3" />
          <path d="M10 13c-3 3-4 7-2.5 10.5 1.5 2.5 6.5 2.5 8 0 1.2-2.2.8-5.5-1.5-8.5" />
          <path d="M11 10.5h4.5M8 21.5c3 2.5 6-2 10 0" />
        </>
      );
    case 'dock_rope':
      return (
        <>
          <ellipse cx="16" cy="13" rx="6.5" ry="5" />
          <ellipse cx="16" cy="13" rx="3" ry="2.2" />
          <path d="M10.5 16.5L8 26M21.5 16.5L24 26" />
          <path d="M12.5 18l7-2M12 12l8 2" />
        </>
      );
    case 'ascetic_cross':
      return (
        <>
          <path d="M16 5v22M10 11h12" />
          <path d="M12 27h8" />
          <circle cx="16" cy="11" r="4.5" strokeDasharray="1.8 1.8" />
        </>
      );
    case 'night_swan':
      return (
        <>
          <path d="M10 22c1.5-4 1-7 4-10 1.5-1.5 1.5-4 0-5-2 0-3 1.5-2.5 3" />
          <path d="M8 22h15c-1.5 2.5-4 3.5-7.5 3.5S9.5 24.5 8 22z" />
          <path d="M14 14c3.5 0 6.5 2 8 5.5-2.5.5-5 .5-8-.5" />
          <path d="M21 8l2 2-2 2-2-2 2-2z" />
        </>
      );
    case 'underground_candelabra':
      return (
        <>
          <path d="M16 10v16M11 26h10" />
          <path d="M9 13v4c0 2 3 3 7 3s7-1 7-3v-4" />
          <path d="M9 9.5c0-1.5 1-2.5 1-2.5s1 1 1 2.5a1 1 0 01-2 0z" />
          <path d="M15 7.5c0-1.5 1-2.5 1-2.5s1 1 1 2.5a1 1 0 01-2 0z" />
          <path d="M21 9.5c0-1.5 1-2.5 1-2.5s1 1 1 2.5a1 1 0 01-2 0z" />
        </>
      );
    case 'incendiary_press':
      return (
        <>
          <path d="M7 25h18M9 25V12h14v13" />
          <path d="M12 12V8h8v4M16 5v3M12 6h8" />
          <path d="M13 18c0-2 2-3.5 3-5 1 1.5 3 3 3 5a3 3 0 11-6 0z" />
        </>
      );
  }
}

export interface CharacterEmblemProps {
  characterId?: string;
  character?: Pick<CharacterDef, 'id' | 'is_chaos'>;
  isChaos?: boolean;
  size?: number;
  className?: string;
}

export function CharacterEmblem({
  characterId,
  character,
  isChaos,
  size = 36,
  className,
}: CharacterEmblemProps) {
  const resolvedId = characterId ?? character?.id ?? 'unknown';
  const resolvedChaos = isChaos ?? character?.is_chaos ?? false;
  const emblemKey = resolveEmblemKey(resolvedId, resolvedChaos);

  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center select-none',
        resolvedChaos
          ? '-rotate-6 rounded-full border border-[#c99348]/55 bg-[#8f2d2a] text-[#f3e7d1] shadow-[0_6px_14px_-5px_rgba(143,45,42,0.85),inset_0_1px_2px_rgba(255,220,210,0.28)]'
          : 'rounded-sm border border-[#b6a78d]/30 bg-[#151311] text-[#c99348] shadow-[inset_0_1px_0_rgba(231,220,198,0.06)]',
        className,
      )}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 32 32"
        width={Math.round(size * 0.72)}
        height={Math.round(size * 0.72)}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.45}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {resolvedChaos && (
          <circle
            cx="16"
            cy="16"
            r="14.2"
            stroke="rgba(231, 220, 198, 0.35)"
            strokeWidth={0.85}
            strokeDasharray="2 1.8"
          />
        )}
        {renderWoodcutGlyph(emblemKey)}
      </svg>
    </span>
  );
}
