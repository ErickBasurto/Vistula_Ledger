import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Map as MapIcon,
  Network,
  Power,
  ScrollText,
  X,
} from 'lucide-react';

import { TimelineArchive } from './components/analytics/TimelineArchive';
import { CastGallery } from './components/cast/CastGallery';
import { CharacterDossierModal } from './components/cast/CharacterDossierModal';
import { CensusDrawer } from './components/census/CensusDrawer';
import { ChangelogModal } from './components/changelog/ChangelogModal';
import { ChronicleFeed } from './components/chronicle/ChronicleFeed';
import { TurnDispatch } from './components/dispatch/TurnDispatch';
import { SocialGraph } from './components/graph/SocialGraph';
import { InspectorDrawer } from './components/inspector/InspectorDrawer';
import { CommandBar } from './components/layout/CommandBar';
import { FooterBar } from './components/layout/FooterBar';
import { HeaderBar } from './components/layout/HeaderBar';
import { DistrictMap } from './components/map/DistrictMap';
import { GuidedTutorial } from './components/tutorial/GuidedTutorial';
import { UkazConsole } from './components/ukaz/UkazConsole';
import { cn } from './lib/cn';
import { useLedgerStore, type StageTab } from './store/useLedgerStore';

const STAGE_TABS: Array<{
  id: StageTab;
  label: string;
  tourId: string;
  icon: typeof MapIcon;
}> = [
  { id: 'map', label: 'Mapa Táctico', tourId: 'tab-map', icon: MapIcon },
  { id: 'graph', label: 'Grafo Social', tourId: 'tab-graph', icon: Network },
  { id: 'archive', label: 'Archivo y Analítica', tourId: 'tab-archive', icon: BarChart3 },
];

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') {
    return true;
  }
  return target.isContentEditable;
}

