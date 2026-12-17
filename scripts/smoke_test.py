"""Suite de pruebas automatizadas completamente offline para Vistula Ledger."""

from __future__ import annotations

import asyncio
import gc
import os
import sqlite3
import sys
import tempfile
from contextlib import closing
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[1]
BACKEND_DIR = ROOT_DIR / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

_TMP_DIR = tempfile.TemporaryDirectory(prefix="vistula_smoke_")
_DB_PATH = Path(_TMP_DIR.name) / "smoke_test.db"
os.environ["VISTULA_DB_PATH"] = str(_DB_PATH)

from fastapi.testclient import TestClient  # noqa: E402

from app.data.catalog import (  # noqa: E402
    CHARACTERS,
    DISTRICTS,
    SCENARIOS,
    get_character_map,
)
from app.db.database import (  # noqa: E402
    compare_timelines,
    create_timeline,
    fork_timeline,
    get_db_path,
    get_timeline_detail,
    init_db,
    save_turn_atomic,
    update_latest_turn_ukaz,
)
from app.engine.arbiter import (  # noqa: E402
    apply_ukaz_to_state,
    build_initial_world_state,
    resolve_turn,
)
from app.engine.exporter import export_timeline_markdown  # noqa: E402
from app.llm.ollama_client import OllamaClient  # noqa: E402
from app.main import app  # noqa: E402
from app.models.schemas import (  # noqa: E402
    AgentDecisionResult,
    ApplyUkazRequest,
    CreateTimelineRequest,
    EventRecord,
    TurnDecision,
)

EXPECTED_DISTRICTS = {
    "stocznia",
    "rynek",
    "ratusz",
    "kamienice",
    "cisne_negro",
    "kosciol",
    "poddasze",
}
EXPECTED_BLOCKS = {"autoridad", "mercado", "intelectuales", "supervivencia", "caos"}
POLISH_DIACRITICS = ("ł", "ś", "ń", "ź", "ć", "ą", "ę", "ó")


def _select_six_with_chaos() -> list[str]:
    char_map = get_character_map()
    non_chaos = [c.id for c in CHARACTERS if not c.is_chaos][:4]
    chaos = [c.id for c in CHARACTERS if c.is_chaos][:2]
    selected = non_chaos + chaos
    assert len(selected) == 6
    assert any(char_map[cid].block == "caos" for cid in selected)
    return selected


def _synthetic_decisions(
    active_ids: list[str],
    turn_index: int,
    variant: str = "base",
) -> list[AgentDecisionResult]:
    results: list[AgentDecisionResult] = []
    for idx, actor_id in enumerate(active_ids):
        target_id = active_ids[(idx + 1) % len(active_ids)]
        if variant == "child":
            action = "robar" if idx % 2 == 0 else "delatar"
            amount = 4
            tag = "ruptura"
        elif (turn_index + idx) % 3 == 0:
            action = "trabajar"
            target_id = None
            amount = 0
            tag = "oficio"
        elif (turn_index + idx) % 3 == 1:
            action = "compartir"
            amount = 1
            tag = "solidaridad"
        else:
            action = "comerciar"
            amount = 3
            tag = "intercambio"

        results.append(
            AgentDecisionResult(
                actor_id=actor_id,
                decision=TurnDecision(
                    action_type=action,
                    target_id=target_id,
                    target_district=None,
                    amount=amount,
                    monologue=(
                        f"Turno {turn_index} ({variant}): {actor_id} evalúa el precio del pan "
                        f"y decide {action}."
                    ),
                    reasoning_tag=tag,
                ),
                fallback_used=False,
                error_note=None,
                latency_ms=5,
            )
        )
    return results


