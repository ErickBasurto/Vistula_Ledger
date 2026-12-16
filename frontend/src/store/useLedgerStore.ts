import { create } from 'zustand';

import * as api from '../lib/api';
import {
  isMuted,
  playPaperRustle,
  playTurnBell,
  playTypewriterTick,
  playWaxSealStamp,
  setMuted,
} from '../lib/audio';
import type {
  AgentDecisionResult,
  ApplyUkazRequest,
  CharacterDef,
  CompareTimelinesResponse,
  CreateTimelineRequest,
  DistrictDef,
  DistrictId,
  HealthResponse,
  ScenarioPreset,
  SSEEvent,
  TimelineDetail,
  TimelineSummary,
  TurnRecord,
  UkazType,
} from '../types/api';

export type ActiveView = 'gallery' | 'workspace';
export type StageTab = 'map' | 'graph' | 'archive';
export type ShutdownState = 'idle' | 'confirming' | 'shutting_down' | 'closed';

let activeTurnController: AbortController | null = null;

function abortActiveTurn(): void {
  if (activeTurnController) {
    activeTurnController.abort();
    activeTurnController = null;
  }
}

function toSummary(detail: TimelineDetail): TimelineSummary {
  const { turns: _turns, ...summary } = detail;
  return summary;
}

function upsertSummary(list: TimelineSummary[], next: TimelineSummary): TimelineSummary[] {
  const exists = list.some((item) => item.id === next.id);
  const updated = exists
    ? list.map((item) => (item.id === next.id ? next : item))
    : [next, ...list];
  return [...updated].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}

