import { create } from 'zustand';

import * as api from '../lib/api';
import {
  isMuted,
  playAgentType,
  playDistrictSelect,
  playDrawerToggle,
  playError,
  playEventAltruism,
  playEventBetrayal,
  playPaperFlip,
  playTurnComplete,
  playTurnStart,
  playWaxSeal,
  setMuted,
  subscribeAudio,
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
export type DrawerKind = 'none' | 'ukaz' | 'chronicle' | 'inspector' | 'archive' | 'census';

export interface ChroniclePresetFilter {
  turn?: string;
  character?: string;
  action?: string;
}

const TUTORIAL_SEEN_KEY = 'vistula_ledger_tutorial_seen_v1';
const TUTORIAL_MAX_STEP = 8;

function readTutorialSeen(): boolean {
  try {
    return window.localStorage.getItem(TUTORIAL_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

function writeTutorialSeen(seen: boolean): void {
  try {
    if (seen) {
      window.localStorage.setItem(TUTORIAL_SEEN_KEY, '1');
    } else {
      window.localStorage.removeItem(TUTORIAL_SEEN_KEY);
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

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
  activeDrawer: DrawerKind;
  selectedDistrictId: DistrictId | null;
  selectedCharacterId: string | null;
  inspectedCharacterId: string | null;
  inspectedDistrictId: DistrictId | null;
  tutorialOpen: boolean;
  tutorialStep: number;
  tutorialCompleted: boolean;
  changelogOpen: boolean;
  dispatchCollapsed: boolean;
  replayBubblesNonce: number;
  keepBubblesVisible: boolean;
  chroniclePresetFilter: ChroniclePresetFilter | null;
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
  setActiveDrawer: (drawer: DrawerKind) => void;
  toggleDrawer: (drawer: Exclude<DrawerKind, 'none'>) => void;
  closeDrawer: () => void;
  setSelectedDistrict: (districtId: DistrictId | null, openInspector?: boolean) => void;
  setSelectedCharacter: (
    characterId: string | null,
    districtId?: DistrictId | null,
    openInspector?: boolean,
  ) => void;
  openTutorial: (startStep?: number) => void;
  setTutorialStep: (step: number) => void;
  nextTutorialStep: () => void;
  prevTutorialStep: () => void;
  closeTutorial: (markSeen?: boolean) => void;
  openChangelog: () => void;
  closeChangelog: () => void;
  toggleDispatchCollapsed: () => void;
  setDispatchCollapsed: (collapsed: boolean) => void;
  triggerReplayBubbles: () => void;
  toggleKeepBubblesVisible: () => void;
  openChronicleFiltered: (filter: ChroniclePresetFilter) => void;
  clearChroniclePresetFilter: () => void;
  selectAdjacentCharacter: (direction: -1 | 1) => void;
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
  activeDrawer: 'none',
  selectedDistrictId: null,
  selectedCharacterId: null,
  inspectedCharacterId: null,
  inspectedDistrictId: null,
  tutorialOpen: false,
  tutorialStep: 0,
  tutorialCompleted: readTutorialSeen(),
  changelogOpen: false,
  dispatchCollapsed: false,
  replayBubblesNonce: 0,
  keepBubblesVisible: false,
  chroniclePresetFilter: null,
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
      const [healthResult, ollamaResult] = await Promise.all([
        api.getHealth().catch(() => null),
        api.getOllamaModels().catch(() => null),
      ]);

      if (!healthResult && !ollamaResult) {
        return;
      }

      const prevHealth = get().health;
      const healthModels = healthResult?.models ?? [];
      const ollamaModels = ollamaResult?.models ?? [];
      const models =
        healthModels.length > 0
          ? healthModels
          : ollamaModels.length > 0
            ? ollamaModels
            : [];

      const ollamaOnline =
        healthResult !== null
          ? healthResult.ollama_online
          : (ollamaResult?.ollama_online ?? prevHealth?.ollama_online ?? false);

      const defaultModel =
        healthResult?.default_model ??
        ollamaResult?.default_model ??
        prevHealth?.default_model ??
        'qwen2.5:7b';

      const currentSelected = get().selectedModel;
      const nextSelected =
        models.some((m) => m.name === currentSelected)
          ? currentSelected
          : models.some((m) => m.name === defaultModel)
            ? defaultModel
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
    } catch {
      // Non-blocking refresh; keep current status intact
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
      playPaperFlip();
      set((state) => ({
        activeTimeline: detail,
        selectedModel: detail.model_name || state.selectedModel,
        timelines: upsertSummary(state.timelines, toSummary(detail)),
        activeView: 'workspace',
        activeDrawer: 'none',
        selectedDistrictId: null,
        selectedCharacterId: null,
        inspectedDistrictId: null,
        tutorialOpen: !state.tutorialCompleted,
        tutorialStep: 0,
        isLoading: false,
      }));
    } catch (error) {
      playError();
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
      playWaxSeal();
      set((state) => ({
        activeTimeline: created,
        timelines: upsertSummary(state.timelines, toSummary(created)),
        selectedModel: created.model_name || state.selectedModel,
        activeView: 'workspace',
        activeStageTab: 'map',
        activeDrawer: 'none',
        selectedDistrictId: null,
        selectedCharacterId: null,
        inspectedDistrictId: null,
        tutorialOpen: !state.tutorialCompleted,
        tutorialStep: 0,
        comparisonData: null,
        comparisonTargetId: null,
        isRunningTurn: false,
        thinkingAgents: [],
        liveDecisions: [],
        isLoading: false,
      }));
      return created;
    } catch (error) {
      playError();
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
      playError();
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
      playError();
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
      playWaxSeal();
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
      playError();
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
      playWaxSeal();
      if (payload.ukaz_type === 'amnistia' || payload.ukaz_type === 'racion_extra') {
        window.setTimeout(() => playEventAltruism(), 150);
      }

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
      playError();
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

    playTurnStart();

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
          playAgentType();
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
          const { turn, timeline } = event.data;
          const events = turn.events ?? [];
          const hasBetrayal = events.some(
            (ev) =>
              ev.revealed_secret ||
              ev.action_type === 'robar' ||
              ev.action_type === 'delatar',
          );
          const altruismCount = events.filter(
            (ev) => ev.action_type === 'compartir' || ev.action_type === 'prestar',
          ).length;
          const actionCount = events.filter((ev) => ev.action_type !== null).length;

          playTurnComplete();
          if (hasBetrayal) {
            window.setTimeout(() => playEventBetrayal(), 170);
          } else if (
            altruismCount > 0 &&
            (altruismCount >= 2 || altruismCount * 2 >= Math.max(1, actionCount))
          ) {
            window.setTimeout(() => playEventAltruism(), 170);
          }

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
          playError();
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
      playError();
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
      playPaperFlip();
      return markdown;
    } catch (error) {
      playError();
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
      playPaperFlip();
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
    playPaperFlip();
    set((state) => ({
      activeView: view,
      activeDrawer: view === 'gallery' ? 'none' : state.activeDrawer,
      tutorialOpen: view === 'gallery' ? false : state.tutorialOpen,
    }));
  },

  setActiveStageTab: (tab: StageTab) => {
    playPaperFlip();
    set((state) => ({
      activeStageTab: tab,
      activeDrawer:
        tab === 'archive' && state.activeDrawer === 'archive' ? 'none' : state.activeDrawer,
    }));
  },

  setActiveDrawer: (drawer: DrawerKind) => {
    if (drawer !== get().activeDrawer) {
      playDrawerToggle();
    }
    set({ activeDrawer: drawer });
  },

  toggleDrawer: (drawer: Exclude<DrawerKind, 'none'>) => {
    const current = get().activeDrawer;
    const next: DrawerKind = current === drawer ? 'none' : drawer;
    playDrawerToggle();
    set({ activeDrawer: next });
  },

  closeDrawer: () => {
    if (get().activeDrawer !== 'none') {
      playDrawerToggle();
    }
    set({ activeDrawer: 'none' });
  },

  setSelectedDistrict: (districtId: DistrictId | null, openInspector: boolean = false) => {
    if (districtId) {
      playDistrictSelect();
    }
    set((state) => ({
      selectedDistrictId: districtId,
      inspectedDistrictId: districtId,
      selectedCharacterId: null,
      activeDrawer: openInspector ? 'inspector' : state.activeDrawer,
    }));
  },

  setSelectedCharacter: (
    characterId: string | null,
    districtId: DistrictId | null = null,
    openInspector: boolean = false,
  ) => {
    if (characterId) {
      playDistrictSelect();
    }
    set((state) => ({
      selectedCharacterId: characterId,
      selectedDistrictId: districtId ?? state.selectedDistrictId,
      inspectedDistrictId: districtId ?? state.inspectedDistrictId,
      activeDrawer: openInspector ? 'inspector' : state.activeDrawer,
    }));
  },

  openTutorial: (startStep: number = 0) => {
    playPaperFlip();
    set({
      tutorialOpen: true,
      tutorialStep: Math.max(0, Math.min(TUTORIAL_MAX_STEP, startStep)),
      activeDrawer: 'none',
    });
  },

  setTutorialStep: (step: number) => {
    playPaperFlip();
    set({ tutorialStep: Math.max(0, Math.min(TUTORIAL_MAX_STEP, step)) });
  },

  nextTutorialStep: () => {
    playPaperFlip();
    const current = get().tutorialStep;
    if (current >= TUTORIAL_MAX_STEP) {
      writeTutorialSeen(true);
      set({ tutorialOpen: false, tutorialCompleted: true, tutorialStep: 0 });
      return;
    }
    set({ tutorialStep: current + 1 });
  },

  prevTutorialStep: () => {
    playPaperFlip();
    set((state) => ({ tutorialStep: Math.max(0, state.tutorialStep - 1) }));
  },

  closeTutorial: (markSeen: boolean = true) => {
    if (markSeen) {
      writeTutorialSeen(true);
    }
    set((state) => ({
      tutorialOpen: false,
      tutorialCompleted: markSeen ? true : state.tutorialCompleted,
      tutorialStep: 0,
    }));
  },

  openChangelog: () => {
    playPaperFlip();
    set({ changelogOpen: true });
  },

  closeChangelog: () => {
    set({ changelogOpen: false });
  },

  toggleDispatchCollapsed: () => {
    set((state) => ({ dispatchCollapsed: !state.dispatchCollapsed }));
  },

  setDispatchCollapsed: (collapsed: boolean) => {
    set({ dispatchCollapsed: collapsed });
  },

  triggerReplayBubbles: () => {
    playPaperFlip();
    set((state) => ({ replayBubblesNonce: state.replayBubblesNonce + 1 }));
  },

  toggleKeepBubblesVisible: () => {
    set((state) => ({ keepBubblesVisible: !state.keepBubblesVisible }));
  },

  openChronicleFiltered: (filter: ChroniclePresetFilter) => {
    playDrawerToggle();
    set({
      chroniclePresetFilter: filter,
      activeDrawer: 'chronicle',
    });
  },

  clearChroniclePresetFilter: () => {
    set({ chroniclePresetFilter: null });
  },

  selectAdjacentCharacter: (direction: -1 | 1) => {
    const { activeTimeline, selectedCharacterId, characters } = get();
    if (!activeTimeline || activeTimeline.active_character_ids.length === 0) return;

    const activeIds = activeTimeline.active_character_ids;
    const currentIdx = selectedCharacterId ? activeIds.indexOf(selectedCharacterId) : -1;
    const nextIdx =
      currentIdx === -1
        ? direction > 0
          ? 0
          : activeIds.length - 1
        : (currentIdx + direction + activeIds.length) % activeIds.length;
    const nextCharId = activeIds[nextIdx];
    const latestTurn =
      activeTimeline.turns.length > 0
        ? activeTimeline.turns[activeTimeline.turns.length - 1]
        : null;
    const charDef = characters.find((c) => c.id === nextCharId);
    const nextDistrictId =
      latestTurn?.world_state.agents[nextCharId]?.district ?? charDef?.home_district ?? null;

    playDistrictSelect();
    set((state) => ({
      selectedCharacterId: nextCharId,
      selectedDistrictId: nextDistrictId ?? state.selectedDistrictId,
      inspectedDistrictId: nextDistrictId ?? state.inspectedDistrictId,
    }));
  },

  setInspectedCharacter: (characterId: string | null) => {
    if (characterId) {
      playDistrictSelect();
    }
    set({ inspectedCharacterId: characterId });
  },

  setInspectedDistrict: (districtId: DistrictId | null) => {
    set({ inspectedDistrictId: districtId, selectedDistrictId: districtId });
  },

  clearError: () => {
    set({ errorBanner: null });
  },
}));

subscribeAudio((audioSettings) => {
  if (useLedgerStore.getState().muted !== audioSettings.muted) {
    useLedgerStore.setState({ muted: audioSettings.muted });
  }
});
