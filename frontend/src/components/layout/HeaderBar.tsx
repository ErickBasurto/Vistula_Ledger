import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Cpu,
  Flame,
  HelpCircle,
  Package,
  Power,
  RefreshCw,
  Wheat,
} from 'lucide-react';

import { playUiClick } from '../../lib/audio';
import { cn } from '../../lib/cn';
import { useLedgerStore } from '../../store/useLedgerStore';
import { SoundMenu } from './SoundMenu';

function isModelHeavy(name: string, isHeavyFlag: boolean): boolean {
  if (isHeavyFlag) return true;
  const match = name.match(/(\d+(?:\.\d+)?)b/i);
  if (!match) return false;
  return Number.parseFloat(match[1]) >= 12;
}

interface MetricPillProps {
  label: string;
  value: string | number;
  tooltip: string;
  danger?: boolean;
  highlight?: boolean;
  icon?: React.ReactNode;
}

function MetricPill({
  label,
  value,
  tooltip,
  danger = false,
  highlight = false,
  icon,
}: MetricPillProps) {
  return (
    <div
      tabIndex={0}
      title={tooltip}
      className={cn(
        'group/tip relative flex cursor-help items-center gap-1.5 rounded-sm border px-2 py-1 font-mono text-xs tabular-nums transition focus:outline-none',
        danger
          ? 'border-[#8f2d2a]/60 bg-[#2a1211]/85 text-[#f0b4b0] focus:border-[#d96b66]'
          : 'border-[#b6a78d]/20 bg-[#151311]/90 text-[#e7dcc6] hover:border-[#c99348]/45 focus:border-[#c99348]/60',
      )}
    >
      {icon}
      <span className="text-[10px] uppercase tracking-wider text-[#b6a78d]">{label}</span>
      <span
        className={cn(
          'font-semibold',
          danger ? 'text-[#f08b86]' : highlight ? 'text-[#c99348]' : 'text-[#e7dcc6]',
        )}
      >
        {value}
      </span>

      <div
        role="tooltip"
        className="pointer-events-none absolute left-1/2 top-full z-50 mt-2 w-56 -translate-x-1/2 rounded-sm border border-[#c99348]/45 bg-[#151311]/98 px-2.5 py-2 font-sans text-[11px] font-normal leading-snug text-[#e7dcc6] opacity-0 shadow-[0_14px_30px_rgba(0,0,0,0.85)] transition-opacity duration-150 group-hover/tip:opacity-100 group-focus-within/tip:opacity-100"
      >
        <span className="mb-0.5 block font-mono text-[10px] uppercase tracking-wider text-[#c99348]">
          {label}
        </span>
        {tooltip}
      </div>
    </div>
  );
}