def test_block_1_catalog() -> None:
    assert len(CHARACTERS) == 16, f"Se esperaban 16 personajes, hay {len(CHARACTERS)}"
    blocks = {c.block for c in CHARACTERS}
    assert blocks == EXPECTED_BLOCKS, f"Bloques inesperados: {blocks}"
    chaos_chars = [c for c in CHARACTERS if c.block == "caos"]
    assert len(chaos_chars) == 4 and all(c.is_chaos for c in chaos_chars)

    assert len(DISTRICTS) == 7, f"Se esperaban 7 distritos, hay {len(DISTRICTS)}"
    district_ids = {d.id for d in DISTRICTS}
    assert district_ids == EXPECTED_DISTRICTS, f"IDs de distrito inválidos: {district_ids}"

    assert len(SCENARIOS) == 4, f"Se esperaban 4 escenarios, hay {len(SCENARIOS)}"

    for char in CHARACTERS:
        assert len(char.secret_pool) >= 3, (
            f"Personaje {char.id} tiene menos de 3 secretos ({len(char.secret_pool)})"
        )

    catalog_text = " ".join(
        [c.model_dump_json() for c in CHARACTERS]
        + [d.model_dump_json() for d in DISTRICTS]
        + [s.model_dump_json() for s in SCENARIOS]
    ).lower()
    present_diacritics = [ch for ch in POLISH_DIACRITICS if ch in catalog_text]
    assert len(present_diacritics) == len(POLISH_DIACRITICS), (
        f"Diacríticos polacos faltantes en catálogo: {set(POLISH_DIACRITICS) - set(present_diacritics)}"
    )
    print(
        "PASS [1/7] Catálogo: 16 personajes en 5 bloques, 7 distritos fijos, "
        f"4 escenarios, 3+ secretos/personaje, diacríticos polacos={''.join(present_diacritics)}"
    )


def test_block_2_determinism() -> None:
    active_ids = _select_six_with_chaos()
    scenario = SCENARIOS[0]
    seed = 202604

    state_a, metrics_a, summary_a = build_initial_world_state(seed, active_ids, scenario)
    state_b, metrics_b, summary_b = build_initial_world_state(seed, active_ids, scenario)

    assert state_a.model_dump() == state_b.model_dump(), "El estado inicial no es determinista"
    assert metrics_a.model_dump() == metrics_b.model_dump(), "Las métricas iniciales difieren"
    assert summary_a == summary_b

    decisions = _synthetic_decisions(active_ids, turn_index=1, variant="base")
    res_state_a, res_metrics_a, res_summary_a, _ = resolve_turn(
        seed, state_a, decisions, "tl-det-a"
    )
    res_state_b, res_metrics_b, res_summary_b, _ = resolve_turn(
        seed, state_b, decisions, "tl-det-b"
    )

    assert res_state_a.bread_price == res_state_b.bread_price
    assert res_state_a.food_reserve == res_state_b.food_reserve
    assert res_state_a.trust_matrix == res_state_b.trust_matrix
    assert res_metrics_a.model_dump() == res_metrics_b.model_dump()
    assert res_summary_a == res_summary_b
    print("PASS [2/7] Determinismo del árbitro: misma semilla -> estado, métricas y confianza idénticos")


def test_block_3_trust_bounds() -> None:
    active_ids = _select_six_with_chaos()
    state, _, _ = build_initial_world_state(9191, active_ids, SCENARIOS[0])

    extreme_actions = ["robar", "delatar", "compartir", "prestar", "predicar_agitar", "robar"]
    for turn_idx in range(1, 5):
        prev_matrix = {
            a: dict(peers) for a, peers in state.trust_matrix.items()
        }
        decisions: list[AgentDecisionResult] = []
        for idx, actor_id in enumerate(active_ids):
            target_id = active_ids[(idx + 1) % len(active_ids)]
            action = extreme_actions[(idx + turn_idx) % len(extreme_actions)]
            decisions.append(
                AgentDecisionResult(
                    actor_id=actor_id,
                    decision=TurnDecision(
                        action_type=action,
                        target_id=target_id,
                        target_district=None,
                        amount=5,
                        monologue=f"Acción extrema {action} en turno {turn_idx} sobre {target_id}.",
                        reasoning_tag="presion",
                    ),
                    fallback_used=False,
                    error_note=None,
                    latency_ms=2,
                )
            )

        state, _, _, _ = resolve_turn(9191, state, decisions, "tl-trust-bounds")

        for actor_id, peers in state.trust_matrix.items():
            for peer_id, new_val in peers.items():
                assert -100 <= new_val <= 100, (
                    f"Confianza fuera de [-100, +100]: {actor_id}->{peer_id}={new_val}"
                )
                delta = new_val - prev_matrix[actor_id][peer_id]
                assert -25 <= delta <= 25, (
                    f"Delta por turno excede [-25, +25]: {actor_id}->{peer_id} delta={delta}"
                )

    print("PASS [3/7] Límites de confianza: deltas en [-25, +25] y matriz completa en [-100, +100]")


