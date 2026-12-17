export type ActionType =
  | 'trabajar'
  | 'comerciar'
  | 'prestar'
  | 'compartir'
  | 'robar'
  | 'delatar'
  | 'observar'
  | 'predicar_agitar';

export type DistrictId =
  | 'stocznia'
  | 'rynek'
  | 'ratusz'
  | 'kamienice'
  | 'cisne_negro'
  | 'kosciol'
  | 'poddasze';

export type UkazType =
  | 'escasez'
  | 'impuesto'
  | 'rumor'
  | 'amnistia'
  | 'racion_extra';

export type BlockId =
  | 'autoridad'
  | 'mercado'
  | 'intelectuales'
  | 'supervivencia'
  | 'caos';

export type EventKind = 'decision' | 'resolution' | 'ukaz' | 'system';

export interface CharacterDef {
  id: string;
  name: string;
  short_name: string;
  role: string;
  block: BlockId;
  block_label: string;
  is_chaos: boolean;
  ethical_doctrine: string;
  doctrine_summary: string;
  home_district: DistrictId;
  biography: string;
  psychology: string;
  contradictions: string;
  city_role: string;
  quote: string;
  voice_style: string;
  secret_pool: string[];
  initial_zlotys: number;
  initial_rations: number;
  initial_morale: number;
  initial_suspicion: number;
  work_yield: number;
  altruism_bias: number;
  risk_tolerance: number;
  vigilance: number;
  accent_color: string;
}

export interface DistrictDef {
  id: DistrictId;
  name: string;
  subtitle: string;
  description: string;
  x: number;
  y: number;
  flavor_tag: string;
  is_chaos_landmark: boolean;
}

export interface UkazDecree {
  id: string;
  ukaz_type: UkazType;
  title: string;
  description: string;
  intensity: number;
  target_id: string | null;
  issued_turn: number;
  remaining_turns: number;
}

export interface ScenarioPreset {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  seed: number;
  chaos_enabled: boolean;
  recommended_character_ids: string[];
  initial_bread_price: number;
  initial_food_reserve: number;
  initial_tension: number;
  initial_ukaz: UkazDecree[];
}

export interface AgentState {
  character_id: string;
  district: DistrictId;
  zlotys: number;
  rations: number;
  morale: number;
  suspicion: number;
  secret: string;
  secret_revealed: boolean;
  last_action: ActionType | null;
  last_opening_phrases: string[];
  milestones: string[];
}

export interface DebtRecord {
  id: string;
  creditor_id: string;
  debtor_id: string;
  amount: number;
  created_turn: number;
  due_turn: number;
  paid: boolean;
  defaulted: boolean;
}

export interface RevealedSecretEntry {
  character_id: string;
  secret: string;
  revealed_turn: number;
  exposed_by: string | null;
}

export interface TurnMetrics {
  turn_number: number;
  bread_price: number;
  food_reserve: number;
  avg_trust: number;
  city_tension: number;
  crime_count: number;
  secrets_revealed_count: number;
  gini_wealth: number;
  avg_morale: number;
}

export interface WorldState {
  turn_number: number;
  bread_price: number;
  food_reserve: number;
  city_tension: number;
  agents: Record<string, AgentState>;
  trust_matrix: Record<string, Record<string, number>>;
  debts: DebtRecord[];
  active_ukaz: UkazDecree[];
  revealed_secrets: RevealedSecretEntry[];
  last_turn_summary: string;
}

export interface TurnDecision {
  action_type: ActionType;
  target_id: string | null;
  target_district: DistrictId | null;
  amount: number;
  monologue: string;
  reasoning_tag: string;
}

export interface AgentDecisionResult {
  actor_id: string;
  decision: TurnDecision;
  fallback_used: boolean;
  error_note: string | null;
  latency_ms: number;
}

export interface EventRecord {
  id: number | null;
  timeline_id: string;
  turn_number: number;
  event_kind: EventKind;
  actor_id: string | null;
  target_id: string | null;
  action_type: ActionType | null;
  monologue: string | null;
  resolution_text: string;
  trust_delta: number;
  revealed_secret: boolean;
  fallback_used: boolean;
  created_at: string;
}

export interface TurnRecord {
  turn_number: number;
  world_state: WorldState;
  summary_text: string;
  ukaz: UkazDecree[];
  metrics: TurnMetrics;
  events: EventRecord[];
  created_at: string;
}

export interface TimelineSummary {
  id: string;
  title: string;
  parent_timeline_id: string | null;
  forked_from_turn: number | null;
  seed: number;
  model_name: string;
  chaos_enabled: boolean;
  active_character_ids: string[];
  latest_turn: number;
  created_at: string;
  updated_at: string;
}

export interface TimelineDetail extends TimelineSummary {
  turns: TurnRecord[];
}

export interface OllamaModelInfo {
  name: string;
  size_gb: number;
  parameter_size: string;
  is_heavy: boolean;
}

export interface HealthResponse {
  version?: string;
  status: string;
  db_ok: boolean;
  ollama_online: boolean;
  models: OllamaModelInfo[];
  default_model: string;
}

export interface CharactersCatalogResponse {
  characters: CharacterDef[];
  districts: DistrictDef[];
  scenarios: ScenarioPreset[];
}

export interface CreateTimelineRequest {
  title: string;
  seed: number;
  model_name?: string;
  chaos_enabled?: boolean;
  active_character_ids: string[];
  scenario_id?: string | null;
}

export interface UpdateTimelineRequest {
  title?: string | null;
  model_name?: string | null;
}

export interface ForkTimelineRequest {
  from_turn: number;
  title: string;
}

export interface ApplyUkazRequest {
  ukaz_type: UkazType;
  intensity?: number;
  target_id?: string | null;
}

export interface TurnStreamRequest {
  model_name?: string | null;
}

export interface CompareTurnPoint {
  turn_number: number;
  base: TurnMetrics | null;
  other: TurnMetrics | null;
}

export interface CompareTimelinesResponse {
  base_timeline: TimelineSummary;
  other_timeline: TimelineSummary;
  common_fork_turn: number | null;
  series: CompareTurnPoint[];
}

export interface ShutdownResponse {
  status: string;
  vram_released: boolean;
  wal_checkpointed: boolean;
  unloaded_models: string[];
}

export type SSEEvent =
  | {
      event: 'turn_start';
      data: {
        timeline_id: string;
        turn_number: number;
        model_name: string;
        active_character_ids: string[];
      };
    }
  | {
      event: 'agent_thinking';
      data: {
        actor_id: string;
        turn_number: number;
      };
    }
  | {
      event: 'agent_decision';
      data: AgentDecisionResult & { turn_number: number };
    }
  | {
      event: 'turn_resolved';
      data: {
        turn: TurnRecord;
        timeline: TimelineSummary;
      };
    }
  | {
      event: 'turn_error';
      data: {
        message: string;
        turn_number?: number;
      };
    };