function triggerMarkdownDownload(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface LedgerStoreState {
  health: HealthResponse | null;
  characters: CharacterDef[];
  districts: DistrictDef[];
  scenarios: ScenarioPreset[];
  timelines: TimelineSummary[];
  activeTimeline: TimelineDetail | null;
  selectedModel: string;
  activeView: ActiveView;
  activeStageTab: StageTab;
  inspectedCharacterId: string | null;
  inspectedDistrictId: DistrictId | null;
  isRunningTurn: boolean;
  thinkingAgents: string[];
  liveDecisions: Array<AgentDecisionResult & { turn_number?: number }>;
  comparisonData: CompareTimelinesResponse | null;
  comparisonTargetId: string | null;
  muted: boolean;
  shutdownState: ShutdownState;
  errorBanner: string | null;
  isLoading: boolean;

  bootstrap: () => Promise<void>;
  refreshModels: () => Promise<void>;
  setSelectedModel: (model: string) => void;
  selectTimeline: (timelineId: string) => Promise<void>;
  createTimeline: (payload: CreateTimelineRequest) => Promise<TimelineDetail | null>;
  renameTimeline: (timelineId: string, title: string) => Promise<void>;
  deleteTimeline: (timelineId: string) => Promise<void>;
  forkTimeline: (timelineId: string, fromTurn: number, title: string) => Promise<TimelineDetail | null>;
  loadComparison: (baseId: string, otherId: string) => Promise<void>;
  clearComparison: () => void;
  applyUkaz: ((ukazType: UkazType, intensity?: number, targetId?: string | null) => Promise<void>) &
    ((payload: ApplyUkazRequest) => Promise<void>);
  runNextTurn: () => Promise<void>;
  exportMarkdown: (timelineId?: string) => Promise<string | null>;
  toggleMute: () => void;
  requestShutdown: () => void;
  cancelShutdown: () => void;
  confirmShutdown: () => Promise<void>;
  setActiveView: (view: ActiveView) => void;
  setActiveStageTab: (tab: StageTab) => void;
  setInspectedCharacter: (characterId: string | null) => void;
  setInspectedDistrict: (districtId: DistrictId | null) => void;
  clearError: () => void;
}

export const useLedgerStore = create<LedgerStoreState>((set, get) => ({
  health: null,
  characters: [],
  districts: [],
  scenarios: [],
  timelines: [],
  activeTimeline: null,
  selectedModel: 'qwen2.5:7b',
  activeView: 'gallery',
  activeStageTab: 'map',
  inspectedCharacterId: null,
  inspectedDistrictId: null,
  isRunningTurn: false,
  thinkingAgents: [],
  liveDecisions: [],
  comparisonData: null,
  comparisonTargetId: null,
  muted: isMuted(),
  shutdownState: 'idle',
  errorBanner: null,
  isLoading: false,

  bootstrap: async () => {
    set({ isLoading: true, errorBanner: null });
    try {
      const [health, catalog, timelines] = await Promise.all([
        api.getHealth(),
        api.getCharactersCatalog(),
        api.listTimelines(),
      ]);

      const availableModels = health.models ?? [];
      const currentSelected = get().selectedModel;
      const defaultModel =
        availableModels.some((m) => m.name === currentSelected)
          ? currentSelected
          : availableModels.some((m) => m.name === health.default_model)
            ? health.default_model
            : (availableModels[0]?.name ?? health.default_model ?? 'qwen2.5:7b');

      set({
        health,
        characters: catalog.characters,
        districts: catalog.districts,
        scenarios: catalog.scenarios,
        timelines: [...timelines].sort((a, b) => b.updated_at.localeCompare(a.updated_at)),
        selectedModel: defaultModel,
        isLoading: false,
      });
    } catch (error) {
      set({
        isLoading: false,
        errorBanner:
          error instanceof Error
            ? error.message
            : 'No se pudo inicializar Vistula Ledger.',
      });
    }
  },

  refreshModels: async () => {
    try {
      const [ollamaResult, healthResult] = await Promise.all([
        api.getOllamaModels(),
        api.getHealth().catch(() => null),
      ]);

      const prevHealth = get().health;
      const models = ollamaResult.models.length > 0
        ? ollamaResult.models
        : (healthResult?.models ?? prevHealth?.models ?? []);
      const ollamaOnline = healthResult?.ollama_online ?? ollamaResult.ollama_online;
      const defaultModel =
        ollamaResult.default_model ??
        healthResult?.default_model ??
        prevHealth?.default_model ??
        'qwen2.5:7b';

      const currentSelected = get().selectedModel;
      const nextSelected =
        models.some((m) => m.name === currentSelected)
          ? currentSelected
          : (models[0]?.name ?? currentSelected ?? defaultModel);

      set({
        health: {
          status: healthResult?.status ?? prevHealth?.status ?? 'ok',
          db_ok: healthResult?.db_ok ?? prevHealth?.db_ok ?? true,
          ollama_online: ollamaOnline,
          models,
          default_model: defaultModel,
        },
        selectedModel: nextSelected,
      });
    } catch (error) {
      set({
        errorBanner:
          error instanceof Error
            ? error.message
            : 'No se pudieron actualizar los modelos de Ollama.',
      });
    }
  },

  setSelectedModel: (model: string) => {
    set({ selectedModel: model });
    const active = get().activeTimeline;
    if (active && active.model_name !== model) {
      set((state) => ({
        activeTimeline: state.activeTimeline
          ? { ...state.activeTimeline, model_name: model }
          : null,
      }));
      void api
        .updateTimeline(active.id, { model_name: model })
        .then((updated) => {
          set((state) => ({
            timelines: upsertSummary(state.timelines, updated),
          }));
        })
        .catch(() => {
          // Non-blocking preference sync
        });
    }
  },

  selectTimeline: async (timelineId: string) => {
    abortActiveTurn();
    set({
      isLoading: true,
      isRunningTurn: false,
      thinkingAgents: [],
      liveDecisions: [],
      errorBanner: null,
      comparisonData: null,
      comparisonTargetId: null,
    });
    try {
      const detail = await api.getTimeline(timelineId);
      playPaperRustle();
      set((state) => ({
        activeTimeline: detail,
        selectedModel: detail.model_name || state.selectedModel,
        timelines: upsertSummary(state.timelines, toSummary(detail)),
        activeView: 'workspace',
        inspectedDistrictId: null,
        isLoading: false,
      }));
    } catch (error) {
      set({
        isLoading: false,
        errorBanner:
          error instanceof Error ? error.message : 'No se pudo cargar la crónica.',
      });
    }
  },

  createTimeline: async (payload: CreateTimelineRequest) => {
    abortActiveTurn();
    set({ isLoading: true, errorBanner: null });
    try {
      const created = await api.createTimeline({
        ...payload,
        model_name: payload.model_name ?? get().selectedModel,
      });
      playWaxSealStamp();
      set((state) => ({
        activeTimeline: created,
        timelines: upsertSummary(state.timelines, toSummary(created)),
        selectedModel: created.model_name || state.selectedModel,
        activeView: 'workspace',
        activeStageTab: 'map',
        inspectedDistrictId: null,
        comparisonData: null,
        comparisonTargetId: null,
        isRunningTurn: false,
        thinkingAgents: [],
        liveDecisions: [],
        isLoading: false,
      }));
      return created;
    } catch (error) {
      set({
        isLoading: false,
        errorBanner:
          error instanceof Error ? error.message : 'No se pudo crear la crónica.',
      });
      return null;
    }
  },

  renameTimeline: async (timelineId: string, title: string) => {
    const cleanTitle = title.trim();
    if (!cleanTitle) return;
    try {
      const updated = await api.updateTimeline(timelineId, { title: cleanTitle });
      set((state) => ({
        timelines: upsertSummary(state.timelines, updated),
        activeTimeline:
          state.activeTimeline?.id === timelineId
            ? { ...state.activeTimeline, title: updated.title, updated_at: updated.updated_at }
            : state.activeTimeline,
      }));
    } catch (error) {
      set({
        errorBanner:
          error instanceof Error ? error.message : 'No se pudo renombrar la crónica.',
      });
    }
  },

  deleteTimeline: async (timelineId: string) => {
    try {
      await api.deleteTimeline(timelineId);
      set((state) => {
        const remaining = state.timelines.filter((item) => item.id !== timelineId);
        const deletingActive = state.activeTimeline?.id === timelineId;
        if (deletingActive) {
          abortActiveTurn();
        }
        return {
          timelines: remaining,
          activeTimeline: deletingActive ? null : state.activeTimeline,
          activeView: deletingActive ? 'gallery' : state.activeView,
          comparisonData:
            state.comparisonTargetId === timelineId || deletingActive
              ? null
              : state.comparisonData,
          comparisonTargetId:
            state.comparisonTargetId === timelineId || deletingActive
              ? null
              : state.comparisonTargetId,
        };
      });
    } catch (error) {
      set({
        errorBanner:
          error instanceof Error ? error.message : 'No se pudo eliminar la crónica.',
      });
    }
  },

  forkTimeline: async (timelineId: string, fromTurn: number, title: string) => {
    set({ isLoading: true, errorBanner: null });
    try {
      const forked = await api.forkTimeline(timelineId, {
        from_turn: fromTurn,
        title: title.trim() || `Bifurcación T${fromTurn}`,
      });
      playWaxSealStamp();
      set((state) => ({
        activeTimeline: forked,
        timelines: upsertSummary(state.timelines, toSummary(forked)),
        activeView: 'workspace',
        comparisonData: null,
        comparisonTargetId: null,
        isLoading: false,
      }));
      return forked;
    } catch (error) {
      set({
        isLoading: false,
        errorBanner:
          error instanceof Error
            ? error.message
            : 'No se pudo bifurcar la línea temporal.',
      });
      return null;
    }
  },

  loadComparison: async (baseId: string, otherId: string) => {
    set({ comparisonTargetId: otherId, errorBanner: null });
    try {
      const data = await api.compareTimelines(baseId, otherId);
      set({ comparisonData: data, comparisonTargetId: otherId });
    } catch (error) {
      set({
        errorBanner:
          error instanceof Error
            ? error.message
            : 'No se pudieron comparar las líneas temporales.',
      });
    }
  },

  clearComparison: () => {
    set({ comparisonData: null, comparisonTargetId: null });
  },

  applyUkaz: async (
    ukazOrPayload: UkazType | ApplyUkazRequest,
    intensity: number = 2,
    targetId: string | null = null,
  ): Promise<void> => {
    const active = get().activeTimeline;
    if (!active) return;

    const payload: ApplyUkazRequest =
      typeof ukazOrPayload === 'string'
        ? {
            ukaz_type: ukazOrPayload,
            intensity,
            target_id: targetId ?? null,
          }
        : {
            ukaz_type: ukazOrPayload.ukaz_type,
            intensity: ukazOrPayload.intensity ?? 2,
            target_id: ukazOrPayload.target_id ?? null,
          };

    set({ errorBanner: null });
    try {
      const result = await api.applyUkaz(active.id, payload);
      playWaxSealStamp();

      if (
        result &&
        typeof result === 'object' &&
        'turns' in result &&
        Array.isArray((result as TimelineDetail).turns)
      ) {
        const detail = result as TimelineDetail;
        set((state) => ({
          activeTimeline: detail,
          timelines: upsertSummary(state.timelines, toSummary(detail)),
        }));
      } else if (
        result &&
        typeof result === 'object' &&
        'turn_number' in result &&
        'world_state' in result
      ) {
        const updatedTurn = result as TurnRecord;
        set((state) => {
          if (!state.activeTimeline || state.activeTimeline.id !== active.id) {
            return {};
          }
          const filtered = state.activeTimeline.turns.filter(
            (t) => t.turn_number !== updatedTurn.turn_number,
          );
          const nextTurns = [...filtered, updatedTurn].sort(
            (a, b) => a.turn_number - b.turn_number,
          );
          return {
            activeTimeline: {
              ...state.activeTimeline,
              turns: nextTurns,
            },
          };
        });
      } else {
        const refreshed = await api.getTimeline(active.id);
        set((state) => ({
          activeTimeline: refreshed,
          timelines: upsertSummary(state.timelines, toSummary(refreshed)),
        }));
      }
    } catch (error) {
      set({
        errorBanner:
          error instanceof Error ? error.message : 'No se pudo promulgar el ukaz.',
      });
    }
  },

  runNextTurn: async () => {
    const { activeTimeline, isRunningTurn, selectedModel } = get();
    if (!activeTimeline || isRunningTurn) return;

    abortActiveTurn();
    const controller = new AbortController();
    activeTurnController = controller;

    set({
      isRunningTurn: true,
      thinkingAgents: [],
      liveDecisions: [],
      errorBanner: null,
    });

    const handleSseEvent = (event: SSEEvent) => {
      switch (event.event) {
        case 'turn_start': {
          set({
            thinkingAgents: [],
            liveDecisions: [],
          });
          break;
        }
        case 'agent_thinking': {
          const actorId = event.data.actor_id;
          set((state) => ({
            thinkingAgents: state.thinkingAgents.includes(actorId)
              ? state.thinkingAgents
              : [...state.thinkingAgents, actorId],
          }));
          break;
        }
        case 'agent_decision': {
          playTypewriterTick();
          const decisionResult = event.data;
          set((state) => ({
            thinkingAgents: state.thinkingAgents.filter(
              (id) => id !== decisionResult.actor_id,
            ),
            liveDecisions: [
              ...state.liveDecisions.filter(
                (item) => item.actor_id !== decisionResult.actor_id,
              ),
              decisionResult,
            ],
          }));
          break;
        }
        case 'turn_resolved': {
          playTurnBell();
          const { turn, timeline } = event.data;
          set((state) => {
            const current = state.activeTimeline;
            if (!current || current.id !== timeline.id) {
              return {
                timelines: upsertSummary(state.timelines, timeline),
                isRunningTurn: false,
                thinkingAgents: [],
                liveDecisions: [],
              };
            }
            const existingTurns = current.turns.filter(
              (t) => t.turn_number !== turn.turn_number,
            );
            const nextTurns = [...existingTurns, turn].sort(
              (a, b) => a.turn_number - b.turn_number,
            );
            const updatedDetail: TimelineDetail = {
              ...current,
              ...timeline,
              turns: nextTurns,
            };
            return {
              activeTimeline: updatedDetail,
              timelines: upsertSummary(state.timelines, timeline),
              isRunningTurn: false,
              thinkingAgents: [],
              liveDecisions: [],
            };
          });
          break;
        }
        case 'turn_error': {
          set({
            errorBanner: event.data.message || 'Error al ejecutar el turno.',
            isRunningTurn: false,
            thinkingAgents: [],
          });
          break;
        }
      }
    };

    try {
      await api.streamNextTurn(
        activeTimeline.id,
        selectedModel || activeTimeline.model_name,
        handleSseEvent,
        controller.signal,
      );

      if (get().isRunningTurn) {
        const refreshed = await api.getTimeline(activeTimeline.id);
        set((state) => ({
          activeTimeline: refreshed,
          timelines: upsertSummary(state.timelines, toSummary(refreshed)),
          isRunningTurn: false,
          thinkingAgents: [],
          liveDecisions: [],
        }));
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return;
      }
      set({
        isRunningTurn: false,
        thinkingAgents: [],
        errorBanner:
          error instanceof Error
            ? error.message
            : 'Interrupción durante la deliberación del turno.',
      });
    } finally {
      if (activeTurnController === controller) {
        activeTurnController = null;
      }
    }
  },

  exportMarkdown: async (timelineId?: string) => {
    const id = timelineId ?? get().activeTimeline?.id;
    if (!id) return null;

    try {
      const markdown = await api.exportTimelineMarkdown(id);
      const summary =
        get().activeTimeline?.id === id
          ? get().activeTimeline
          : get().timelines.find((t) => t.id === id);
      const safeSlug = (summary?.title || id)
        .toLowerCase()
        .replace(/[^a-z0-9]+/gi, '-')
        .replace(/^-+|-+$/g, '');
      triggerMarkdownDownload(`vistula-ledger-${safeSlug || id}.md`, markdown);
      playPaperRustle();
      return markdown;
    } catch (error) {
      set({
        errorBanner:
          error instanceof Error ? error.message : 'No se pudo exportar el expediente.',
      });
      return null;
    }
  },

  toggleMute: () => {
    const nextMuted = !get().muted;
    setMuted(nextMuted);
    set({ muted: nextMuted });
    if (!nextMuted) {
      playPaperRustle();
    }
  },

  requestShutdown: () => {
    set({ shutdownState: 'confirming' });
  },

  cancelShutdown: () => {
    set({ shutdownState: 'idle' });
  },

  confirmShutdown: async () => {
    abortActiveTurn();
    set({ shutdownState: 'shutting_down', isRunningTurn: false, thinkingAgents: [] });
    try {
      await api.shutdownApp();
      set({ shutdownState: 'closed' });
    } catch {
      set({ shutdownState: 'closed' });
    }
  },

  setActiveView: (view: ActiveView) => {
    playPaperRustle();
    set({ activeView: view });
  },

  setActiveStageTab: (tab: StageTab) => {
    playPaperRustle();
    set({ activeStageTab: tab });
  },

  setInspectedCharacter: (characterId: string | null) => {
    if (characterId) {
      playPaperRustle();
    }
    set({ inspectedCharacterId: characterId });
  },

  setInspectedDistrict: (districtId: DistrictId | null) => {
    set({ inspectedDistrictId: districtId });
  },

  clearError: () => {
    set({ errorBanner: null });
  },
}));
