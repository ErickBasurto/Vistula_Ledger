import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Sparkles, X } from 'lucide-react';

import { cn } from '../../lib/cn';
import { useLedgerStore, type StageTab } from '../../store/useLedgerStore';

interface TutorialStepDef {
  targetSelector: string;
  title: string;
  description: string;
  stageTab?: StageTab;
}

const TUTORIAL_STEPS: TutorialStepDef[] = [
  {
    targetSelector: '[data-tour="hud-metrics"]',
    title: '1. El pulso de la ciudad',
    description:
      'Vigila el precio del pan, la reserva municipal de raciones y la tensión urbana. Si el pan se dispara o la tensión supera el 70 %, se multiplican los robos y las delaciones.',
  },
  {
    targetSelector: '[data-tour="district-map"]',
    title: '2. El Mapa Táctico',
    description:
      'Observa dónde se mueve cada habitante por los 7 distritos de Gdansk. Haz clic en cualquier distrito o ficha de personaje para abrir su Inspector con detalle completo.',
    stageTab: 'map',
  },
  {
    targetSelector: '[data-tour="advance-turn"]',
    title: '3. Avanzar Turno',
    description:
      'Pulsa este botón para que los personajes deliberen en paralelo usando IA local (Ollama) y revelen en vivo sus decisiones y monólogo interior.',
  },
  {
    targetSelector: '[data-tour="btn-ukaz"]',
    title: '4. Decretos Ukaz',
    description:
      'Interviene el curso de la crisis promulgando decretos de escasez, tributos extraordinarios, campañas de rumores, amnistía o raciones de emergencia.',
  },
  {
    targetSelector: '[data-tour="tab-graph"]',
    title: '5. Grafo Social y Crónica',
    description:
      'En el Grafo Social distingues alianzas reales de traiciones asimétricas (A→B ≠ B→A). Y en Crónica (C) lees los pensamientos completos de cada turno.',
    stageTab: 'graph',
  },
  {
    targetSelector: '[data-tour="tab-archive"]',
    title: '6. Archivo y Bifurcaciones',
    description:
      'Guarda hitos históricos, compara métricas entre dos líneas temporales, bifurca la historia desde cualquier turno y exporta el expediente completo en Markdown.',
    stageTab: 'archive',
  },
];

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
  bottom: number;
  right: number;
}

const VIEWPORT_MARGIN = 12;

