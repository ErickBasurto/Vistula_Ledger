import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  BookOpen,
  Eye,
  HeartHandshake,
  MapPin,
  Scale,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';

import { cn } from '../../lib/cn';
import { useLedgerStore } from '../../store/useLedgerStore';
import { CharacterEmblem } from '../emblems/CharacterEmblem';

export function CharacterDossierModal() {
  const inspectedCharacterId = useLedgerStore((s) => s.inspectedCharacterId);
  const characters = useLedgerStore((s) => s.characters);
  const districts = useLedgerStore((s) => s.districts);
  const activeTimeline = useLedgerStore((s) => s.activeTimeline);
  const setInspectedCharacter = useLedgerStore((s) => s.setInspectedCharacter);

  const character =
    inspectedCharacterId
      ? characters.find((c) => c.id === inspectedCharacterId) ?? null
      : null;

  useEffect(() => {
    if (!character) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setInspectedCharacter(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [character, setInspectedCharacter]);

  const homeDistrict = character
    ? districts.find((d) => d.id === character.home_district)
    : undefined;

  const latestWorld =
    activeTimeline && activeTimeline.turns.length > 0
      ? activeTimeline.turns[activeTimeline.turns.length - 1].world_state
      : null;
  const liveAgent =
    character && latestWorld ? latestWorld.agents[character.id] ?? null : null;

  return (
    <AnimatePresence>
      {character && (
        <motion.div
          key="dossier-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={() => setInspectedCharacter(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dossier-character-title"
        >
          <motion.div
            key={character.id}
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
            className={cn(
              'archival-panel relative max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-sm p-6 text-[#e7dcc6]',
              character.is_chaos
                ? 'border-[#8f2d2a]/70 shadow-[0_24px_64px_-16px_rgba(143,45,42,0.45)]'
                : 'border-[#c99348]/35',
            )}
          >
            <button
              type="button"
              onClick={() => setInspectedCharacter(null)}
              className="absolute top-4 right-4 rounded-sm border border-[#b6a78d]/25 bg-[#151311] p-1.5 text-[#b6a78d] transition hover:border-[#c99348]/60 hover:text-[#e7dcc6]"
              aria-label="Cerrar expediente"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
              <div className="flex items-center gap-4">
                <CharacterEmblem
                  characterId={character.id}
                  isChaos={character.is_chaos}
                  size={64}
                />
                <div className="sm:hidden">
                  <span className="font-mono text-[10px] uppercase tracking-widest text-[#c99348]">
                    {character.block_label}
                  </span>
                  <h2
                    id="dossier-character-title-mobile"
                    className="font-serif text-2xl font-bold text-[#e7dcc6]"
                  >
                    {character.name}
                  </h2>
                </div>
              </div>

              <div className="min-w-0 flex-1 pr-8">
                <div className="hidden sm:block">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-sm border border-[#b6a78d]/25 bg-[#151311] px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest text-[#b6a78d]">
                      {character.block_label}
                    </span>
                    {character.is_chaos && (
                      <span className="rounded-sm border border-[#8f2d2a] bg-[#8f2d2a]/35 px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest text-[#f3d1cf]">
                        Sello de Caos Extra
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#c99348]">
                      <MapPin className="h-3 w-3" />
                      {homeDistrict?.name ?? character.home_district}
                    </span>
                  </div>
                  <h2
                    id="dossier-character-title"
                    className="mt-1.5 font-serif text-3xl font-bold leading-tight text-[#e7dcc6]"
                  >
                    {character.name}
                  </h2>
                </div>

                <p className="mt-1 text-sm font-medium text-[#c99348]">
                  {character.role} · <span className="text-[#b6a78d]">{character.city_role}</span>
                </p>

                <blockquote className="mt-3 border-l-2 border-[#c99348]/60 pl-3 font-serif text-base italic text-[#e7dcc6]/90">
                  «{character.quote}»
                </blockquote>
              </div>
            </div>

            <div className="archival-rule my-5" />

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="archival-card rounded-sm px-3 py-2">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#b6a78d]">
                  {liveAgent ? 'Złotys actuales' : 'Złotys iniciales'}
                </div>
                <div className="mt-0.5 font-mono text-lg font-semibold text-[#c99348] tabular-nums">
                  {liveAgent ? liveAgent.zlotys : character.initial_zlotys} zł
                </div>
              </div>
              <div className="archival-card rounded-sm px-3 py-2">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#b6a78d]">
                  Raciones
                </div>
                <div className="mt-0.5 font-mono text-lg font-semibold text-[#e7dcc6] tabular-nums">
                  {liveAgent ? liveAgent.rations : character.initial_rations}
                </div>
              </div>
              <div className="archival-card rounded-sm px-3 py-2">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#b6a78d]">
                  Moral
                </div>
                <div className="mt-0.5 font-mono text-lg font-semibold text-[#e7dcc6] tabular-nums">
                  {liveAgent ? liveAgent.morale : character.initial_morale}%
                </div>
              </div>
              <div className="archival-card rounded-sm px-3 py-2">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#b6a78d]">
                  Sospecha
                </div>
                <div
                  className={cn(
                    'mt-0.5 font-mono text-lg font-semibold tabular-nums',
                    (liveAgent ? liveAgent.suspicion : character.initial_suspicion) >= 60
                      ? 'text-[#d96b66]'
                      : 'text-[#e7dcc6]',
                  )}
                >
                  {liveAgent ? liveAgent.suspicion : character.initial_suspicion}%
                </div>
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div className="archival-card flex items-center justify-between rounded-sm px-3 py-2 text-xs">
                <span className="inline-flex items-center gap-1.5 text-[#b6a78d]">
                  <HeartHandshake className="h-3.5 w-3.5 text-[#c99348]" />
                  Altruismo
                </span>
                <span className="font-mono font-medium text-[#e7dcc6] tabular-nums">
                  {Math.round(character.altruism_bias * 100)}%
                </span>
              </div>
              <div className="archival-card flex items-center justify-between rounded-sm px-3 py-2 text-xs">
                <span className="inline-flex items-center gap-1.5 text-[#b6a78d]">
                  <AlertTriangle className="h-3.5 w-3.5 text-[#c99348]" />
                  Tolerancia al riesgo
                </span>
                <span className="font-mono font-medium text-[#e7dcc6] tabular-nums">
                  {Math.round(character.risk_tolerance * 100)}%
                </span>
              </div>
              <div className="archival-card flex items-center justify-between rounded-sm px-3 py-2 text-xs">
                <span className="inline-flex items-center gap-1.5 text-[#b6a78d]">
                  <Eye className="h-3.5 w-3.5 text-[#c99348]" />
                  Vigilancia
                </span>
                <span className="font-mono font-medium text-[#e7dcc6] tabular-nums">
                  {Math.round(character.vigilance * 100)}%
                </span>
              </div>
            </div>

            <div className="mt-5 space-y-4 text-sm leading-relaxed">
              <div className="archival-card rounded-sm p-4">
                <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-[#c99348]">
                  <Scale className="h-3.5 w-3.5" />
                  <span>Doctrina Ética · {character.ethical_doctrine}</span>
                </div>
                <p className="mt-1.5 text-[#e7dcc6]/90">{character.doctrine_summary}</p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="archival-card rounded-sm p-4">
                  <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-[#b6a78d]">
                    <BookOpen className="h-3.5 w-3.5 text-[#c99348]" />
                    <span>Biografía de Posguerra</span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[#e7dcc6]/85">
                    {character.biography}
                  </p>
                </div>

                <div className="archival-card rounded-sm p-4">
                  <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-[#b6a78d]">
                    <Sparkles className="h-3.5 w-3.5 text-[#c99348]" />
                    <span>Psicología y Registro</span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[#e7dcc6]/85">
                    {character.psychology}
                  </p>
                  <p className="mt-2 border-t border-[#b6a78d]/15 pt-2 font-mono text-[11px] text-[#b6a78d]">
                    Voz: {character.voice_style}
                  </p>
                </div>
              </div>

              <div className="archival-card rounded-sm p-4">
                <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-[#b6a78d]">
                  <AlertTriangle className="h-3.5 w-3.5 text-[#c99348]" />
                  <span>Contradicciones Internas</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#e7dcc6]/85">
                  {character.contradictions}
                </p>
              </div>

              <div className="archival-card rounded-sm border-[#8f2d2a]/35 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-[#efb8b5]">
                    <ShieldAlert className="h-3.5 w-3.5 text-[#d96b66]" />
                    <span>Pool de Posibles Secretos</span>
                  </div>
                  {liveAgent && (
                    <span
                      className={cn(
                        'rounded-sm px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider',
                        liveAgent.secret_revealed
                          ? 'bg-[#8f2d2a]/40 text-[#f3d1cf]'
                          : 'bg-[#1c1916] text-[#b6a78d]',
                      )}
                    >
                      {liveAgent.secret_revealed
                        ? 'Secreto expuesto en crónica'
                        : 'Secreto aún oculto'}
                    </span>
                  )}
                </div>
                {liveAgent?.secret_revealed && liveAgent.secret && (
                  <p className="mt-2 rounded-sm border border-[#8f2d2a]/60 bg-[#8f2d2a]/20 px-3 py-2 text-xs text-[#f6dedc]">
                    <strong className="font-mono uppercase tracking-wider">Revelado:</strong>{' '}
                    {liveAgent.secret}
                  </p>
                )}
                <ul className="mt-2.5 space-y-1.5 text-xs text-[#b6a78d]">
                  {character.secret_pool.map((secret, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#8f2d2a]" />
                      <span>{secret}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
