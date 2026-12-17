from __future__ import annotations

from datetime import datetime, timezone
import asyncio
import json
import os
import signal
from typing import Any

from fastapi import APIRouter, Body, HTTPException, Request
from fastapi.responses import PlainTextResponse, StreamingResponse

from app.data.catalog import (
    CHARACTERS,
    DISTRICTS,
    SCENARIOS,
    get_character_map,
    get_scenario_map,
)
from app.db.database import (
    check_db_ok,
    checkpoint_wal,
    compare_timelines,
    create_timeline,
    delete_timeline,
    fork_timeline,
    get_timeline_detail,
    list_timelines,
    save_turn_atomic,
    update_latest_turn_ukaz,
    update_timeline,
)
from app.engine.arbiter import (
    apply_ukaz_to_state,
    build_initial_world_state,
    resolve_turn,
)
from app.engine.exporter import export_timeline_markdown
from app.llm.ollama_client import (
    OllamaClient,
    get_concurrency_limit,
    pick_default_model,
)
from app.models.schemas import (
    AgentDecisionResult,
    ApplyUkazRequest,
    CharactersCatalogResponse,
    CompareTimelinesResponse,
    CreateTimelineRequest,
    EventRecord,
    ForkTimelineRequest,
    HealthResponse,
    OllamaModelInfo,
    ShutdownResponse,
    TimelineDetail,
    TimelineSummary,
    TurnMetrics,
    TurnRecord,
    TurnStreamRequest,
    UpdateTimelineRequest,
    WorldState,
    read_app_version,
)

router = APIRouter(prefix="/api")


def _get_ollama(request: Request) -> OllamaClient:
    return request.app.state.ollama


def _compute_fallback_metrics(world_state: WorldState) -> TurnMetrics:
    agents = list(world_state.agents.values())
    n = len(agents)
    avg_morale = round(sum(a.morale for a in agents) / n, 2) if n else 0.0

    trust_vals: list[int] = []
    for actor_id, peers in world_state.trust_matrix.items():
        for peer_id, val in peers.items():
            if actor_id != peer_id:
                trust_vals.append(val)
    avg_trust = round(sum(trust_vals) / len(trust_vals), 2) if trust_vals else 0.0

    wealths = sorted(max(0, a.zlotys) for a in agents)
    total_wealth = sum(wealths)
    if n > 0 and total_wealth > 0:
        weighted = sum((2 * (idx + 1) - n - 1) * val for idx, val in enumerate(wealths))
        gini = round(weighted / (n * total_wealth), 4)
    else:
        gini = 0.0

    return TurnMetrics(
        turn_number=world_state.turn_number,
        bread_price=world_state.bread_price,
        food_reserve=world_state.food_reserve,
        avg_trust=avg_trust,
        city_tension=world_state.city_tension,
        crime_count=0,
        secrets_revealed_count=len(world_state.revealed_secrets),
        gini_wealth=gini,
        avg_morale=avg_morale,
    )


def _unpack_initial_state(
    raw: Any,
) -> tuple[WorldState, TurnMetrics, str]:
    if isinstance(raw, tuple):
        if len(raw) == 3:
            world_state, metrics, summary_text = raw
            return world_state, metrics, str(summary_text)
        if len(raw) == 2:
            world_state, metrics = raw
            summary_text = world_state.last_turn_summary or "Inicio de la crónica en Vistula Ledger."
            return world_state, metrics, summary_text
    if isinstance(raw, WorldState):
        summary_text = raw.last_turn_summary or "Inicio de la crónica en Vistula Ledger."
        return raw, _compute_fallback_metrics(raw), summary_text
    raise TypeError("Formato inesperado devuelto por build_initial_world_state.")


def _format_sse(event: str, data: dict[str, Any]) -> str:
    payload = json.dumps(data, ensure_ascii=False)
    return f"event: {event}\ndata: {payload}\n\n"


@router.get("/health", response_model=HealthResponse)
async def get_health(request: Request) -> HealthResponse:
    ollama = _get_ollama(request)
    db_ok, (ollama_online, models) = await asyncio.gather(
        check_db_ok(),
        ollama.probe_status(),
    )
    default_model = pick_default_model(models)
    status = "ok" if db_ok else "degraded"
    return HealthResponse(
        version=read_app_version(),
        status=status,
        db_ok=db_ok,
        ollama_online=ollama_online,
        models=models,
        default_model=default_model,
    )


