from __future__ import annotations

import json
import os
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import AsyncIterator
from uuid import uuid4

import aiosqlite

from app.models.schemas import (
    CompareTimelinesResponse,
    CompareTurnPoint,
    CreateTimelineRequest,
    EventRecord,
    TimelineDetail,
    TimelineSummary,
    TurnMetrics,
    TurnRecord,
    UkazDecree,
    UpdateTimelineRequest,
    WorldState,
)


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def get_db_path() -> Path:
    """Devuelve la ruta de la base de datos SQLite configurada o la ruta por defecto."""
    env_path = os.environ.get("VISTULA_DB_PATH")
    if env_path and env_path.strip():
        return Path(env_path.strip()).expanduser().resolve()
    return Path(__file__).resolve().parent / "vistula.db"


@asynccontextmanager
async def _open_connection() -> AsyncIterator[aiosqlite.Connection]:
    db_path = get_db_path()
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = await aiosqlite.connect(str(db_path), isolation_level=None)
    conn.row_factory = aiosqlite.Row
    try:
        await conn.execute("PRAGMA journal_mode=WAL;")
        await conn.execute("PRAGMA foreign_keys=ON;")
        await conn.execute("PRAGMA busy_timeout=5000;")
        yield conn
    finally:
        await conn.close()


async def init_db() -> None:
    """Inicializa el esquema SQLite en modo WAL con llaves foráneas habilitadas."""
    async with _open_connection() as conn:
        await conn.execute(
            """
            CREATE TABLE IF NOT EXISTS timelines (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                parent_timeline_id TEXT REFERENCES timelines(id) ON DELETE SET NULL,
                forked_from_turn INTEGER,
                seed INTEGER NOT NULL,
                model_name TEXT NOT NULL,
                chaos_enabled INTEGER NOT NULL,
                active_character_ids_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            """
        )
        await conn.execute(
            """
            CREATE TABLE IF NOT EXISTS turns (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                timeline_id TEXT NOT NULL REFERENCES timelines(id) ON DELETE CASCADE,
                turn_number INTEGER NOT NULL,
                world_state_json TEXT NOT NULL,
                summary_text TEXT NOT NULL,
                ukaz_json TEXT NOT NULL,
                metrics_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                UNIQUE(timeline_id, turn_number)
            );
            """
        )
        await conn.execute(
            """
            CREATE TABLE IF NOT EXISTS events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                timeline_id TEXT NOT NULL REFERENCES timelines(id) ON DELETE CASCADE,
                turn_number INTEGER NOT NULL,
                event_kind TEXT NOT NULL,
                actor_id TEXT,
                target_id TEXT,
                action_type TEXT,
                monologue TEXT,
                resolution_text TEXT NOT NULL,
                trust_delta INTEGER NOT NULL DEFAULT 0,
                revealed_secret INTEGER NOT NULL DEFAULT 0,
                fallback_used INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );
            """
        )
        await conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_turns_timeline_turn ON turns(timeline_id, turn_number);"
        )
        await conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_events_timeline_turn ON events(timeline_id, turn_number);"
        )


async def check_db_ok() -> bool:
    """Verifica que la base de datos responde a una consulta trivial."""
    try:
        async with _open_connection() as conn:
            cursor = await conn.execute("SELECT 1;")
            row = await cursor.fetchone()
            return row is not None and row[0] == 1
    except Exception:
        return False


async def checkpoint_wal() -> bool:
    """Ejecuta un checkpoint WAL para consolidar páginas pendientes antes del cierre."""
    try:
        async with _open_connection() as conn:
            await conn.execute("PRAGMA wal_checkpoint(TRUNCATE);")
            return True
    except Exception:
        return False


