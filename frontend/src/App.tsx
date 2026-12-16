import { useEffect } from 'react';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Map as MapIcon,
  Network,
  Power,
  X,
} from 'lucide-react';

import { TimelineArchive } from './components/analytics/TimelineArchive';
import { CastGallery } from './components/cast/CastGallery';
import { CharacterDossierModal } from './components/cast/CharacterDossierModal';
import { ChronicleFeed } from './components/chronicle/ChronicleFeed';
import { SocialGraph } from './components/graph/SocialGraph';
import { FooterBar } from './components/layout/FooterBar';
import { HeaderBar } from './components/layout/HeaderBar';
import { DistrictMap } from './components/map/DistrictMap';
import { UkazConsole } from './components/ukaz/UkazConsole';
import { cn } from './lib/cn';
import { useLedgerStore, type StageTab } from './store/useLedgerStore';

const STAGE_TABS: Array<{ id: StageTab; label: string; icon: typeof MapIcon }> = [
  { id: 'map', label: 'Mapa Táctico', icon: MapIcon },
  { id: 'graph', label: 'Grafo Social', icon: Network },
  { id: 'archive', label: 'Archivo y Analítica', icon: BarChart3 },
];

export function App() {
  const bootstrap = useLedgerStore((s) => s.bootstrap);
  const activeView = useLedgerStore((s) => s.activeView);
  const activeTimeline = useLedgerStore((s) => s.activeTimeline);
  const activeStageTab = useLedgerStore((s) => s.activeStageTab);
  const setActiveStageTab = useLedgerStore((s) => s.setActiveStageTab);
  const errorBanner = useLedgerStore((s) => s.errorBanner);
  const clearError = useLedgerStore((s) => s.clearError);
  const shutdownState = useLedgerStore((s) => s.shutdownState);
  const cancelShutdown = useLedgerStore((s) => s.cancelShutdown);
  const confirmShutdown = useLedgerStore((s) => s.confirmShutdown);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  const showWorkspace = activeView === 'workspace' && activeTimeline !== null;

  return (
    <div className="relative flex min-h-screen flex-col bg-[#0d0c0b] text-[#e7dcc6]">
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

      <div className="relative z-10 flex min-h-screen flex-col">
        <HeaderBar />

        {errorBanner && (
          <div className="border-b border-[#8f2d2a]/60 bg-[#2b1211]/90 px-4 py-2.5">
            <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-3 text-xs text-[#f6dedc]">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-[#e07a75]" />
                <span>{errorBanner}</span>
              </div>
              <button
                type="button"
                onClick={clearError}
                className="rounded-sm p-1 text-[#f6dedc]/80 transition hover:bg-black/25 hover:text-white"
                aria-label="Descartar aviso"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        <main className="flex-1">
          {!showWorkspace ? (
            <CastGallery />
          ) : (
            <div className="mx-auto grid w-full max-w-[1600px] gap-5 px-4 py-5 sm:px-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(360px,0.95fr)]">
              {/* Escenario izquierdo: Mapa / Grafo / Archivo */}
              <section className="flex min-w-0 flex-col gap-3">
                <nav
                  aria-label="Vistas del escenario"
                  className="archival-panel flex flex-wrap items-center gap-1.5 rounded-sm p-1.5"
                >
                  {STAGE_TABS.map((tab) => {
                    const Icon = tab.icon;
                    const active = activeStageTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveStageTab(tab.id)}
                        className={cn(
                          'inline-flex flex-1 items-center justify-center gap-2 rounded-sm px-3 py-2 text-xs font-medium transition sm:flex-initial',
                          active
                            ? 'border border-[#c99348]/60 bg-[#1c1916] text-[#c99348] shadow-[inset_0_1px_0_rgba(231,220,198,0.06)]'
                            : 'border border-transparent text-[#b6a78d] hover:bg-[#151311] hover:text-[#e7dcc6]',
                        )}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </nav>

                <div className="min-w-0 flex-1">
                  {activeStageTab === 'map' && <DistrictMap />}
                  {activeStageTab === 'graph' && <SocialGraph />}
                  {activeStageTab === 'archive' && <TimelineArchive />}
                </div>
              </section>

              {/* Columna derecha: Consola de Ukaz + Crónica en vivo */}
              <aside className="flex min-w-0 flex-col gap-4">
                <UkazConsole />
                <ChronicleFeed />
              </aside>
            </div>
          )}
        </main>

        <FooterBar />
      </div>

      <CharacterDossierModal />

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