@router.get("/characters", response_model=CharactersCatalogResponse)
async def get_characters_catalog() -> CharactersCatalogResponse:
    return CharactersCatalogResponse(
        characters=CHARACTERS,
        districts=DISTRICTS,
        scenarios=SCENARIOS,
    )


@router.get("/ollama/models", response_model=list[OllamaModelInfo])
async def get_ollama_models(request: Request) -> list[OllamaModelInfo]:
    ollama = _get_ollama(request)
    return await ollama.list_models()


@router.get("/timelines", response_model=list[TimelineSummary])
async def get_all_timelines() -> list[TimelineSummary]:
    return await list_timelines()


@router.post("/timelines", response_model=TimelineDetail)
async def create_new_timeline(req: CreateTimelineRequest) -> TimelineDetail:
    char_map = get_character_map()
    unknown_ids = [cid for cid in req.active_character_ids if cid not in char_map]
    if unknown_ids:
        raise HTTPException(
            status_code=422,
            detail=f"Personajes desconocidos: {', '.join(unknown_ids)}",
        )

    if not req.chaos_enabled:
        chaos_ids = [
            cid
            for cid in req.active_character_ids
            if char_map[cid].is_chaos or char_map[cid].block == "caos"
        ]
        if chaos_ids:
            raise HTTPException(
                status_code=422,
                detail=(
                    "Los personajes del Bloque 5 (Caos) solo pueden activarse cuando "
                    f"chaos_enabled=True: {', '.join(chaos_ids)}"
                ),
            )

    scenario = None
    if req.scenario_id is not None:
        scenario_map = get_scenario_map()
        scenario = scenario_map.get(req.scenario_id)
        if scenario is None:
            raise HTTPException(
                status_code=404,
                detail=f"Escenario '{req.scenario_id}' no encontrado.",
            )

    initial_raw = build_initial_world_state(req.seed, req.active_character_ids, scenario)
    world_state, metrics, summary_text = _unpack_initial_state(initial_raw)
    return await create_timeline(req, world_state, metrics, summary_text)


@router.get("/timelines/{timeline_id}", response_model=TimelineDetail)
async def get_timeline(timeline_id: str) -> TimelineDetail:
    detail = await get_timeline_detail(timeline_id)
    if detail is None:
        raise HTTPException(status_code=404, detail="Línea temporal no encontrada.")
    return detail


@router.patch("/timelines/{timeline_id}", response_model=TimelineSummary)
async def patch_timeline(timeline_id: str, req: UpdateTimelineRequest) -> TimelineSummary:
    updated = await update_timeline(timeline_id, req)
    if updated is None:
        raise HTTPException(status_code=404, detail="Línea temporal no encontrada.")
    return updated