def _row_to_timeline_summary(row: aiosqlite.Row, latest_turn: int) -> TimelineSummary:
    return TimelineSummary(
        id=row["id"],
        title=row["title"],
        parent_timeline_id=row["parent_timeline_id"],
        forked_from_turn=row["forked_from_turn"],
        seed=row["seed"],
        model_name=row["model_name"],
        chaos_enabled=bool(row["chaos_enabled"]),
        active_character_ids=json.loads(row["active_character_ids_json"]),
        latest_turn=latest_turn,
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


def _row_to_event(row: aiosqlite.Row) -> EventRecord:
    return EventRecord(
        id=row["id"],
        timeline_id=row["timeline_id"],
        turn_number=row["turn_number"],
        event_kind=row["event_kind"],
        actor_id=row["actor_id"],
        target_id=row["target_id"],
        action_type=row["action_type"],
        monologue=row["monologue"],
        resolution_text=row["resolution_text"],
        trust_delta=row["trust_delta"],
        revealed_secret=bool(row["revealed_secret"]),
        fallback_used=bool(row["fallback_used"]),
        created_at=row["created_at"],
    )


def _row_to_turn_record(row: aiosqlite.Row, events: list[EventRecord]) -> TurnRecord:
    ukaz_list = [UkazDecree.model_validate(item) for item in json.loads(row["ukaz_json"])]
    return TurnRecord(
        turn_number=row["turn_number"],
        world_state=WorldState.model_validate_json(row["world_state_json"]),
        summary_text=row["summary_text"],
        ukaz=ukaz_list,
        metrics=TurnMetrics.model_validate_json(row["metrics_json"]),
        events=events,
        created_at=row["created_at"],
    )


async def _insert_events(
    conn: aiosqlite.Connection,
    events: list[EventRecord],
) -> list[EventRecord]:
    stored: list[EventRecord] = []
    for ev in events:
        cursor = await conn.execute(
            """
            INSERT INTO events (
                timeline_id,
                turn_number,
                event_kind,
                actor_id,
                target_id,
                action_type,
                monologue,
                resolution_text,
                trust_delta,
                revealed_secret,
                fallback_used,
                created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
            """,
            (
                ev.timeline_id,
                ev.turn_number,
                ev.event_kind,
                ev.actor_id,
                ev.target_id,
                ev.action_type,
                ev.monologue,
                ev.resolution_text,
                ev.trust_delta,
                int(ev.revealed_secret),
                int(ev.fallback_used),
                ev.created_at,
            ),
        )
        stored.append(ev.model_copy(update={"id": cursor.lastrowid}))
    return stored


async def create_timeline(
    req: CreateTimelineRequest,
    world_state: WorldState,
    metrics: TurnMetrics,
    summary_text: str,
) -> TimelineDetail:
    """Crea una nueva línea temporal junto con su Turno 0 inicial en una transacción."""
    timeline_id = uuid4().hex[:12]
    now = _utc_now_iso()
    ukaz_json = json.dumps([u.model_dump() for u in world_state.active_ukaz], ensure_ascii=False)
    active_ids_json = json.dumps(req.active_character_ids, ensure_ascii=False)

    initial_event = EventRecord(
        timeline_id=timeline_id,
        turn_number=0,
        event_kind="system",
        actor_id=None,
        target_id=None,
        action_type=None,
        monologue=None,
        resolution_text=summary_text,
        trust_delta=0,
        revealed_secret=False,
        fallback_used=False,
        created_at=now,
    )

    async with _open_connection() as conn:
        await conn.execute("BEGIN IMMEDIATE;")
        try:
            await conn.execute(
                """
                INSERT INTO timelines (
                    id,
                    title,
                    parent_timeline_id,
                    forked_from_turn,
                    seed,
                    model_name,
                    chaos_enabled,
                    active_character_ids_json,
                    created_at,
                    updated_at
                ) VALUES (?, ?, NULL, NULL, ?, ?, ?, ?, ?, ?);
                """,
                (
                    timeline_id,
                    req.title,
                    req.seed,
                    req.model_name,
                    int(req.chaos_enabled),
                    active_ids_json,
                    now,
                    now,
                ),
            )
            await conn.execute(
                """
                INSERT INTO turns (
                    timeline_id,
                    turn_number,
                    world_state_json,
                    summary_text,
                    ukaz_json,
                    metrics_json,
                    created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?);
                """,
                (
                    timeline_id,
                    world_state.turn_number,
                    world_state.model_dump_json(),
                    summary_text,
                    ukaz_json,
                    metrics.model_dump_json(),
                    now,
                ),
            )
            stored_events = await _insert_events(conn, [initial_event])
            await conn.execute("COMMIT;")
        except Exception:
            await conn.execute("ROLLBACK;")
            raise

    turn_zero = TurnRecord(
        turn_number=world_state.turn_number,
        world_state=world_state,
        summary_text=summary_text,
        ukaz=list(world_state.active_ukaz),
        metrics=metrics,
        events=stored_events,
        created_at=now,
    )
    return TimelineDetail(
        id=timeline_id,
        title=req.title,
        parent_timeline_id=None,
        forked_from_turn=None,
        seed=req.seed,
        model_name=req.model_name,
        chaos_enabled=req.chaos_enabled,
        active_character_ids=list(req.active_character_ids),
        latest_turn=world_state.turn_number,
        created_at=now,
        updated_at=now,
        turns=[turn_zero],
    )


async def list_timelines() -> list[TimelineSummary]:
    """Lista todas las líneas temporales ordenadas de la más reciente a la más antigua."""
    async with _open_connection() as conn:
        cursor = await conn.execute(
            """
            SELECT
                t.*,
                COALESCE(MAX(tr.turn_number), 0) AS latest_turn
            FROM timelines t
            LEFT JOIN turns tr ON tr.timeline_id = t.id
            GROUP BY t.id
            ORDER BY t.updated_at DESC, t.created_at DESC;
            """
        )
        rows = await cursor.fetchall()
        return [_row_to_timeline_summary(row, int(row["latest_turn"])) for row in rows]


async def get_timeline_detail(timeline_id: str) -> TimelineDetail | None:
    """Obtiene el detalle completo de una línea temporal con todos sus turnos y eventos."""
    async with _open_connection() as conn:
        t_cur = await conn.execute(
            "SELECT * FROM timelines WHERE id = ?;",
            (timeline_id,),
        )
        t_row = await t_cur.fetchone()
        if t_row is None:
            return None

        turns_cur = await conn.execute(
            "SELECT * FROM turns WHERE timeline_id = ? ORDER BY turn_number ASC;",
            (timeline_id,),
        )
        turn_rows = await turns_cur.fetchall()

        events_cur = await conn.execute(
            "SELECT * FROM events WHERE timeline_id = ? ORDER BY turn_number ASC, id ASC;",
            (timeline_id,),
        )
        event_rows = await events_cur.fetchall()

    events_by_turn: dict[int, list[EventRecord]] = {}
    for erow in event_rows:
        ev = _row_to_event(erow)
        events_by_turn.setdefault(ev.turn_number, []).append(ev)

    turns = [
        _row_to_turn_record(trow, events_by_turn.get(int(trow["turn_number"]), []))
        for trow in turn_rows
    ]
    latest_turn = turns[-1].turn_number if turns else 0
    summary = _row_to_timeline_summary(t_row, latest_turn)
    return TimelineDetail(**summary.model_dump(), turns=turns)


async def update_timeline(
    timeline_id: str,
    req: UpdateTimelineRequest,
) -> TimelineSummary | None:
    """Actualiza el título o modelo de una línea temporal existente."""
    async with _open_connection() as conn:
        await conn.execute("BEGIN IMMEDIATE;")
        try:
            t_cur = await conn.execute(
                "SELECT * FROM timelines WHERE id = ?;",
                (timeline_id,),
            )
            row = await t_cur.fetchone()
            if row is None:
                await conn.execute("ROLLBACK;")
                return None

            new_title = req.title if req.title is not None else row["title"]
            new_model = req.model_name if req.model_name is not None else row["model_name"]
            now = _utc_now_iso()

            await conn.execute(
                """
                UPDATE timelines
                SET title = ?, model_name = ?, updated_at = ?
                WHERE id = ?;
                """,
                (new_title, new_model, now, timeline_id),
            )

            latest_cur = await conn.execute(
                "SELECT COALESCE(MAX(turn_number), 0) AS latest_turn FROM turns WHERE timeline_id = ?;",
                (timeline_id,),
            )
            latest_row = await latest_cur.fetchone()
            latest_turn = int(latest_row["latest_turn"]) if latest_row else 0

            updated_cur = await conn.execute(
                "SELECT * FROM timelines WHERE id = ?;",
                (timeline_id,),
            )
            updated_row = await updated_cur.fetchone()
            await conn.execute("COMMIT;")
        except Exception:
            await conn.execute("ROLLBACK;")
            raise

    if updated_row is None:
        return None
    return _row_to_timeline_summary(updated_row, latest_turn)


async def delete_timeline(timeline_id: str) -> bool:
    """Elimina una línea temporal y sus turnos/eventos asociados."""
    async with _open_connection() as conn:
        await conn.execute("BEGIN IMMEDIATE;")
        try:
            cursor = await conn.execute(
                "DELETE FROM timelines WHERE id = ?;",
                (timeline_id,),
            )
            deleted = cursor.rowcount > 0
            await conn.execute("COMMIT;")
            return deleted
        except Exception:
            await conn.execute("ROLLBACK;")
            raise


async def save_turn_atomic(
    timeline_id: str,
    world_state: WorldState,
    summary_text: str,
    metrics: TurnMetrics,
    events: list[EventRecord],
) -> TurnRecord:
    """Persiste un turno completo y todos sus eventos en una única transacción atómica."""
    now = _utc_now_iso()
    ukaz_json = json.dumps([u.model_dump() for u in world_state.active_ukaz], ensure_ascii=False)

    async with _open_connection() as conn:
        await conn.execute("BEGIN IMMEDIATE;")
        try:
            await conn.execute(
                """
                INSERT INTO turns (
                    timeline_id,
                    turn_number,
                    world_state_json,
                    summary_text,
                    ukaz_json,
                    metrics_json,
                    created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?);
                """,
                (
                    timeline_id,
                    world_state.turn_number,
                    world_state.model_dump_json(),
                    summary_text,
                    ukaz_json,
                    metrics.model_dump_json(),
                    now,
                ),
            )
            stored_events = await _insert_events(conn, events)
            await conn.execute(
                "UPDATE timelines SET updated_at = ? WHERE id = ?;",
                (now, timeline_id),
            )
            await conn.execute("COMMIT;")
        except Exception:
            await conn.execute("ROLLBACK;")
            raise

    return TurnRecord(
        turn_number=world_state.turn_number,
        world_state=world_state,
        summary_text=summary_text,
        ukaz=list(world_state.active_ukaz),
        metrics=metrics,
        events=stored_events,
        created_at=now,
    )


async def update_latest_turn_ukaz(
    timeline_id: str,
    turn_number: int,
    world_state: WorldState,
    ukaz_event: EventRecord,
) -> TurnRecord | None:
    """Actualiza el último turno tras promulgar un Ukaz e inserta su evento correspondiente."""
    now = _utc_now_iso()
    ukaz_json = json.dumps([u.model_dump() for u in world_state.active_ukaz], ensure_ascii=False)

    async with _open_connection() as conn:
        await conn.execute("BEGIN IMMEDIATE;")
        try:
            t_cur = await conn.execute(
                "SELECT * FROM turns WHERE timeline_id = ? AND turn_number = ?;",
                (timeline_id, turn_number),
            )
            t_row = await t_cur.fetchone()
            if t_row is None:
                await conn.execute("ROLLBACK;")
                return None

            await conn.execute(
                """
                UPDATE turns
                SET world_state_json = ?, ukaz_json = ?
                WHERE timeline_id = ? AND turn_number = ?;
                """,
                (world_state.model_dump_json(), ukaz_json, timeline_id, turn_number),
            )
            await _insert_events(conn, [ukaz_event])
            await conn.execute(
                "UPDATE timelines SET updated_at = ? WHERE id = ?;",
                (now, timeline_id),
            )

            refreshed_turn_cur = await conn.execute(
                "SELECT * FROM turns WHERE timeline_id = ? AND turn_number = ?;",
                (timeline_id, turn_number),
            )
            refreshed_turn_row = await refreshed_turn_cur.fetchone()

            events_cur = await conn.execute(
                "SELECT * FROM events WHERE timeline_id = ? AND turn_number = ? ORDER BY id ASC;",
                (timeline_id, turn_number),
            )
            event_rows = await events_cur.fetchall()
            await conn.execute("COMMIT;")
        except Exception:
            await conn.execute("ROLLBACK;")
            raise

    if refreshed_turn_row is None:
        return None
    return _row_to_turn_record(refreshed_turn_row, [_row_to_event(r) for r in event_rows])


async def fork_timeline(
    timeline_id: str,
    from_turn: int,
    title: str,
) -> TimelineDetail | None:
    """Bifurca una línea temporal desde un turno dado copiando historial y eventos atómicamente."""
    new_id = uuid4().hex[:12]
    now = _utc_now_iso()

    async with _open_connection() as conn:
        await conn.execute("BEGIN IMMEDIATE;")
        try:
            orig_cur = await conn.execute(
                "SELECT * FROM timelines WHERE id = ?;",
                (timeline_id,),
            )
            orig_row = await orig_cur.fetchone()
            if orig_row is None:
                await conn.execute("ROLLBACK;")
                return None

            turns_cur = await conn.execute(
                """
                SELECT * FROM turns
                WHERE timeline_id = ? AND turn_number <= ?
                ORDER BY turn_number ASC;
                """,
                (timeline_id, from_turn),
            )
            turn_rows = await turns_cur.fetchall()
            if not turn_rows or int(turn_rows[-1]["turn_number"]) != from_turn:
                await conn.execute("ROLLBACK;")
                raise ValueError(
                    f"El turno {from_turn} no existe en la línea temporal {timeline_id}."
                )

            events_cur = await conn.execute(
                """
                SELECT * FROM events
                WHERE timeline_id = ? AND turn_number <= ?
                ORDER BY turn_number ASC, id ASC;
                """,
                (timeline_id, from_turn),
            )
            event_rows = await events_cur.fetchall()

            await conn.execute(
                """
                INSERT INTO timelines (
                    id,
                    title,
                    parent_timeline_id,
                    forked_from_turn,
                    seed,
                    model_name,
                    chaos_enabled,
                    active_character_ids_json,
                    created_at,
                    updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
                """,
                (
                    new_id,
                    title,
                    timeline_id,
                    from_turn,
                    orig_row["seed"],
                    orig_row["model_name"],
                    orig_row["chaos_enabled"],
                    orig_row["active_character_ids_json"],
                    now,
                    now,
                ),
            )

            for trow in turn_rows:
                await conn.execute(
                    """
                    INSERT INTO turns (
                        timeline_id,
                        turn_number,
                        world_state_json,
                        summary_text,
                        ukaz_json,
                        metrics_json,
                        created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?);
                    """,
                    (
                        new_id,
                        trow["turn_number"],
                        trow["world_state_json"],
                        trow["summary_text"],
                        trow["ukaz_json"],
                        trow["metrics_json"],
                        trow["created_at"],
                    ),
                )

            for erow in event_rows:
                await conn.execute(
                    """
                    INSERT INTO events (
                        timeline_id,
                        turn_number,
                        event_kind,
                        actor_id,
                        target_id,
                        action_type,
                        monologue,
                        resolution_text,
                        trust_delta,
                        revealed_secret,
                        fallback_used,
                        created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
                    """,
                    (
                        new_id,
                        erow["turn_number"],
                        erow["event_kind"],
                        erow["actor_id"],
                        erow["target_id"],
                        erow["action_type"],
                        erow["monologue"],
                        erow["resolution_text"],
                        erow["trust_delta"],
                        erow["revealed_secret"],
                        erow["fallback_used"],
                        erow["created_at"],
                    ),
                )

            await conn.execute("COMMIT;")
        except Exception:
            await conn.execute("ROLLBACK;")
            raise

    return await get_timeline_detail(new_id)


async def compare_timelines(
    base_id: str,
    other_id: str,
) -> CompareTimelinesResponse | None:
    """Compara las series de métricas turno a turno entre dos líneas temporales."""
    async with _open_connection() as conn:
        base_cur = await conn.execute("SELECT * FROM timelines WHERE id = ?;", (base_id,))
        base_row = await base_cur.fetchone()
        other_cur = await conn.execute("SELECT * FROM timelines WHERE id = ?;", (other_id,))
        other_row = await other_cur.fetchone()

        if base_row is None or other_row is None:
            return None

        base_turns_cur = await conn.execute(
            "SELECT turn_number, metrics_json FROM turns WHERE timeline_id = ? ORDER BY turn_number ASC;",
            (base_id,),
        )
        base_turns_rows = await base_turns_cur.fetchall()

        other_turns_cur = await conn.execute(
            "SELECT turn_number, metrics_json FROM turns WHERE timeline_id = ? ORDER BY turn_number ASC;",
            (other_id,),
        )
        other_turns_rows = await other_turns_cur.fetchall()

    base_metrics = {
        int(r["turn_number"]): TurnMetrics.model_validate_json(r["metrics_json"])
        for r in base_turns_rows
    }
    other_metrics = {
        int(r["turn_number"]): TurnMetrics.model_validate_json(r["metrics_json"])
        for r in other_turns_rows
    }

    base_latest = max(base_metrics.keys(), default=0)
    other_latest = max(other_metrics.keys(), default=0)
    base_summary = _row_to_timeline_summary(base_row, base_latest)
    other_summary = _row_to_timeline_summary(other_row, other_latest)

    common_fork_turn: int | None = None
    if other_summary.parent_timeline_id == base_summary.id:
        common_fork_turn = other_summary.forked_from_turn
    elif base_summary.parent_timeline_id == other_summary.id:
        common_fork_turn = base_summary.forked_from_turn
    elif (
        base_summary.parent_timeline_id is not None
        and base_summary.parent_timeline_id == other_summary.parent_timeline_id
    ):
        fork_turns = [
            t
            for t in (base_summary.forked_from_turn, other_summary.forked_from_turn)
            if t is not None
        ]
        if fork_turns:
            common_fork_turn = min(fork_turns)

    all_turns = sorted(set(base_metrics.keys()) | set(other_metrics.keys()))
    series = [
        CompareTurnPoint(
            turn_number=t,
            base=base_metrics.get(t),
            other=other_metrics.get(t),
        )
        for t in all_turns
    ]
    return CompareTimelinesResponse(
        base_timeline=base_summary,
        other_timeline=other_summary,
        common_fork_turn=common_fork_turn,
        series=series,
    )
