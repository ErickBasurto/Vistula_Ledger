import { useState } from 'react';
import {
  GitBranch,
  Loader2,
  Play,
  ScrollText,
  Search,
  Stamp,
  Users,
} from 'lucide-react';

import { playUiClick } from '../../lib/audio';
import { cn } from '../../lib/cn';
import { useLedgerStore } from '../../store/useLedgerStore';

function toRomanIntensity(intensity: number): string {
  if (intensity <= 1) return 'I';
  if (intensity === 2) return 'II';
  return 'III';
}

export function CommandBar() {
  const activeTimeline = useLedgerStore((s) => s.activeTimeline);
  const timelines = useLedgerStore((s) => s.timelines);
  const activeDrawer = useLedgerStore((s) => s.activeDrawer);
  const isRunningTurn = useLedgerStore((s) => s.isRunningTurn);
  const liveDecisions = useLedgerStore((s) => s.liveDecisions);
  const selectedCharacterId = useLedgerStore((s) => s.selectedCharacterId);
  const selectedDistrictId = useLedgerStore((s) => s.selectedDistrictId);

  const runNextTurn = useLedgerStore((s) => s.runNextTurn);
  const toggleDrawer = useLedgerStore((s) => s.toggleDrawer);

  const latestTurn =
    activeTimeline && activeTimeline.turns.length > 0
      ? activeTimeline.turns[activeTimeline.turns.length - 1]
      : null;
  const activeUkaz = latestTurn?.world_state.active_ukaz ?? [];
  const latestTurnNumber = latestTurn?.turn_number ?? 0;

  const [seenState, setSeenState] = useState<{ timelineId: string; turn: number }>({
    timelineId: activeTimeline?.id ?? '',
    turn: latestTurnNumber,
  });

  if (!activeTimeline) {
    return null;
  }

  const seenTurnNumber =
    seenState.timelineId === activeTimeline.id ? seenState.turn : latestTurnNumber;

  const totalAgents = Math.max(1, activeTimeline.active_character_ids.length);
  const completedAgents = Math.min(liveDecisions.length, totalAgents);
  const progressPct = isRunningTurn
    ? Math.max(8, Math.round((completedAgents / totalAgents) * 100))
    : 0;
  const hasChronicleActivity =
    isRunningTurn || (activeDrawer !== 'chronicle' && latestTurnNumber > seenTurnNumber);
  const hasSelection = Boolean(selectedCharacterId || selectedDistrictId);

  return (
    <footer className="z-20 h-[62px] shrink-0 border-t border-[#b6a78d]/20 bg-[#0d0c0b]/96 backdrop-blur-md">
      <div className="mx-auto flex h-full w-full max-w-[1920px] items-center justify-between gap-2.5 px-3 sm:px-4">
        {/* Izquierda: Decretos Ukaz activos */}
        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
          {activeUkaz.length === 0 ? (
            <button
              type="button"
              onClick={() => toggleDrawer('ukaz')}
              title="Abrir consola de decretos Ukaz para promulgar medidas"
              className="inline-flex max-w-full items-center gap-1.5 truncate rounded-sm border border-dashed border-[#b6a78d]/30 bg-[#151311]/75 px-2 py-1.5 text-xs text-[#b6a78d] transition hover:border-[#c99348]/60 hover:text-[#e7dcc6]"
            >
              <Stamp className="h-3.5 w-3.5 shrink-0 text-[#c99348]/80" />
              <span className="truncate xl:hidden">Emitir Ukaz</span>
              <span className="hidden truncate xl:inline">Sin Ukaz activos · Emitir</span>
            </button>
          ) : (
            <div className="flex min-w-0 items-center gap-1.5 overflow-hidden">
              {activeUkaz.slice(0, 3).map((ukaz, idx) => (
                <button
                  key={ukaz.id}
                  type="button"
                  onClick={() => toggleDrawer('ukaz')}
                  title={`${ukaz.title} (${toRomanIntensity(ukaz.intensity)}) · ${ukaz.remaining_turns} turnos restantes`}
                  className={cn(
                    'min-w-0 max-w-[132px] items-center gap-1 rounded-sm border border-[#8f2d2a]/60 bg-[#2a1211]/85 px-2 py-1 text-xs text-[#f2d6d3] transition hover:border-[#c99348]/70 hover:bg-[#361715] 2xl:max-w-[175px]',
                    idx === 2 ? 'hidden 2xl:inline-flex' : 'inline-flex',
                  )}
                >
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#d96b66]" />
                  <span className="truncate font-medium">{ukaz.title}</span>
                  <span className="shrink-0 font-mono text-[10px] text-[#c99348]">
                    {toRomanIntensity(ukaz.intensity)}
                  </span>
                  <span className="shrink-0 rounded-sm bg-black/35 px-1 py-0.5 font-mono text-[10px] tabular-nums text-[#e7dcc6]/90">
                    {ukaz.remaining_turns}t
                  </span>
                </button>
              ))}
              {activeUkaz.length > 2 && (
                <button
                  type="button"
                  onClick={() => toggleDrawer('ukaz')}
                  className={cn(
                    'shrink-0 rounded-sm border border-[#b6a78d]/25 bg-[#151311] px-2 py-1 font-mono text-[11px] text-[#c99348] transition hover:border-[#c99348]/60',
                    activeUkaz.length === 3 ? '2xl:hidden' : '',
                  )}
                  title="Ver todos los decretos Ukaz activos"
                >
                  <span className="2xl:hidden">+{activeUkaz.length - 2}</span>
                  <span className="hidden 2xl:inline">+{activeUkaz.length - 3}</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Centro: Botón principal Avanzar Turno */}
        <div data-tour="advance-turn" className="shrink-0">
          <button
            type="button"
            onClick={() => {
              playUiClick();
              void runNextTurn();
            }}
            disabled={isRunningTurn}
            title={
              isRunningTurn
                ? `Deliberando con el modelo local (${completedAgents}/${totalAgents})`
                : 'Ejecutar el siguiente turno: los habitantes deliberan en paralelo con IA local'
            }
            className={cn(
              'relative inline-flex min-w-[184px] items-center justify-center gap-2 overflow-hidden rounded-sm border px-4 py-2.5 text-xs font-semibold uppercase tracking-wider transition xl:min-w-[198px] xl:px-5',
              isRunningTurn
                ? 'cursor-wait border-[#c99348]/55 bg-[#241d15] text-[#e7dcc6]'
                : 'border-[#c99348]/80 bg-gradient-to-b from-[#9c2f2b] to-[#7a221f] text-[#f9eee8] shadow-[0_6px_18px_-6px_rgba(201,147,72,0.45),inset_0_1px_0_rgba(255,235,215,0.2)] hover:border-[#e3b067] hover:from-[#ad3733] hover:to-[#8a2824]',
            )}
          >
            {isRunningTurn ? (
              <>
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#c99348]" />
                <span className="font-mono tabular-nums">
                  Deliberando {completedAgents}/{totalAgents}…
                </span>
                <span
                  className="absolute bottom-0 left-0 h-[3px] bg-gradient-to-r from-[#c99348] to-[#e7be7e] transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                  aria-hidden="true"
                />
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 shrink-0 fill-current text-[#e9c589]" />
                <span>Avanzar Turno</span>
              </>
            )}
          </button>
        </div>

        {/* Derecha: 5 botones de drawers exclusivos */}
        <div
          data-tour="command-drawers"
          className="flex min-w-0 flex-1 items-center justify-end gap-1.5"
        >
          <button
            type="button"
            data-tour="btn-ukaz"
            onClick={() => toggleDrawer('ukaz')}
            title="Abrir o cerrar la consola de decretos Ukaz (Atajo: U)"
            className={cn(
              'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-sm border px-2 py-1.5 text-xs font-medium transition',
              activeDrawer === 'ukaz'
                ? 'border-[#b94440] bg-[#8f2d2a] text-[#fff1ef] shadow-[0_0_14px_-4px_rgba(143,45,42,0.85)]'
                : 'border-[#b6a78d]/25 bg-[#151311] text-[#e7dcc6] hover:border-[#c99348]/55 hover:text-[#c99348]',
            )}
          >
            <Stamp className="h-3.5 w-3.5 shrink-0" />
            <span>Decretos</span>
            {activeUkaz.length > 0 && (
              <span
                className={cn(
                  'rounded-sm px-1 py-0.5 font-mono text-[10px] tabular-nums',
                  activeDrawer === 'ukaz'
                    ? 'bg-black/30 text-white'
                    : 'bg-[#8f2d2a]/35 text-[#f0b4b0]',
                )}
              >
                {activeUkaz.length}
              </span>
            )}
            <kbd className="hidden rounded-sm border border-current/25 px-1 font-mono text-[10px] opacity-70 xl:inline">
              U
            </kbd>
          </button>

          <button
            type="button"
            data-tour="btn-chronicle"
            onClick={() => {
              setSeenState({ timelineId: activeTimeline.id, turn: latestTurnNumber });
              toggleDrawer('chronicle');
            }}
            title="Abrir o cerrar la crónica de deliberaciones y pensamientos (Atajo: C)"
            className={cn(
              'relative inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-sm border px-2 py-1.5 text-xs font-medium transition',
              activeDrawer === 'chronicle'
                ? 'border-[#c99348]/80 bg-[#262018] text-[#e7be7e]'
                : 'border-[#b6a78d]/25 bg-[#151311] text-[#e7dcc6] hover:border-[#c99348]/55 hover:text-[#c99348]',
            )}
          >
            <ScrollText className="h-3.5 w-3.5 shrink-0" />
            <span>Crónica</span>
            {hasChronicleActivity && (
              <span
                className="h-2 w-2 shrink-0 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.85)]"
                aria-label="Actividad reciente en crónica"
              />
            )}
            <kbd className="hidden rounded-sm border border-current/25 px-1 font-mono text-[10px] opacity-70 xl:inline">
              C
            </kbd>
          </button>

          <button
            type="button"
            data-tour="btn-census"
            onClick={() => toggleDrawer('census')}
            title="Abrir censo rápido de todos los habitantes activos (Atajo: P)"
            className={cn(
              'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-sm border px-2 py-1.5 text-xs font-medium transition',
              activeDrawer === 'census'
                ? 'border-[#c99348]/80 bg-[#262018] text-[#e7be7e]'
                : 'border-[#b6a78d]/25 bg-[#151311] text-[#e7dcc6] hover:border-[#c99348]/55 hover:text-[#c99348]',
            )}
          >
            <Users className="h-3.5 w-3.5 shrink-0" />
            <span>Censo</span>
            <kbd className="hidden rounded-sm border border-current/25 px-1 font-mono text-[10px] opacity-70 xl:inline">
              P
            </kbd>
          </button>

          <button
            type="button"
            data-tour="btn-inspector"
            onClick={() => toggleDrawer('inspector')}
            title="Inspeccionar distrito o habitante seleccionado (Atajo: I)"
            className={cn(
              'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-sm border px-2 py-1.5 text-xs font-medium transition',
              activeDrawer === 'inspector'
                ? 'border-[#c99348]/80 bg-[#262018] text-[#e7be7e]'
                : 'border-[#b6a78d]/25 bg-[#151311] text-[#e7dcc6] hover:border-[#c99348]/55 hover:text-[#c99348]',
            )}
          >
            <Search className="h-3.5 w-3.5 shrink-0" />
            <span>Inspector</span>
            {hasSelection && (
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#c99348]"
                aria-hidden="true"
              />
            )}
            <kbd className="hidden rounded-sm border border-current/25 px-1 font-mono text-[10px] opacity-70 xl:inline">
              I
            </kbd>
          </button>

          <button
            type="button"
            data-tour="btn-archive"
            onClick={() => toggleDrawer('archive')}
            title="Gestionar líneas temporales, bifurcaciones y comparativas (Atajo: R)"
            className={cn(
              'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-sm border px-2 py-1.5 text-xs font-medium transition',
              activeDrawer === 'archive'
                ? 'border-[#c99348]/80 bg-[#262018] text-[#e7be7e]'
                : 'border-[#b6a78d]/25 bg-[#151311] text-[#e7dcc6] hover:border-[#c99348]/55 hover:text-[#c99348]',
            )}
          >
            <GitBranch className="h-3.5 w-3.5 shrink-0" />
            <span>Ramas</span>
            {timelines.length > 0 && (
              <span className="rounded-sm bg-[#1c1916] px-1 py-0.5 font-mono text-[10px] tabular-nums text-[#b6a78d]">
                {timelines.length}
              </span>
            )}
            <kbd className="hidden rounded-sm border border-current/25 px-1 font-mono text-[10px] opacity-70 xl:inline">
              R
            </kbd>
          </button>
        </div>
      </div>
    </footer>
  );
}