async def test_block_4_and_5_persistence_fork_compare_and_export() -> None:
    await init_db()
    db_path = get_db_path()
    assert db_path == _DB_PATH, f"VISTULA_DB_PATH ignorado: {db_path} != {_DB_PATH}"

    with closing(sqlite3.connect(str(db_path))) as conn:
        mode = conn.execute("PRAGMA journal_mode;").fetchone()[0]
        assert str(mode).lower() == "wal", f"Se esperaba modo WAL, encontrado: {mode}"

    active_ids = _select_six_with_chaos()
    char_map = get_character_map()
    actor_names = {cid: char_map[cid].name for cid in active_ids}
    seed = 7742
    req = CreateTimelineRequest(
        title="Crónica Base del Vístula",
        seed=seed,
        model_name="qwen2.5:7b",
        chaos_enabled=True,
        active_character_ids=active_ids,
        scenario_id=SCENARIOS[0].id,
    )
    init_state, init_metrics, init_summary = build_initial_world_state(
        seed, active_ids, SCENARIOS[0]
    )
    base_detail = await create_timeline(req, init_state, init_metrics, init_summary)

    # Turno 1
    t1_decisions = _synthetic_decisions(active_ids, turn_index=1, variant="base")
    t1_state, t1_metrics, t1_summary, t1_events = resolve_turn(
        seed, base_detail.turns[-1].world_state, t1_decisions, base_detail.id
    )
    await save_turn_atomic(base_detail.id, t1_state, t1_summary, t1_metrics, t1_events)

    # Aplicar Ukaz tras el turno 1
    ukaz_req = ApplyUkazRequest(
        ukaz_type="rumor",
        intensity=2,
        target_id=active_ids[0],
    )
    ukaz_state, ukaz_decree, ukaz_res_text = apply_ukaz_to_state(
        t1_state, ukaz_req, actor_names
    )
    ukaz_event = EventRecord(
        timeline_id=base_detail.id,
        turn_number=1,
        event_kind="ukaz",
        actor_id=None,
        target_id=ukaz_decree.target_id,
        action_type=None,
        monologue=None,
        resolution_text=ukaz_res_text,
        trust_delta=0,
        revealed_secret=False,
        fallback_used=False,
        created_at=t1_events[0].created_at,
    )
    updated_t1 = await update_latest_turn_ukaz(base_detail.id, 1, ukaz_state, ukaz_event)
    assert updated_t1 is not None
    assert len(updated_t1.ukaz) >= len(t1_state.active_ukaz) + 1

    # Turno 2 en línea base
    t2_decisions = _synthetic_decisions(active_ids, turn_index=2, variant="base")
    t2_state, t2_metrics, t2_summary, t2_events = resolve_turn(
        seed, updated_t1.world_state, t2_decisions, base_detail.id
    )
    await save_turn_atomic(base_detail.id, t2_state, t2_summary, t2_metrics, t2_events)

    # Bifurcar desde el turno 1
    child_detail = await fork_timeline(base_detail.id, from_turn=1, title="Rama Rebelde")
    assert child_detail is not None
    assert child_detail.parent_timeline_id == base_detail.id
    assert child_detail.forked_from_turn == 1
    assert [t.turn_number for t in child_detail.turns] == [0, 1]

    # Turno 2 alternativo en rama hija
    child_t2_decisions = _synthetic_decisions(active_ids, turn_index=2, variant="child")
    child_t2_state, child_t2_metrics, child_t2_summary, child_t2_events = resolve_turn(
        seed, child_detail.turns[-1].world_state, child_t2_decisions, child_detail.id
    )
    await save_turn_atomic(
        child_detail.id, child_t2_state, child_t2_summary, child_t2_metrics, child_t2_events
    )

    comparison = await compare_timelines(base_detail.id, child_detail.id)
    assert comparison is not None
    assert comparison.common_fork_turn == 1, (
        f"common_fork_turn esperado=1, recibido={comparison.common_fork_turn}"
    )
    assert [pt.turn_number for pt in comparison.series] == [0, 1, 2]
    assert comparison.series[1].base is not None and comparison.series[1].other is not None
    assert comparison.series[1].base.model_dump() == comparison.series[1].other.model_dump()
    assert comparison.series[2].base is not None and comparison.series[2].other is not None
    assert (
        comparison.series[2].base.city_tension != comparison.series[2].other.city_tension
        or comparison.series[2].base.crime_count != comparison.series[2].other.crime_count
    )

    print(
        "PASS [4/7] Persistencia SQLite WAL + Ukaz + bifurcación (fork_timeline) "
        "+ comparación alineada (common_fork_turn == 1)"
    )

    # Bloque 5: Exportación Markdown
    full_child = await get_timeline_detail(child_detail.id)
    assert full_child is not None
    md = export_timeline_markdown(full_child)
    assert md.startswith("# Vistula Ledger — Rama Rebelde")
    assert "## Elenco y Secretos" in md
    assert "## Bitácora Turno a Turno" in md
    assert "### Turno 0" in md and "### Turno 1" in md and "### Turno 2" in md
    for cid in active_ids:
        assert char_map[cid].name in md
    assert "Secreto (" in md
    print("PASS [5/7] Exportación Markdown: crónica válida con encabezados, personajes, secretos y turnos")