export function GuidedTutorial() {
  const tutorialOpen = useLedgerStore((s) => s.tutorialOpen);
  const tutorialStep = useLedgerStore((s) => s.tutorialStep);
  const activeStageTab = useLedgerStore((s) => s.activeStageTab);
  const activeDrawer = useLedgerStore((s) => s.activeDrawer);

  const nextTutorialStep = useLedgerStore((s) => s.nextTutorialStep);
  const prevTutorialStep = useLedgerStore((s) => s.prevTutorialStep);
  const closeTutorial = useLedgerStore((s) => s.closeTutorial);
  const setActiveStageTab = useLedgerStore((s) => s.setActiveStageTab);
  const setActiveDrawer = useLedgerStore((s) => s.setActiveDrawer);

  const cardRef = useRef<HTMLDivElement | null>(null);
  const [targetRect, setTargetRect] = useState<SpotlightRect | null>(null);
  const [cardPosition, setCardPosition] = useState<{ top: number; left: number }>({
    top: 80,
    left: 24,
  });

  const safeIndex = Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, tutorialStep));
  const currentStep = TUTORIAL_STEPS[safeIndex];
  const isLastStep = safeIndex === TUTORIAL_STEPS.length - 1;

  // Ensure stage tab & closed drawers match current tutorial step
  useEffect(() => {
    if (!tutorialOpen) return;
    if (activeDrawer !== 'none') {
      setActiveDrawer('none');
    }
    if (currentStep.stageTab && activeStageTab !== currentStep.stageTab) {
      setActiveStageTab(currentStep.stageTab);
    }
  }, [
    tutorialOpen,
    currentStep.stageTab,
    activeStageTab,
    activeDrawer,
    setActiveStageTab,
    setActiveDrawer,
  ]);

  const measureTarget = useCallback(() => {
    if (!tutorialOpen) return;
    const el = document.querySelector(currentStep.targetSelector);
    if (!el) {
      setTargetRect(null);
      return;
    }
    const raw = el.getBoundingClientRect();
    if (raw.width === 0 && raw.height === 0) {
      setTargetRect(null);
      return;
    }
    const pad = 6;
    const top = Math.max(4, raw.top - pad);
    const left = Math.max(4, raw.left - pad);
    const right = Math.min(window.innerWidth - 4, raw.right + pad);
    const bottom = Math.min(window.innerHeight - 4, raw.bottom + pad);
    setTargetRect({
      top,
      left,
      width: Math.max(24, right - left),
      height: Math.max(24, bottom - top),
      bottom,
      right,
    });
  }, [tutorialOpen, currentStep.targetSelector]);

  useEffect(() => {
    if (!tutorialOpen) return;
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      measureTarget();
      raf2 = window.requestAnimationFrame(() => {
        measureTarget();
      });
    });

    const handleViewportChange = () => {
      measureTarget();
    };

    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [tutorialOpen, safeIndex, activeStageTab, measureTarget]);

  // Clamp floating card safely inside viewport on 1366x768 & 1920x1080
  useLayoutEffect(() => {
    if (!tutorialOpen) return;

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cardWidth = Math.min(380, vw - VIEWPORT_MARGIN * 2);
    const cardHeight = cardRef.current?.offsetHeight ?? 230;

    const clampLeft = (val: number) =>
      Math.max(VIEWPORT_MARGIN, Math.min(vw - cardWidth - VIEWPORT_MARGIN, val));
    const clampTop = (val: number) =>
      Math.max(VIEWPORT_MARGIN, Math.min(vh - cardHeight - VIEWPORT_MARGIN, val));

    if (!targetRect) {
      setCardPosition({
        left: clampLeft((vw - cardWidth) / 2),
        top: clampTop((vh - cardHeight) / 2),
      });
      return;
    }

    const gap = 14;
    const targetCenterX = targetRect.left + targetRect.width / 2;
    const spaceBelow = vh - targetRect.bottom - gap - VIEWPORT_MARGIN;
    const spaceAbove = targetRect.top - gap - VIEWPORT_MARGIN;

    let left = clampLeft(targetCenterX - cardWidth / 2);
    let top: number;

    if (spaceBelow >= cardHeight) {
      top = targetRect.bottom + gap;
    } else if (spaceAbove >= cardHeight) {
      top = targetRect.top - gap - cardHeight;
    } else if (targetRect.width > vw * 0.55 && targetRect.height > vh * 0.45) {
      // Large stage container (e.g. Tactical Map): dock cleanly inside top-right corner
      left = clampLeft(targetRect.right - cardWidth - 18);
      top = clampTop(targetRect.top + 18);
    } else if (targetRect.right + gap + cardWidth <= vw - VIEWPORT_MARGIN) {
      left = targetRect.right + gap;
      top = clampTop(targetRect.top);
    } else if (targetRect.left - gap - cardWidth >= VIEWPORT_MARGIN) {
      left = targetRect.left - gap - cardWidth;
      top = clampTop(targetRect.top);
    } else {
      top = clampTop(vh - cardHeight - VIEWPORT_MARGIN);
    }

    setCardPosition({
      left: clampLeft(left),
      top: clampTop(top),
    });
  }, [tutorialOpen, targetRect, safeIndex]);

  if (!tutorialOpen) {
    return null;
  }

  const handleFinishOrNext = () => {
    if (isLastStep) {
      nextTutorialStep();
      setActiveStageTab('map');
      return;
    }
    nextTutorialStep();
  };

  return (
    <div
      className="fixed inset-0 z-50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guided-tutorial-title"
    >
      {/* Dimmed backdrop when no target rect is found */}
      {!targetRect && (
        <div
          className="absolute inset-0 bg-[#070605]/75 backdrop-blur-[1px]"
          onClick={() => closeTutorial(true)}
        />
      )}

      {/* Spotlight cutout + glowing brass ring */}
      {targetRect && (
        <>
          <div
            className="pointer-events-none fixed rounded-sm border-2 border-[#c99348] transition-all duration-200 ease-out"
            style={{
              top: targetRect.top,
              left: targetRect.left,
              width: targetRect.width,
              height: targetRect.height,
              boxShadow:
                '0 0 0 9999px rgba(7, 6, 5, 0.74), 0 0 0 4px rgba(201, 147, 72, 0.22), 0 0 28px rgba(201, 147, 72, 0.35)',
            }}
            aria-hidden="true"
          />
          {/* Click-blocker overlay around stage */}
          <div
            className="fixed inset-0 bg-transparent"
            onClick={() => closeTutorial(true)}
            aria-hidden="true"
          />
        </>
      )}

      {/* Floating archival card */}
      <div
        ref={cardRef}
        className="archival-panel fixed z-10 w-[min(380px,calc(100vw-24px))] rounded-sm border-[#c99348]/55 p-5 shadow-[0_24px_54px_rgba(0,0,0,0.92)] transition-all duration-200 ease-out"
        style={{
          top: cardPosition.top,
          left: cardPosition.left,
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-sm border border-[#c99348]/35 bg-[#1c1916] px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest text-[#c99348]">
            <Sparkles className="h-3 w-3" />
            <span>Guía de Archivo</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] tabular-nums text-[#b6a78d]">
              {safeIndex + 1}/{TUTORIAL_STEPS.length}
            </span>
            <button
              type="button"
              onClick={() => closeTutorial(true)}
              className="rounded-sm p-1 text-[#b6a78d] transition hover:bg-[#1c1916] hover:text-[#e7dcc6]"
              aria-label="Cerrar guía"
              title="Cerrar guía"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <h3
          id="guided-tutorial-title"
          className="mt-3 font-serif text-xl font-bold leading-snug text-[#e7dcc6]"
        >
          {currentStep.title}
        </h3>

        <p className="mt-2 text-xs leading-relaxed text-[#d4c7af]">
          {currentStep.description}
        </p>

        {/* Progress dots */}
        <div className="mt-4 flex items-center gap-1.5" aria-hidden="true">
          {TUTORIAL_STEPS.map((step, index) => (
            <span
              key={step.targetSelector}
              className={cn(
                'h-1.5 rounded-full transition-all',
                index === safeIndex
                  ? 'w-5 bg-[#c99348]'
                  : index < safeIndex
                    ? 'w-2 bg-[#c99348]/45'
                    : 'w-2 bg-[#b6a78d]/25',
              )}
            />
          ))}
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#b6a78d]/15 pt-3.5">
          <button
            type="button"
            onClick={() => closeTutorial(true)}
            className="rounded-sm px-2 py-1.5 text-xs text-[#b6a78d] transition hover:bg-[#1c1916] hover:text-[#e7dcc6]"
          >
            Saltar
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={prevTutorialStep}
              disabled={safeIndex === 0}
              className="inline-flex items-center gap-1 rounded-sm border border-[#b6a78d]/25 bg-[#151311] px-2.5 py-1.5 text-xs text-[#b6a78d] transition hover:border-[#b6a78d]/50 hover:text-[#e7dcc6] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Anterior</span>
            </button>

            <button
              type="button"
              onClick={handleFinishOrNext}
              className="inline-flex items-center gap-1.5 rounded-sm border border-[#c99348]/75 bg-[#8f2d2a] px-3 py-1.5 text-xs font-semibold text-[#f9eee8] transition hover:bg-[#a63632]"
            >
              {isLastStep ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>¡Empezar!</span>
                </>
              ) : (
                <>
                  <span>Siguiente</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