@router.delete("/timelines/{timeline_id}")
async def remove_timeline(timeline_id: str) -> dict[str, Any]:
    deleted = await delete_timeline(timeline_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Línea temporal no encontrada.")
    return {"deleted": True, "id": timeline_id}


@router.post("/timelines/{timeline_id}/fork", response_model=TimelineDetail)
async def fork_existing_timeline(
    timeline_id: str,
    req: ForkTimelineRequest,
) -> TimelineDetail:
    detail = await get_timeline_detail(timeline_id)
    if detail is None:
        raise HTTPException(status_code=404, detail="Línea temporal no encontrada.")

    valid_turns = {turn.turn_number for turn in detail.turns}
    if req.from_turn not in valid_turns:
        raise HTTPException(
            status_code=400,
            detail=f"El turno {req.from_turn} no existe en la línea temporal.",
        )

    forked = await fork_timeline(timeline_id, req.from_turn, req.title)
    if forked is None:
        raise HTTPException(
            status_code=400,
            detail="No se pudo bifurcar la línea temporal en el turno indicado.",
        )
    return forked


@router.get("/timelines/{timeline_id}/compare/{other_id}", response_model=CompareTimelinesResponse)
async def compare_two_timelines(
    timeline_id: str,
    other_id: str,
) -> CompareTimelinesResponse:
    comparison = await compare_timelines(timeline_id, other_id)
    if comparison is None:
        raise HTTPException(
            status_code=404,
            detail="Una o ambas líneas temporales no existen.",
        )
    return comparison


@router.post("/timelines/{timeline_id}/ukaz", response_model=TurnRecord)
async def issue_ukaz(timeline_id: str, req: ApplyUkazRequest) -> TurnRecord:
    detail = await get_timeline_detail(timeline_id)
    if detail is None:
        raise HTTPException(status_code=404, detail="Línea temporal no encontrada.")
    if not detail.turns:
        raise HTTPException(status_code=400, detail="La línea temporal no contiene turnos.")

    if req.target_id is not None and req.target_id not in detail.active_character_ids:
        raise HTTPException(
            status_code=422,
            detail=f"El objetivo '{req.target_id}' no pertenece a la línea temporal.",
        )

    latest_turn = detail.turns[-1]
    char_map = get_character_map()
    actor_names = {
        cid: char_map[cid].name
        for cid in detail.active_character_ids
        if cid in char_map
    }
    snapshot = latest_turn.world_state.model_copy(deep=True)
    new_world_state, decree, resolution_text = apply_ukaz_to_state(
        snapshot, req, actor_names
    )
    ukaz_event = EventRecord(
        timeline_id=timeline_id,
        turn_number=latest_turn.turn_number,
        event_kind="ukaz",
        actor_id=None,
        target_id=decree.target_id,
        action_type=None,
        monologue=decree.description,
        resolution_text=resolution_text,
        trust_delta=0,
        revealed_secret=False,
        fallback_used=False,
        created_at=datetime.now(timezone.utc).isoformat(),
    )

    updated = await update_latest_turn_ukaz(
        timeline_id,
        latest_turn.turn_number,
        new_world_state,
        ukaz_event,
    )
    if isinstance(updated, TurnRecord):
        return updated

    refreshed = await get_timeline_detail(timeline_id)
    if refreshed is None or not refreshed.turns:
        raise HTTPException(status_code=404, detail="Línea temporal no encontrada tras actualizar.")
    return refreshed.turns[-1]


@router.post("/timelines/{timeline_id}/turn/stream")
async def stream_turn(
    timeline_id: str,
    request: Request,
    req: TurnStreamRequest | None = Body(default=None),
) -> StreamingResponse:
    detail = await get_timeline_detail(timeline_id)
    if detail is None:
        raise HTTPException(status_code=404, detail="Línea temporal no encontrada.")
    if not detail.turns:
        raise HTTPException(status_code=400, detail="La línea temporal no contiene turnos.")

    ollama = _get_ollama(request)
    model_name = (req.model_name if req and req.model_name else None) or detail.model_name
    models = await ollama.list_models()
    concurrency_limit = get_concurrency_limit(model_name, models)

    latest_turn = detail.turns[-1]
    snapshot = latest_turn.world_state.model_copy(deep=True)
    next_turn = latest_turn.turn_number + 1
    recent_turns = list(detail.turns[-5:])
    char_map = get_character_map()
    active_ids = list(detail.active_character_ids)

    missing_chars = [cid for cid in active_ids if cid not in char_map]
    if missing_chars:
        raise HTTPException(
            status_code=422,
            detail=f"Personajes no encontrados en catálogo: {', '.join(missing_chars)}",
        )

    async def event_generator():
        coord_task: asyncio.Task[None] | None = None
        try:
            yield _format_sse(
                "turn_start",
                {
                    "timeline_id": timeline_id,
                    "turn_number": next_turn,
                    "model_name": model_name,
                    "active_character_ids": active_ids,
                },
            )

            queue: asyncio.Queue[tuple[str, dict[str, Any]] | None] = asyncio.Queue()
            semaphore = asyncio.Semaphore(concurrency_limit)
            results_by_actor: dict[str, AgentDecisionResult] = {}

            async def run_agent(actor_id: str) -> None:
                actor = char_map[actor_id]

                async def on_start() -> None:
                    await queue.put(
                        (
                            "agent_thinking",
                            {
                                "actor_id": actor_id,
                                "turn_number": next_turn,
                            },
                        )
                    )

                result = await ollama.deliberate_agent(
                    model_name=model_name,
                    actor=actor,
                    world_state=snapshot,
                    recent_turns=recent_turns,
                    all_characters=char_map,
                    active_ids=active_ids,
                    semaphore=semaphore,
                    on_start=on_start,
                )
                results_by_actor[actor_id] = result
                await queue.put(
                    (
                        "agent_decision",
                        {
                            **result.model_dump(),
                            "turn_number": next_turn,
                        },
                    )
                )

            async def coordinator() -> None:
                try:
                    tasks = [asyncio.create_task(run_agent(cid)) for cid in active_ids]
                    await asyncio.gather(*tasks)
                finally:
                    await queue.put(None)

            coord_task = asyncio.create_task(coordinator())

            while True:
                if await request.is_disconnected():
                    coord_task.cancel()
                    await asyncio.gather(coord_task, return_exceptions=True)
                    return

                try:
                    item = await asyncio.wait_for(queue.get(), timeout=1.0)
                except asyncio.TimeoutError:
                    continue

                if item is None:
                    break

                ev_name, ev_data = item
                yield _format_sse(ev_name, ev_data)

            await coord_task

            ordered_results = [results_by_actor[cid] for cid in active_ids]
            resolved = resolve_turn(
                detail.seed,
                snapshot,
                ordered_results,
                timeline_id,
            )
            new_world_state, metrics, summary_text, events = resolved

            saved = await save_turn_atomic(
                timeline_id,
                new_world_state,
                summary_text,
                metrics,
                events,
            )

            if isinstance(saved, tuple) and len(saved) == 2:
                turn_record, timeline_summary = saved
            elif isinstance(saved, TurnRecord):
                turn_record = saved
                refreshed = await get_timeline_detail(timeline_id)
                if refreshed is None:
                    raise RuntimeError("No se encontró la línea temporal tras guardar el turno.")
                timeline_summary = TimelineSummary(**refreshed.model_dump(exclude={"turns"}))
            elif isinstance(saved, TimelineDetail):
                turn_record = saved.turns[-1]
                timeline_summary = TimelineSummary(**saved.model_dump(exclude={"turns"}))
            else:
                refreshed = await get_timeline_detail(timeline_id)
                if refreshed is None or not refreshed.turns:
                    raise RuntimeError("No se pudo recuperar el turno guardado.")
                turn_record = refreshed.turns[-1]
                timeline_summary = TimelineSummary(**refreshed.model_dump(exclude={"turns"}))

            yield _format_sse(
                "turn_resolved",
                {
                    "turn": turn_record.model_dump(),
                    "timeline": timeline_summary.model_dump(),
                },
            )
        except asyncio.CancelledError:
            if coord_task is not None and not coord_task.done():
                coord_task.cancel()
                await asyncio.gather(coord_task, return_exceptions=True)
            raise
        except Exception as exc:
            if coord_task is not None and not coord_task.done():
                coord_task.cancel()
                await asyncio.gather(coord_task, return_exceptions=True)
            yield _format_sse(
                "turn_error",
                {
                    "message": str(exc),
                    "turn_number": next_turn,
                },
            )

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/timelines/{timeline_id}/export/markdown")
async def export_timeline_md(timeline_id: str) -> PlainTextResponse:
    detail = await get_timeline_detail(timeline_id)
    if detail is None:
        raise HTTPException(status_code=404, detail="Línea temporal no encontrada.")

    markdown_text = export_timeline_markdown(detail)
    return PlainTextResponse(
        content=markdown_text,
        media_type="text/markdown; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="vistula-ledger-{timeline_id}.md"'
        },
    )


@router.post("/system/shutdown", response_model=ShutdownResponse)
async def shutdown_system(request: Request) -> ShutdownResponse:
    ollama = _get_ollama(request)

    model_names: list[str] = []
    try:
        timelines = await list_timelines()
        model_names = [t.model_name for t in timelines if t.model_name]
    except Exception:
        model_names = []

    unloaded_models = await ollama.unload_models(model_names)
    vram_released = True

    try:
        await checkpoint_wal()
        wal_checkpointed = True
    except Exception:
        wal_checkpointed = False

    loop = asyncio.get_running_loop()

    def _trigger_exit() -> None:
        server = getattr(request.app.state, "uvicorn_server", None)
        if server is not None:
            server.should_exit = True
            return
        os.kill(os.getpid(), signal.SIGTERM)

    loop.call_later(0.25, _trigger_exit)

    return ShutdownResponse(
        status="shutting_down",
        vram_released=vram_released,
        wal_checkpointed=wal_checkpointed,
        unloaded_models=unloaded_models,
    )