async def test_block_6_triple_layer_json_fallback() -> None:
    active_ids = _select_six_with_chaos()
    char_map = get_character_map()
    actor = char_map[active_ids[0]]
    world_state, _, _ = build_initial_world_state(1234, active_ids, SCENARIOS[0])

    client = OllamaClient()
    post_calls: list[dict] = []

    async def mock_post_chat(payload: dict) -> dict:
        post_calls.append(payload)
        return {
            "message": {
                "content": "{esto_no_es_json_valido"
                if len(post_calls) == 1
                else '{"action_type": "accion_inexistente", "monologue": "corto"}'
            }
        }

    client._post_chat = mock_post_chat  # type: ignore[method-assign]
    try:
        semaphore = asyncio.Semaphore(2)
        result = await client.deliberate_agent(
            model_name="qwen2.5:7b",
            actor=actor,
            world_state=world_state,
            recent_turns=[],
            all_characters=char_map,
            active_ids=active_ids,
            semaphore=semaphore,
        )
    finally:
        await client.close()

    assert len(post_calls) == 2, f"Se esperaban 2 intentos (Capa 1 + Capa 2), hubo {len(post_calls)}"
    assert post_calls[0]["options"]["temperature"] > post_calls[1]["options"]["temperature"]
    assert result.fallback_used is True, "Debió activar Capa 3 (fallback_used=True)"
    assert result.actor_id == actor.id
    assert isinstance(result.decision, TurnDecision)
    assert result.error_note
    print("PASS [6/7] Triple capa JSON: intenta Capa 1 + Capa 2 y cae limpiamente en Capa 3 (fallback_used=True)")