export function App() {
  const bootstrap = useLedgerStore((s) => s.bootstrap);
  const activeView = useLedgerStore((s) => s.activeView);
  const activeTimeline = useLedgerStore((s) => s.activeTimeline);
  const activeStageTab = useLedgerStore((s) => s.activeStageTab);
  const activeDrawer = useLedgerStore((s) => s.activeDrawer);
  const inspectedCharacterId = useLedgerStore((s) => s.inspectedCharacterId);
  const changelogOpen = useLedgerStore((s) => s.changelogOpen);
  const tutorialOpen = useLedgerStore((s) => s.tutorialOpen);
  const errorBanner = useLedgerStore((s) => s.errorBanner);
  const shutdownState = useLedgerStore((s) => s.shutdownState);

  const setActiveStageTab = useLedgerStore((s) => s.setActiveStageTab);
  const toggleDrawer = useLedgerStore((s) => s.toggleDrawer);
  const closeDrawer = useLedgerStore((s) => s.closeDrawer);
  const closeTutorial = useLedgerStore((s) => s.closeTutorial);
  const openChangelog = useLedgerStore((s) => s.openChangelog);
  const clearError = useLedgerStore((s) => s.clearError);
  const cancelShutdown = useLedgerStore((s) => s.cancelShutdown);
  const confirmShutdown = useLedgerStore((s) => s.confirmShutdown);

  const [chronicleState, setChronicleState] = useState<{
    timelineId: string | null;
    expanded: boolean;
  }>({ timelineId: null, expanded: false });

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  const showWorkspace = activeView === 'workspace' && activeTimeline !== null;
  const currentTimelineId = activeTimeline?.id ?? null;
  const chronicleExpanded =
    showWorkspace &&
    chronicleState.timelineId === currentTimelineId &&
    chronicleState.expanded;

  // Global keyboard shortcuts in workspace: U, C, P, I, R, Escape
  useEffect(() => {
    if (!showWorkspace) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (isEditableElement(document.activeElement) || isEditableElement(event.target)) {
        return;
      }
      if (shutdownState !== 'idle' || inspectedCharacterId !== null || changelogOpen) {
        return;
      }

      if (tutorialOpen) {
        if (event.key === 'Escape') {
          event.preventDefault();
          closeTutorial(true);
        }
        return;
      }

      if (event.key === 'Escape') {
        if (activeDrawer !== 'none') {
          event.preventDefault();
          closeDrawer();
        }
        return;
      }

      const key = event.key.toLowerCase();
      if (key === 'u') {
        event.preventDefault();
        toggleDrawer('ukaz');
      } else if (key === 'c') {
        event.preventDefault();
        toggleDrawer('chronicle');
      } else if (key === 'p') {
        event.preventDefault();
        toggleDrawer('census');
      } else if (key === 'i') {
        event.preventDefault();
        toggleDrawer('inspector');
      } else if (key === 'r') {
        event.preventDefault();
        toggleDrawer('archive');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    showWorkspace,
    shutdownState,
    inspectedCharacterId,
    changelogOpen,
    tutorialOpen,
    activeDrawer,
    toggleDrawer,
    closeDrawer,
    closeTutorial,
  ]);

  return (
    <div
      className={cn(
        'relative flex flex-col bg-[#0d0c0b] text-[#e7dcc6]',
        showWorkspace ? 'h-screen w-screen overflow-hidden' : 'min-h-screen',
      )}
    >
      {/* Textura sutil de papel de archivo con <feTurbulence> */}
      <svg
        className="pointer-events-none fixed inset-0 z-0 h-full w-full opacity-[0.045] mix-blend-overlay"
        aria-hidden="true"
      >
        <filter id="vistula-paper-grain">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.78"
            numOctaves="3"
            stitchTiles="stitch"
          />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter="url(#vistula-paper-grain)" />
      </svg>

      <div
        className="ledger-paper-overlay pointer-events-none fixed inset-0 z-0"
        aria-hidden="true"
      />

      <div
        className={cn(
          'relative z-10 flex flex-col',
          showWorkspace ? 'h-full w-full overflow-hidden' : 'min-h-screen',
        )}
      >
        <HeaderBar />

        {errorBanner && (
          <div className="shrink-0 border-b border-[#8f2d2a]/60 bg-[#2b1211]/92 px-4 py-2">
            <div className="mx-auto flex max-w-[1920px] items-center justify-between gap-3 text-xs text-[#f6dedc]">
              <div className="flex min-w-0 items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-[#e07a75]" />
                <span className="truncate">{errorBanner}</span>
              </div>
              <button
                type="button"
                onClick={clearError}
                className="shrink-0 rounded-sm p-1 text-[#f6dedc]/80 transition hover:bg-black/25 hover:text-white"
                aria-label="Descartar aviso"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {!showWorkspace ? (
          <>
            <main className="flex-1">
              <CastGallery />
            </main>
            <FooterBar />
          </>
        ) : (
          <>
            {/* Barra compacta de vistas del escenario */}
            <div
              data-tour="stage-tabs"
              className="flex h-[38px] shrink-0 items-center justify-between gap-3 border-b border-[#b6a78d]/15 bg-[#12100e]/95 px-4"
            >
              <nav aria-label="Vistas del escenario" className="flex items-center gap-1">
                {STAGE_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const active = activeStageTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      data-tour={tab.tourId}
                      onClick={() => setActiveStageTab(tab.id)}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-sm px-3 py-1 text-xs font-medium transition',
                        active
                          ? 'border border-[#c99348]/55 bg-[#1c1916] text-[#c99348] shadow-[inset_0_1px_0_rgba(231,220,198,0.06)]'
                          : 'border border-transparent text-[#b6a78d] hover:bg-[#181512] hover:text-[#e7dcc6]',
                      )}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </nav>

              <button
                type="button"
                data-tour="version-badge"
                onClick={openChangelog}
                title="Abrir registro de cambios y notas de versión"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-sm border border-[#b6a78d]/20 bg-[#151311]/90 px-2.5 py-1 font-mono text-[11px] tracking-wide text-[#b6a78d] transition hover:border-[#c99348]/55 hover:text-[#c99348]"
              >
                <ScrollText className="h-3 w-3 shrink-0 text-[#c99348]" />
                <span>Vistula Ledger · v{__APP_VERSION__}</span>
              </button>
            </div>

            {/* Boletín de síntesis del turno */}
            <div data-tour="turn-dispatch" className="shrink-0">
              <TurnDispatch />
            </div>

            {/* Escenario central 100% ancho y alto + Drawers exclusivos */}
            <main className="relative min-h-0 flex-1 overflow-hidden">
              <div className="h-full w-full">
                {activeStageTab === 'map' && (
                  <div data-tour="district-map" className="h-full w-full">
                    <DistrictMap />
                  </div>
                )}
                {activeStageTab === 'graph' && (
                  <div className="h-full w-full">
                    <SocialGraph />
                  </div>
                )}
                {activeStageTab === 'archive' && (
                  <div className="h-full w-full overflow-y-auto">
                    <TimelineArchive mode="stage" />
                  </div>
                )}
              </div>

              <AnimatePresence>
                {activeDrawer !== 'none' && (
                  <motion.div
                    key="drawer-layer"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.16 }}
                    className="absolute inset-0 z-30"
                  >
                    {/* Backdrop translúcido sutil */}
                    <button
                      type="button"
                      aria-label="Cerrar panel superpuesto"
                      onClick={closeDrawer}
                      className="absolute inset-0 h-full w-full cursor-default bg-black/45 backdrop-blur-[1px]"
                    />

                    {activeDrawer === 'ukaz' && (
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-3">
                        <motion.div
                          key="drawer-ukaz"
                          role="dialog"
                          aria-modal="true"
                          aria-label="Consola de decretos Ukaz"
                          initial={{ opacity: 0, scale: 0.97, y: 10 }}
                          animate={{ opacity: 1, scale: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.97, y: 10 }}
                          transition={{ duration: 0.18, ease: 'easeOut' }}
                          className="archival-panel pointer-events-auto relative flex h-[min(760px,calc(100%-1.5rem))] w-[min(920px,calc(100%-2rem))] flex-col overflow-hidden rounded-sm border-[#c99348]/40 shadow-[0_28px_70px_rgba(0,0,0,0.92)]"
                        >
                          <UkazConsole />
                        </motion.div>
                      </div>
                    )}

                    {activeDrawer === 'chronicle' && (
                      <motion.aside
                        key="drawer-chronicle"
                        role="dialog"
                        aria-modal="true"
                        aria-label="Crónica de deliberaciones"
                        initial={{ x: '100%' }}
                        animate={{ x: 0 }}
                        exit={{ x: '100%' }}
                        transition={{ duration: 0.22, ease: 'easeOut' }}
                        className={cn(
                          'absolute bottom-0 right-0 top-0 flex h-full flex-col border-l border-[#b6a78d]/25 bg-[#12100e]/98 shadow-[-20px_0_50px_rgba(0,0,0,0.85)] transition-[width] duration-200',
                          chronicleExpanded ? 'w-[min(980px,95vw)]' : 'w-[min(680px,92vw)]',
                        )}
                      >
                        <div className="min-h-0 flex-1 overflow-hidden">
                          <ChronicleFeed
                            expanded={chronicleExpanded}
                            onToggleExpand={() =>
                              setChronicleState((prev) => ({
                                timelineId: currentTimelineId,
                                expanded:
                                  prev.timelineId === currentTimelineId
                                    ? !prev.expanded
                                    : true,
                              }))
                            }
                          />
                        </div>
                      </motion.aside>
                    )}

                    {activeDrawer === 'census' && (
                      <motion.aside
                        key="drawer-census"
                        role="dialog"
                        aria-modal="true"
                        aria-label="Censo rápido de habitantes"
                        initial={{ x: '100%' }}
                        animate={{ x: 0 }}
                        exit={{ x: '100%' }}
                        transition={{ duration: 0.2, ease: 'easeOut' }}
                        className="absolute bottom-0 right-0 top-0 flex h-full w-[min(880px,95vw)] flex-col border-l border-[#b6a78d]/25 bg-[#12100e]/98 shadow-[-20px_0_50px_rgba(0,0,0,0.85)]"
                      >
                        <div className="min-h-0 flex-1 overflow-hidden">
                          <CensusDrawer />
                        </div>
                      </motion.aside>
                    )}

                    {activeDrawer === 'inspector' && (
                      <motion.aside
                        key="drawer-inspector"
                        role="dialog"
                        aria-modal="true"
                        aria-label="Inspector táctico"
                        initial={{ x: '100%' }}
                        animate={{ x: 0 }}
                        exit={{ x: '100%' }}
                        transition={{ duration: 0.2, ease: 'easeOut' }}
                        className="absolute bottom-0 right-0 top-0 flex h-full w-[min(420px,92vw)] flex-col border-l border-[#b6a78d]/25 bg-[#12100e]/98 shadow-[-20px_0_50px_rgba(0,0,0,0.85)]"
                      >
                        <div className="min-h-0 flex-1 overflow-hidden">
                          <InspectorDrawer />
                        </div>
                      </motion.aside>
                    )}

                    {activeDrawer === 'archive' && (
                      <motion.aside
                        key="drawer-archive"
                        role="dialog"
                        aria-modal="true"
                        aria-label="Ramas y líneas temporales"
                        initial={{ x: '100%' }}
                        animate={{ x: 0 }}
                        exit={{ x: '100%' }}
                        transition={{ duration: 0.2, ease: 'easeOut' }}
                        className="absolute bottom-0 right-0 top-0 flex h-full w-[min(560px,94vw)] flex-col border-l border-[#b6a78d]/25 bg-[#12100e]/98 shadow-[-20px_0_50px_rgba(0,0,0,0.85)]"
                      >
                        <div className="min-h-0 flex-1 overflow-hidden">
                          <TimelineArchive mode="drawer" />
                        </div>
                      </motion.aside>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </main>

            <CommandBar />
          </>
        )}
      </div>

      {showWorkspace && <GuidedTutorial />}

      <CharacterDossierModal />

      <ChangelogModal />

      {/* Modal discreto de confirmación de cierre */}
      {shutdownState === 'confirming' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="shutdown-confirm-title"
        >
          <div className="archival-panel w-full max-w-md rounded-sm border-[#8f2d2a]/60 p-6">
            <div className="flex items-start gap-3">
              <div className="rounded-sm border border-[#8f2d2a]/60 bg-[#8f2d2a]/25 p-2 text-[#f0c7c4]">
                <Power className="h-5 w-5" />
              </div>
              <div>
                <h2
                  id="shutdown-confirm-title"
                  className="font-serif text-2xl font-bold text-[#e7dcc6]"
                >
                  Cerrar Vistula Ledger
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#b6a78d]">
                  Se descargarán los modelos activos de Ollama para liberar VRAM, se
                  consolidará el registro WAL de SQLite y se detendrá el servidor local
                  de forma segura.
                </p>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={cancelShutdown}
                className="rounded-sm border border-[#b6a78d]/25 bg-[#151311] px-4 py-2 text-xs text-[#b6a78d] transition hover:border-[#b6a78d]/50 hover:text-[#e7dcc6]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void confirmShutdown()}
                className="rounded-sm border border-[#8f2d2a] bg-[#8f2d2a] px-4 py-2 text-xs font-semibold text-[#f8e9e8] transition hover:bg-[#a63632]"
              >
                Confirmar cierre limpio
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pantalla de apagado limpio */}
      {(shutdownState === 'shutting_down' || shutdownState === 'closed') && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d0c0b]/95 p-6 backdrop-blur-md">
          <div className="archival-panel w-full max-w-md rounded-sm p-7 text-center">
            {shutdownState === 'shutting_down' ? (
              <>
                <Power className="mx-auto h-8 w-8 animate-pulse text-[#c99348]" />
                <h2 className="mt-4 font-serif text-2xl font-bold text-[#e7dcc6]">
                  Sellando el archivo...
                </h2>
                <p className="mt-2 text-xs text-[#b6a78d]">
                  Liberando VRAM de Ollama y consolidando la base de datos SQLite.
                </p>
              </>
            ) : (
              <>
                <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-400" />
                <h2 className="mt-4 font-serif text-2xl font-bold text-[#e7dcc6]">
                  Aplicación cerrada de forma segura
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-[#b6a78d]">
                  Todos los expedientes han sido guardados y la memoria del modelo local
                  fue liberada. Ya puedes cerrar esta pestaña del navegador.
                </p>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
