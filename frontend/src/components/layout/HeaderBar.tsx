import { useState } from 'react';
import {
  ArrowLeft,
  Cpu,
  Flame,
  Power,
  RefreshCw,
  Volume2,
  VolumeX,
  Wheat,
} from 'lucide-react';

import { cn } from '../../lib/cn';
import { useLedgerStore } from '../../store/useLedgerStore';

function isModelHeavy(name: string, isHeavyFlag: boolean): boolean {
  if (isHeavyFlag) return true;
  const match = name.match(/(\d+(?:\.\d+)?)b/i);
  if (!match) return false;
  return Number.parseFloat(match[1]) >= 12;
}

export function HeaderBar() {
  const health = useLedgerStore((s) => s.health);
  const activeTimeline = useLedgerStore((s) => s.activeTimeline);
  const activeView = useLedgerStore((s) => s.activeView);
  const selectedModel = useLedgerStore((s) => s.selectedModel);
  const isRunningTurn = useLedgerStore((s) => s.isRunningTurn);
  const muted = useLedgerStore((s) => s.muted);

  const setSelectedModel = useLedgerStore((s) => s.setSelectedModel);
  const refreshModels = useLedgerStore((s) => s.refreshModels);
  const setActiveView = useLedgerStore((s) => s.setActiveView);
  const toggleMute = useLedgerStore((s) => s.toggleMute);
  const requestShutdown = useLedgerStore((s) => s.requestShutdown);

  const [isRefreshingModels, setIsRefreshingModels] = useState(false);

  const models = health?.models ?? [];
  const ollamaOnline = health?.ollama_online ?? false;
  const latestTurn =
    activeTimeline && activeTimeline.turns.length > 0
      ? activeTimeline.turns[activeTimeline.turns.length - 1]
      : null;
  const latestWorld = latestTurn?.world_state ?? null;

  const selectedModelInfo = models.find((m) => m.name === selectedModel);
  const selectedIsHeavy = selectedModelInfo
    ? isModelHeavy(selectedModelInfo.name, selectedModelInfo.is_heavy)
    : isModelHeavy(selectedModel, false);

  const handleRefresh = async () => {
    if (isRefreshingModels) return;
    setIsRefreshingModels(true);
    try {
      await refreshModels();
    } finally {
      setIsRefreshingModels(false);
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-[#b6a78d]/20 bg-[#0d0c0b]/92 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-3.5">
          {activeView === 'workspace' && (
            <button
              type="button"
              onClick={() => setActiveView('gallery')}
              disabled={isRunningTurn}
              className="inline-flex items-center gap-1.5 rounded-sm border border-[#b6a78d]/25 bg-[#151311] px-2.5 py-1.5 text-xs font-medium text-[#e7dcc6] transition hover:border-[#c99348]/60 hover:text-[#c99348] disabled:cursor-not-allowed disabled:opacity-45"
              title="Volver a la Galería de Elenco"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Volver a Galería</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              if (!isRunningTurn) setActiveView('gallery');
            }}
            className="group flex items-center gap-3 text-left"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-sm border border-[#c99348]/45 bg-[#151311] text-[#c99348] shadow-[inset_0_1px_0_rgba(231,220,198,0.08)]">
              <svg
                viewBox="0 0 32 32"
                width="22"
                height="22"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M6 7h9l1 2 1-2h9v18H17l-1 2-1-2H6V7z" />
                <path d="M16 9v16" />
                <path d="M9.5 12h3.5M9.5 16h3.5M19 12h3.5M19 16h3.5" />
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-serif text-xl font-semibold tracking-wide text-[#e7dcc6] transition group-hover:text-[#c99348]">
                  Vistula Ledger
                </span>
                <span className="hidden rounded-sm border border-[#b6a78d]/20 bg-[#1c1916] px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest text-[#b6a78d] sm:inline-block">
                  Gdansk · 1947
                </span>
              </div>
              <p className="text-[11px] tracking-wide text-[#b6a78d]/80">
                {activeView === 'workspace' && activeTimeline
                  ? activeTimeline.title
                  : 'Crónica Nocturna de Posguerra'}
              </p>
            </div>
          </button>
        </div>

        {activeView === 'workspace' && activeTimeline && latestWorld && (
          <div className="flex flex-wrap items-center gap-2 rounded-sm border border-[#b6a78d]/20 bg-[#151311]/90 px-3 py-1.5 font-mono text-xs tabular-nums">
            <div className="flex items-center gap-1.5 pr-2 text-[#e7dcc6]">
              <span className="text-[10px] uppercase tracking-wider text-[#b6a78d]">
                Turno
              </span>
              <span className="font-semibold text-[#c99348]">
                {latestWorld.turn_number}
              </span>
            </div>
            <span className="h-3.5 w-px bg-[#b6a78d]/20" aria-hidden="true" />
            <div className="flex items-center gap-1.5 px-2 text-[#e7dcc6]">
              <Wheat className="h-3.5 w-3.5 text-[#c99348]" />
              <span className="text-[10px] uppercase tracking-wider text-[#b6a78d]">
                Pan
              </span>
              <span className="font-semibold">{latestWorld.bread_price} zł</span>
            </div>
            <span className="h-3.5 w-px bg-[#b6a78d]/20" aria-hidden="true" />
            <div className="flex items-center gap-1.5 px-2 text-[#e7dcc6]">
              <span className="text-[10px] uppercase tracking-wider text-[#b6a78d]">
                Reserva
              </span>
              <span
                className={cn(
                  'font-semibold',
                  latestWorld.food_reserve <= 15 ? 'text-[#d96b66]' : 'text-[#e7dcc6]',
                )}
              >
                {latestWorld.food_reserve}
              </span>
            </div>
            <span className="h-3.5 w-px bg-[#b6a78d]/20" aria-hidden="true" />
            <div className="flex items-center gap-1.5 pl-2 text-[#e7dcc6]">
              <Flame
                className={cn(
                  'h-3.5 w-3.5',
                  latestWorld.city_tension >= 70 ? 'text-[#d96b66]' : 'text-[#c99348]',
                )}
              />
              <span className="text-[10px] uppercase tracking-wider text-[#b6a78d]">
                Tensión
              </span>
              <span
                className={cn(
                  'font-semibold',
                  latestWorld.city_tension >= 70 ? 'text-[#d96b66]' : 'text-[#e7dcc6]',
                )}
              >
                {latestWorld.city_tension}%
              </span>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <div
            className={cn(
              'inline-flex items-center gap-1.5 rounded-sm border px-2.5 py-1.5 text-xs',
              ollamaOnline
                ? 'border-emerald-700/40 bg-emerald-950/30 text-emerald-300'
                : 'border-[#8f2d2a]/60 bg-[#8f2d2a]/20 text-[#efb8b5]',
            )}
            title={
              ollamaOnline
                ? 'Servidor local Ollama conectado'
                : 'Ollama sin conexión: se usarán heurísticas de respaldo'
            }
          >
            <span
              className={cn(
                'h-2 w-2 rounded-full',
                ollamaOnline ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]' : 'bg-[#d96b66]',
              )}
            />
            <span className="hidden sm:inline">
              {ollamaOnline ? 'Ollama en línea' : 'Ollama sin conexión'}
            </span>
          </div>

          <div className="flex items-center gap-1 rounded-sm border border-[#b6a78d]/25 bg-[#151311] px-2 py-1">
            <Cpu className="h-3.5 w-3.5 shrink-0 text-[#c99348]" />
            <select
              aria-label="Seleccionar modelo de Ollama"
              value={selectedModel}
              disabled={isRunningTurn}
              onChange={(e) => setSelectedModel(e.target.value)}
              className="max-w-[210px] bg-transparent font-mono text-xs text-[#e7dcc6] focus:outline-none disabled:opacity-50"
            >
              {models.length === 0 ? (
                <option value={selectedModel} className="bg-[#151311] text-[#e7dcc6]">
                  {selectedModel}
                </option>
              ) : (
                models.map((model) => {
                  const heavy = isModelHeavy(model.name, model.is_heavy);
                  const sizeLabel = model.parameter_size || `${model.size_gb.toFixed(1)}GB`;
                  return (
                    <option
                      key={model.name}
                      value={model.name}
                      className="bg-[#151311] text-[#e7dcc6]"
                    >
                      {model.name} ({sizeLabel}){heavy ? ' · Pesado' : ''}
                    </option>
                  );
                })
              )}
            </select>
            {selectedIsHeavy && (
              <span
                className="rounded-sm border border-[#c99348]/40 bg-[#c99348]/15 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#c99348]"
                title="Modelo >=12B: mayor uso de VRAM y latencia por turno"
              >
                Pesado
              </span>
            )}
            <button
              type="button"
              onClick={handleRefresh}
              disabled={isRefreshingModels}
              className="ml-0.5 rounded-sm p-1 text-[#b6a78d] transition hover:bg-[#1c1916] hover:text-[#e7dcc6] disabled:opacity-50"
              title="Refrescar modelos de Ollama"
              aria-label="Refrescar modelos de Ollama"
            >
              <RefreshCw
                className={cn('h-3.5 w-3.5', isRefreshingModels && 'animate-spin text-[#c99348]')}
              />
            </button>
          </div>

          <button
            type="button"
            onClick={toggleMute}
            className="inline-flex items-center gap-1.5 rounded-sm border border-[#b6a78d]/25 bg-[#151311] px-2.5 py-1.5 text-xs text-[#b6a78d] transition hover:border-[#c99348]/50 hover:text-[#e7dcc6]"
            title={muted ? 'Activar audio ambiental' : 'Silenciar audio'}
            aria-label={muted ? 'Activar audio ambiental' : 'Silenciar audio'}
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5 text-[#c99348]" />}
            <span className="hidden md:inline">{muted ? 'Silencio' : 'Sonido'}</span>
          </button>

          <button
            type="button"
            onClick={requestShutdown}
            className="inline-flex items-center gap-1.5 rounded-sm border border-[#8f2d2a]/60 bg-[#8f2d2a]/20 px-2.5 py-1.5 text-xs font-medium text-[#f0c7c4] transition hover:border-[#8f2d2a] hover:bg-[#8f2d2a]/40"
            title="Liberar VRAM, consolidar SQLite y cerrar aplicación"
          >
            <Power className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Cerrar aplicación</span>
          </button>
        </div>
      </div>
    </header>
  );
}