def test_block_7_fastapi_endpoints() -> None:
    active_ids = _select_six_with_chaos()
    with TestClient(app) as client:
        r_health = client.get("/api/health")
        assert r_health.status_code == 200, r_health.text
        health_data = r_health.json()
        expected_version = (ROOT_DIR / "VERSION").read_text(encoding="utf-8").strip()
        assert health_data["version"] == expected_version, (
            f"Versión inesperada en /api/health: {health_data.get('version')} != {expected_version}"
        )
        assert health_data["db_ok"] is True

        r_chars = client.get("/api/characters")
        assert r_chars.status_code == 200, r_chars.text
        chars_data = r_chars.json()
        assert len(chars_data["characters"]) == 16
        assert len(chars_data["districts"]) == 7
        assert len(chars_data["scenarios"]) == 4

        r_create = client.post(
            "/api/timelines",
            json={
                "title": "Prueba API Offline",
                "seed": 5511,
                "model_name": "qwen2.5:7b",
                "chaos_enabled": True,
                "active_character_ids": active_ids,
                "scenario_id": SCENARIOS[0].id,
            },
        )
        assert r_create.status_code == 200, r_create.text
        created = r_create.json()
        tl_id = created["id"]

        r_get = client.get(f"/api/timelines/{tl_id}")
        assert r_get.status_code == 200, r_get.text
        fetched = r_get.json()
        assert fetched["id"] == tl_id
        assert fetched["active_character_ids"] == active_ids

        r_ukaz = client.post(
            f"/api/timelines/{tl_id}/ukaz",
            json={"ukaz_type": "escasez", "intensity": 2, "target_id": None},
        )
        assert r_ukaz.status_code == 200, r_ukaz.text
        ukaz_turn = r_ukaz.json()
        assert any(u["ukaz_type"] == "escasez" for u in ukaz_turn["ukaz"])

        async def mock_deliberate_agent(**kwargs) -> AgentDecisionResult:
            actor = kwargs["actor"]
            on_start = kwargs.get("on_start")
            if on_start is not None:
                await on_start()
            return AgentDecisionResult(
                actor_id=actor.id,
                decision=TurnDecision(
                    action_type="trabajar",
                    target_id=None,
                    target_district=None,
                    amount=0,
                    monologue=f"{actor.short_name} mantiene la calma y trabaja durante el racionamiento.",
                    reasoning_tag="oficio",
                ),
                fallback_used=False,
                error_note=None,
                latency_ms=4,
            )

        orig_deliberate = app.state.ollama.deliberate_agent
        app.state.ollama.deliberate_agent = mock_deliberate_agent  # type: ignore[method-assign]
        try:
            r_stream = client.post(f"/api/timelines/{tl_id}/turn/stream", json={})
            assert r_stream.status_code == 200, r_stream.text
            stream_body = r_stream.text
            assert "event: turn_start" in stream_body
            assert "event: agent_decision" in stream_body
            assert "event: turn_resolved" in stream_body
            assert '"turn_number": 1' in stream_body or '"turn_number":1' in stream_body
        finally:
            app.state.ollama.deliberate_agent = orig_deliberate

        r_md = client.get(f"/api/timelines/{tl_id}/export/markdown")
        assert r_md.status_code == 200, r_md.text
        assert "Prueba API Offline" in r_md.text
        assert "## Elenco y Secretos" in r_md.text

    print(
        "PASS [7/7] Endpoints FastAPI (TestClient): /api/health, /api/characters, "
        "/api/timelines, /ukaz, /turn/stream (SSE), /export/markdown"
    )


def main() -> None:
    try:
        test_block_1_catalog()
        test_block_2_determinism()
        test_block_3_trust_bounds()
        asyncio.run(test_block_4_and_5_persistence_fork_compare_and_export())
        asyncio.run(test_block_6_triple_layer_json_fallback())
        test_block_7_fastapi_endpoints()
        print("\nALL SMOKE TESTS PASSED (7/7)")
    finally:
        gc.collect()
        _TMP_DIR.cleanup()


if __name__ == "__main__":
    main()