export function HeaderBar() {
  const health = useLedgerStore((s) => s.health);
  const activeTimeline = useLedgerStore((s) => s.activeTimeline);
  const activeView = useLedgerStore((s) => s.activeView);
  const selectedModel = useLedgerStore((s) => s.selectedModel);
  const isRunningTurn = useLedgerStore((s) => s.isRunningTurn);

  const setSelectedModel = useLedgerStore((s) => s.setSelectedModel);
  const refreshModels = useLedgerStore((s) => s.refreshModels);
  const setActiveView = useLedgerStore((s) => s.setActiveView);
  const openTutorial = useLedgerStore((s) => s.openTutorial);
  const requestShutdown = useLedgerStore((s) => s.requestShutdown);

  const [isRefreshingModels, setIsRefreshingModels] = useState(false);

  const models = health?.models ?? [];
  const ollamaOnline = health?.ollama_online ?? false;
  const shouldPollOllama = health !== null && !health.ollama_online;

  useEffect(() => {
    if (!shouldPollOllama) return;
    const intervalId = window.setInterval(() => {
      void refreshModels();
    }, 7000);
    return () => {
      window.clearInterval(intervalId);
    };
  }, [shouldPollOllama, refreshModels]);

  const latestTurn =
    activeTimeline && activeTimeline.turns.length > 0
      ? activeTimeline.turns[activeTimeline.turns.length - 1]
      : null;
  const latestWorld = latestTurn?.world_state ?? null;

  const selectedModelInfo = models.find((m) => m.name === selectedModel);
  const hasSelectedInList = Boolean(selectedModelInfo);
  const selectedIsHeavy = selectedModelInfo
    ? isModelHeavy(selectedModelInfo.name, selectedModelInfo.is_heavy)
    : isModelHeavy(selectedModel, false);

  const isWorkspace = activeView === 'workspace' && activeTimeline !== null;

  const handleRefresh = async () => {
    if (isRefreshingModels) return;
    playUiClick();
    setIsRefreshingModels(true);
    try {
      await refreshModels();
    } finally {
      setIsRefreshingModels(false);
    }
  };

  return (
    <header className="sticky top-0 z-30 h-[52px] shrink-0 border-b border-[#b6a78d]/20 bg-[#0d0c0b]/94 backdrop-blur-md">
      <div className="mx-auto flex h-full w-full max-w-[1920px] items-center justify-between gap-2 px-3 sm:px-4">
        {/* Izquierda: Volver a Galería + Sello + Título */}
        <div className="flex min-w-0 items-center gap-2.5">
          {isWorkspace && (
            <button
              type="button"
              onClick={() => setActiveView('gallery')}
              disabled={isRunningTurn}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-sm border border-[#b6a78d]/25 bg-[#151311] px-2.5 py-1 text-xs font-medium text-[#e7dcc6] transition hover:border-[#c99348]/60 hover:text-[#c99348] disabled:cursor-not-allowed disabled:opacity-45"
              title="Volver a la Galería de Elenco"
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
              <span className="2xl:hidden">Galería</span>
              <span className="hidden 2xl:inline">Volver a Galería</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              if (!isRunningTurn) setActiveView('gallery');
            }}
            className="group flex min-w-0 items-center gap-2.5 text-left"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-[#c99348]/45 bg-[#151311] text-[#c99348] shadow-[inset_0_1px_0_rgba(231,220,198,0.08)]">
              <svg
                viewBox="0 0 32 32"
                width="19"
                height="19"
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
            <div className="min-w-0 leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="truncate font-serif text-lg font-semibold tracking-wide text-[#e7dcc6] transition group-hover:text-[#c99348]">
                  Vistula Ledger
                </span>
                <span className="hidden rounded-sm border border-[#b6a78d]/20 bg-[#1c1916] px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-widest text-[#b6a78d] 2xl:inline-block">
                  Gdansk · 1947
                </span>
              </div>
              <p className="max-w-[145px] truncate text-[11px] tracking-wide text-[#b6a78d]/80 xl:max-w-[185px] 2xl:max-w-[230px]">
                {isWorkspace ? activeTimeline.title : 'Crónica Nocturna de Posguerra'}
              </p>
            </div>
          </button>
        </div>

        {/* Centro: 4 píldoras métricas HUD en workspace */}
        {isWorkspace && latestWorld && (
          <div
            data-tour="hud-metrics"
            className="flex shrink-0 items-center gap-1.5"
          >
            <MetricPill
              label="Turno"
              value={latestWorld.turn_number}
              highlight
              tooltip="Turno actual. Al avanzar, los habitantes deliberan en paralelo con IA local."
            />
            <MetricPill
              label="Pan"
              value={`${latestWorld.bread_price} zł`}
              icon={<Wheat className="h-3.5 w-3.5 shrink-0 text-[#c99348]" />}
              tooltip="Precio por ración en złoty; sube si cae la reserva o sube la tensión."
            />
            <MetricPill
              label="Reserva"
              value={latestWorld.food_reserve}
              danger={latestWorld.food_reserve <= 15}
              icon={
                <Package
                  className={cn(
                    'h-3.5 w-3.5 shrink-0',
                    latestWorld.food_reserve <= 15 ? 'text-[#f08b86]' : 'text-[#b6a78d]',
                  )}
                />
              }
              tooltip="Raciones municipales disponibles; si escasean, aparecen hambre e inflación."
            />
            <MetricPill
              label="Tensión"
              value={`${latestWorld.city_tension}%`}
              danger={latestWorld.city_tension >= 70}
              icon={
                <Flame
                  className={cn(
                    'h-3.5 w-3.5 shrink-0',
                    latestWorld.city_tension >= 70 ? 'text-[#f08b86]' : 'text-[#c99348]',
                  )}
                />
              }
              tooltip="Crispación urbana; por encima del 70 % aumentan robos y delaciones."
            />
          </div>
        )}

        {/* Derecha: Estado Ollama, selector de modelo, sonido, guía y cierre */}
        <div className="flex shrink-0 items-center gap-1.5">
          <div
            className={cn(
              'inline-flex items-center gap-1.5 rounded-sm border px-2 py-1 text-xs',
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
                'h-2 w-2 shrink-0 rounded-full',
                ollamaOnline
                  ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]'
                  : 'bg-[#d96b66]',
              )}
            />
            <span className="hidden whitespace-nowrap lg:inline">
              {ollamaOnline ? 'En línea' : 'Offline'}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1 rounded-sm border border-[#b6a78d]/25 bg-[#151311] px-2 py-1">
            <Cpu className="h-3.5 w-3.5 shrink-0 text-[#c99348]" />
            <select
              aria-label="Seleccionar modelo de Ollama"
              value={selectedModel}
              title={selectedModel}
              disabled={isRunningTurn}
              onChange={(e) => {
                playUiClick();
                setSelectedModel(e.target.value);
              }}
              className="w-auto min-w-[150px] max-w-[195px] cursor-pointer bg-transparent pr-1 font-mono text-xs text-[#e7dcc6] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 2xl:max-w-[260px]"
            >
              {models.length === 0 ? (
                <option value={selectedModel} className="bg-[#151311] text-[#e7dcc6]">
                  {selectedModel}
                </option>
              ) : (
                <>
                  {!hasSelectedInList && selectedModel && (
                    <option value={selectedModel} className="bg-[#151311] text-[#e7dcc6]">
                      {selectedModel}
                    </option>
                  )}
                  {models.map((model) => {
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
                  })}
                </>
              )}
            </select>
            {selectedIsHeavy && (
              <span
                className="shrink-0 rounded-sm border border-[#c99348]/40 bg-[#c99348]/15 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#c99348]"
                title="Modelo >=12B: mayor uso de VRAM y latencia por turno"
              >
                Pesado
              </span>
            )}
            <button
              type="button"
              onClick={handleRefresh}
              disabled={isRefreshingModels}
              className="ml-0.5 shrink-0 rounded-sm p-0.5 text-[#b6a78d] transition hover:bg-[#1c1916] hover:text-[#e7dcc6] disabled:opacity-50"
              title="Refrescar modelos de Ollama"
              aria-label="Refrescar modelos de Ollama"
            >
              <RefreshCw
                className={cn(
                  'h-3.5 w-3.5',
                  isRefreshingModels && 'animate-spin text-[#c99348]',
                )}
              />
            </button>
          </div>

          <div className="shrink-0">
            <SoundMenu />
          </div>

          {isWorkspace && (
            <button
              type="button"
              onClick={() => openTutorial(0)}
              className="inline-flex shrink-0 items-center gap-1 rounded-sm border border-[#c99348]/35 bg-[#1c1916] px-2 py-1 text-xs font-medium text-[#c99348] transition hover:border-[#c99348]/70 hover:bg-[#24201b]"
              title="Abrir guía rápida (9 pasos)"
              aria-label="Abrir guía rápida (9 pasos)"
            >
              <HelpCircle className="h-3.5 w-3.5 shrink-0" />
              <span>Guía</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              playUiClick();
              requestShutdown();
            }}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-sm border border-[#8f2d2a]/60 bg-[#8f2d2a]/20 px-2.5 py-1 text-xs font-medium text-[#f0c7c4] transition hover:border-[#8f2d2a] hover:bg-[#8f2d2a]/40"
            title="Liberar VRAM, consolidar SQLite y cerrar aplicación"
          >
            <Power className="h-3.5 w-3.5 shrink-0" />
            <span className="2xl:hidden">Cerrar</span>
            <span className="hidden 2xl:inline">Cerrar aplicación</span>
          </button>
        </div>
      </div>
    </header>
  );
}
