from __future__ import annotations

from pathlib import Path
from typing import Literal
from pydantic import BaseModel, Field, field_validator


def read_app_version() -> str:
    """Lee la versión única de Vistula Ledger desde VERSION en la raíz del proyecto."""
    version_file = Path(__file__).resolve().parents[3] / "VERSION"
    try:
        raw = version_file.read_text(encoding="utf-8").strip()
        return raw or "1.0.0"
    except OSError:
        return "1.0.0"


ActionType = Literal[
    "trabajar",
    "comerciar",
    "prestar",
    "compartir",
    "robar",
    "delatar",
    "observar",
    "predicar_agitar",
]

DistrictId = Literal[
    "stocznia",
    "rynek",
    "ratusz",
    "kamienice",
    "cisne_negro",
    "kosciol",
    "poddasze",
]

UkazType = Literal[
    "escasez",
    "impuesto",
    "rumor",
    "amnistia",
    "racion_extra",
]

BlockId = Literal[
    "autoridad",
    "mercado",
    "intelectuales",
    "supervivencia",
    "caos",
]

EventKind = Literal[
    "decision",
    "resolution",
    "ukaz",
    "system",
]


class CharacterDef(BaseModel):
    id: str
    name: str
    short_name: str
    role: str
    block: BlockId
    block_label: str
    is_chaos: bool = False
    ethical_doctrine: str
    doctrine_summary: str
    home_district: DistrictId
    biography: str
    psychology: str
    contradictions: str
    city_role: str
    quote: str
    voice_style: str
    secret_pool: list[str]
    initial_zlotys: int
    initial_rations: int
    initial_morale: int
    initial_suspicion: int
    work_yield: int
    altruism_bias: float
    risk_tolerance: float
    vigilance: float
    accent_color: str


class DistrictDef(BaseModel):
    id: DistrictId
    name: str
    subtitle: str
    description: str
    x: float
    y: float
    flavor_tag: str
    is_chaos_landmark: bool = False


class UkazDecree(BaseModel):
    id: str
    ukaz_type: UkazType
    title: str
    description: str
    intensity: int = Field(default=2, ge=1, le=3)
    target_id: str | None = None
    issued_turn: int
    remaining_turns: int


class ScenarioPreset(BaseModel):
    id: str
    title: str
    subtitle: str
    description: str
    seed: int
    chaos_enabled: bool
    recommended_character_ids: list[str]
    initial_bread_price: int
    initial_food_reserve: int
    initial_tension: int
    initial_ukaz: list[UkazDecree] = Field(default_factory=list)


class AgentState(BaseModel):
    character_id: str
    district: DistrictId
    zlotys: int
    rations: int
    morale: int
    suspicion: int
    secret: str
    secret_revealed: bool = False
    last_action: ActionType | None = None
    last_opening_phrases: list[str] = Field(default_factory=list)
    milestones: list[str] = Field(default_factory=list)


class DebtRecord(BaseModel):
    id: str
    creditor_id: str
    debtor_id: str
    amount: int
    created_turn: int
    due_turn: int
    paid: bool = False
    defaulted: bool = False


class RevealedSecretEntry(BaseModel):
    character_id: str
    secret: str
    revealed_turn: int
    exposed_by: str | None = None


class TurnMetrics(BaseModel):
    turn_number: int
    bread_price: int
    food_reserve: int
    avg_trust: float
    city_tension: int
    crime_count: int
    secrets_revealed_count: int
    gini_wealth: float
    avg_morale: float


class WorldState(BaseModel):
    turn_number: int
    bread_price: int
    food_reserve: int
    city_tension: int
    agents: dict[str, AgentState]
    trust_matrix: dict[str, dict[str, int]]
    debts: list[DebtRecord] = Field(default_factory=list)
    active_ukaz: list[UkazDecree] = Field(default_factory=list)
    revealed_secrets: list[RevealedSecretEntry] = Field(default_factory=list)
    last_turn_summary: str = ""


class TurnDecision(BaseModel):
    action_type: ActionType
    target_id: str | None = None
    target_district: DistrictId | None = None
    amount: int = Field(default=0, ge=0, le=20)
    monologue: str = Field(min_length=8, max_length=600)
    reasoning_tag: str = Field(default="deliberacion", max_length=60)


class AgentDecisionResult(BaseModel):
    actor_id: str
    decision: TurnDecision
    fallback_used: bool = False
    error_note: str | None = None
    latency_ms: int = 0


class EventRecord(BaseModel):
    id: int | None = None
    timeline_id: str
    turn_number: int
    event_kind: EventKind
    actor_id: str | None = None
    target_id: str | None = None
    action_type: ActionType | None = None
    monologue: str | None = None
    resolution_text: str
    trust_delta: int = 0
    revealed_secret: bool = False
    fallback_used: bool = False
    created_at: str


class TurnRecord(BaseModel):
    turn_number: int
    world_state: WorldState
    summary_text: str
    ukaz: list[UkazDecree]
    metrics: TurnMetrics
    events: list[EventRecord] = Field(default_factory=list)
    created_at: str


class TimelineSummary(BaseModel):
    id: str
    title: str
    parent_timeline_id: str | None = None
    forked_from_turn: int | None = None
    seed: int
    model_name: str
    chaos_enabled: bool
    active_character_ids: list[str]
    latest_turn: int = 0
    created_at: str
    updated_at: str


class TimelineDetail(TimelineSummary):
    turns: list[TurnRecord]


class OllamaModelInfo(BaseModel):
    name: str
    size_gb: float
    parameter_size: str
    is_heavy: bool


class HealthResponse(BaseModel):
    version: str = Field(default_factory=read_app_version)
    status: str
    db_ok: bool
    ollama_online: bool
    models: list[OllamaModelInfo]
    default_model: str


class CharactersCatalogResponse(BaseModel):
    characters: list[CharacterDef]
    districts: list[DistrictDef]
    scenarios: list[ScenarioPreset]


class CreateTimelineRequest(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    seed: int
    model_name: str = "qwen2.5:7b"
    chaos_enabled: bool = False
    active_character_ids: list[str]
    scenario_id: str | None = None

    @field_validator("active_character_ids")
    @classmethod
    def validate_active_characters(cls, value: list[str]) -> list[str]:
        unique_ids = list(dict.fromkeys(value))
        if len(unique_ids) != len(value):
            raise ValueError("active_character_ids no debe contener duplicados.")
        if not (4 <= len(unique_ids) <= 8):
            raise ValueError("Se requieren entre 4 y 8 personajes activos.")
        return unique_ids


class UpdateTimelineRequest(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=120)
    model_name: str | None = Field(default=None, min_length=1, max_length=120)


class ForkTimelineRequest(BaseModel):
    from_turn: int = Field(ge=0)
    title: str = Field(min_length=1, max_length=120)


class ApplyUkazRequest(BaseModel):
    ukaz_type: UkazType
    intensity: int = Field(default=2, ge=1, le=3)
    target_id: str | None = None


class TurnStreamRequest(BaseModel):
    model_name: str | None = None


class CompareTurnPoint(BaseModel):
    turn_number: int
    base: TurnMetrics | None = None
    other: TurnMetrics | None = None


class CompareTimelinesResponse(BaseModel):
    base_timeline: TimelineSummary
    other_timeline: TimelineSummary
    common_fork_turn: int | None = None
    series: list[CompareTurnPoint]


class ShutdownResponse(BaseModel):
    status: str
    vram_released: bool
    wal_checkpointed: bool
    unloaded_models: list[str]
