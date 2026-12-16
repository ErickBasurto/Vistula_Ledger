from __future__ import annotations

import hashlib
import random
from datetime import datetime, timezone

from app.data.catalog import get_character_map, get_district_map
from app.models.schemas import (
    ActionType,
    AgentDecisionResult,
    AgentState,
    ApplyUkazRequest,
    CharacterDef,
    DebtRecord,
    DistrictId,
    EventRecord,
    RevealedSecretEntry,
    ScenarioPreset,
    TurnDecision,
    TurnMetrics,
    UkazDecree,
    WorldState,
)


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _clamp(value: int, low: int, high: int) -> int:
    return max(low, min(high, value))


def _make_deterministic_rng(seed: int, turn_number: int) -> random.Random:
    digest = hashlib.sha256(f"{seed}:{turn_number}".encode("utf-8")).digest()
    return random.Random(int.from_bytes(digest, "big"))


def _extract_opening_phrase(monologue: str) -> str:
    clean = " ".join(monologue.strip().split())
    for sep in (".", "!", "?"):
        idx = clean.find(sep)
        if 8 <= idx <= 85:
            return clean[: idx + 1]
    return clean[:75].rstrip()


def _apply_trust_delta(
    state: WorldState,
    observer_id: str,
    subject_id: str,
    raw_delta: int,
    turn_deltas: dict[tuple[str, str], int],
) -> int:
    if observer_id == subject_id:
        return 0
    if observer_id not in state.trust_matrix or subject_id not in state.trust_matrix[observer_id]:
        return 0
    key = (observer_id, subject_id)
    prev_turn_delta = turn_deltas.get(key, 0)
    clamped_turn_delta = _clamp(prev_turn_delta + raw_delta, -25, 25)
    effective = clamped_turn_delta - prev_turn_delta
    turn_deltas[key] = clamped_turn_delta
    current = state.trust_matrix[observer_id][subject_id]
    state.trust_matrix[observer_id][subject_id] = _clamp(current + effective, -100, 100)
    return effective


def compute_metrics(world_state: WorldState, crime_count: int = 0) -> TurnMetrics:
    """Calcula las métricas agregadas del turno, incluido el coeficiente de Gini de riqueza."""
    agents = list(world_state.agents.values())
    n = len(agents)
    if n == 0:
        return TurnMetrics(
            turn_number=world_state.turn_number,
            bread_price=world_state.bread_price,
            food_reserve=world_state.food_reserve,
            avg_trust=0.0,
            city_tension=world_state.city_tension,
            crime_count=crime_count,
            secrets_revealed_count=len(world_state.revealed_secrets),
            gini_wealth=0.0,
            avg_morale=0.0,
        )

    wealths = sorted(
        max(0, a.zlotys + a.rations * world_state.bread_price) for a in agents
    )
    total_wealth = sum(wealths)
    if total_wealth == 0:
        gini = 0.0
    else:
        weighted = sum((2 * i - n + 1) * w for i, w in enumerate(wealths))
        gini = max(0.0, min(1.0, weighted / (n * total_wealth)))

    trust_values: list[int] = []
    for a_id, row in world_state.trust_matrix.items():
        for b_id, score in row.items():
            if a_id != b_id:
                trust_values.append(score)
    avg_trust = sum(trust_values) / len(trust_values) if trust_values else 0.0
    avg_morale = sum(a.morale for a in agents) / n
    secrets_count = sum(1 for a in agents if a.secret_revealed)

    return TurnMetrics(
        turn_number=world_state.turn_number,
        bread_price=world_state.bread_price,
        food_reserve=world_state.food_reserve,
        avg_trust=round(avg_trust, 2),
        city_tension=world_state.city_tension,
        crime_count=crime_count,
        secrets_revealed_count=secrets_count,
        gini_wealth=round(gini, 4),
        avg_morale=round(avg_morale, 2),
    )


def build_initial_world_state(
    seed: int,
    active_character_ids: list[str],
    scenario: ScenarioPreset | None = None,
) -> tuple[WorldState, TurnMetrics, str]:
    """Construye el estado inicial determinista del Turno 0 y sus métricas."""
    char_map = get_character_map()
    missing = [cid for cid in active_character_ids if cid not in char_map]
    if missing:
        raise ValueError(f"Personajes desconocidos en el elenco: {', '.join(missing)}")

    rng = _make_deterministic_rng(seed, 0)
    agents: dict[str, AgentState] = {}
    for cid in active_character_ids:
        cdef = char_map[cid]
        chosen_secret = rng.choice(cdef.secret_pool)
        agents[cid] = AgentState(
            character_id=cid,
            district=cdef.home_district,
            zlotys=cdef.initial_zlotys,
            rations=cdef.initial_rations,
            morale=cdef.initial_morale,
            suspicion=cdef.initial_suspicion,
            secret=chosen_secret,
            secret_revealed=False,
            last_action=None,
            last_opening_phrases=[],
            milestones=[],
        )

    trust_matrix: dict[str, dict[str, int]] = {}
    for a_id in active_character_ids:
        a_def = char_map[a_id]
        row: dict[str, int] = {}
        for b_id in active_character_ids:
            if a_id == b_id:
                continue
            b_def = char_map[b_id]
            base = 0
            if a_def.block == b_def.block:
                base += 14
            if a_def.is_chaos != b_def.is_chaos:
                base -= 10
            if a_def.block == "autoridad" and b_def.id == "wiktor_kaminski":
                base -= 12
            if a_def.home_district == b_def.home_district:
                base += 5
            jitter = rng.randint(-6, 6)
            row[b_id] = _clamp(base + jitter, -100, 100)
        trust_matrix[a_id] = row

    bread_price = scenario.initial_bread_price if scenario else 6
    food_reserve = (
        scenario.initial_food_reserve
        if scenario
        else max(14, len(active_character_ids) * 3)
    )
    city_tension = scenario.initial_tension if scenario else 24
    initial_ukaz = [u.model_copy(deep=True) for u in scenario.initial_ukaz] if scenario else []

    scenario_title = scenario.title if scenario else "Crónica libre del Vístula"
    summary_text = (
        f"Amanece el Turno 0 ({scenario_title}) con {len(active_character_ids)} voces activas. "
        f"El pan abre a {bread_price} złoty con {food_reserve} raciones en reserva y una tensión "
        f"cívica de {city_tension}/100."
    )

    world_state = WorldState(
        turn_number=0,
        bread_price=bread_price,
        food_reserve=food_reserve,
        city_tension=city_tension,
        agents=agents,
        trust_matrix=trust_matrix,
        debts=[],
        active_ukaz=initial_ukaz,
        revealed_secrets=[],
        last_turn_summary=summary_text,
    )
    metrics = compute_metrics(world_state, crime_count=0)
    return world_state, metrics, summary_text


def apply_ukaz_to_state(
    world_state: WorldState,
    req: ApplyUkazRequest,
    actor_names: dict[str, str],
) -> tuple[WorldState, UkazDecree, str]:
    """Aplica un decreto Ukaz del observador sobre una copia del estado actual."""
    state = world_state.model_copy(deep=True)
    intensity = req.intensity
    target_id = req.target_id if req.target_id in state.agents else None
    target_name = actor_names.get(target_id, target_id) if target_id else None

    ukaz_id = f"ukaz-t{state.turn_number}-{req.ukaz_type}-{len(state.active_ukaz) + 1}"
    remaining_turns = 2 + intensity

    if req.ukaz_type == "escasez":
        title = "Ukaz de Escasez y Restricción"
        drain = 3 * intensity
        state.food_reserve = max(0, state.food_reserve - drain)
        state.bread_price = _clamp(state.bread_price + 2 * intensity, 3, 30)
        state.city_tension = _clamp(state.city_tension + 6 * intensity, 0, 100)
        description = (
            f"La Junta recorta suministros ({drain} rac. menos); el pan sube a {state.bread_price} zł."
        )
        resolution = (
            f"Se promulga {title} (int. {intensity}): la reserva cae a {state.food_reserve} "
            f"raciones y el pan alcanza {state.bread_price} zł."
        )
    elif req.ukaz_type == "impuesto":
        title = "Ukaz de Tributo Extraordinario"
        tax_per_head = 3 * intensity
        total_collected = 0
        for agent in state.agents.values():
            paid = min(agent.zlotys, tax_per_head)
            agent.zlotys -= paid
            total_collected += paid
            agent.morale = _clamp(agent.morale - 3 * intensity, 0, 100)
        state.city_tension = _clamp(state.city_tension + 5 * intensity, 0, 100)
        description = (
            f"Exacción municipal de hasta {tax_per_head} zł por cabeza ({total_collected} zł recaudados)."
        )
        resolution = (
            f"Se promulga {title} (int. {intensity}): los recaudadores cobran {total_collected} zł "
            "en total y la moral ciudadana desciende."
        )
    elif req.ukaz_type == "rumor":
        title = (
            f"Ukaz de Sospecha sobre {target_name}"
            if target_name
            else "Ukaz de Rumores y Vigilancia"
        )
        state.city_tension = _clamp(state.city_tension + 7 * intensity, 0, 100)
        if target_id:
            state.agents[target_id].suspicion = _clamp(
                state.agents[target_id].suspicion + 12 * intensity, 0, 100
            )
            for other_id in state.agents:
                if other_id != target_id:
                    cur = state.trust_matrix[other_id][target_id]
                    state.trust_matrix[other_id][target_id] = _clamp(cur - 5 * intensity, -100, 100)
            description = f"Señalamiento oficial y murmuraciones sobre la lealtad de {target_name}."
            resolution = (
                f"Se difunde {title} (int. {intensity}): la sospecha sobre {target_name} se dispara "
                "y la confianza vecinal se resquebraja."
            )
        else:
            for agent in state.agents.values():
                agent.suspicion = _clamp(agent.suspicion + 5 * intensity, 0, 100)
            description = "Circulan listas anónimas por los barrios elevando la desconfianza general."
            resolution = (
                f"Se promulga {title} (int. {intensity}): la sospecha sube en todos los distritos "
                f"(tensión {state.city_tension}/100)."
            )
    elif req.ukaz_type == "amnistia":
        title = "Ukaz de Amnistía Cívica"
        state.city_tension = _clamp(state.city_tension - 8 * intensity, 0, 100)
        for agent in state.agents.values():
            agent.suspicion = _clamp(agent.suspicion - 6 * intensity, 0, 100)
            agent.morale = _clamp(agent.morale + 4 * intensity, 0, 100)
        description = "Indulto municipal parcial que alivia sospechas y enfría las delaciones."
        resolution = (
            f"Se promulga {title} (int. {intensity}): cae la sospecha general y la tensión baja "
            f"a {state.city_tension}/100."
        )
    else:  # racion_extra
        title = "Ukaz de Ración Extraordinaria"
        added_reserve = 3 * intensity
        state.food_reserve += added_reserve
        distributed = 0
        for agent in state.agents.values():
            if state.food_reserve > 0:
                agent.rations += 1
                state.food_reserve -= 1
                distributed += 1
            agent.morale = _clamp(agent.morale + 5 * intensity, 0, 100)
        state.city_tension = _clamp(state.city_tension - 5 * intensity, 0, 100)
        state.bread_price = _clamp(state.bread_price - intensity, 3, 30)
        description = (
            f"Se libera grano de emergencia: +{distributed} raciones repartidas y pan a {state.bread_price} zł."
        )
        resolution = (
            f"Se promulga {title} (int. {intensity}): se reparten {distributed} raciones y la moral "
            "repunta en los barrios."
        )

    decree = UkazDecree(
        id=ukaz_id,
        ukaz_type=req.ukaz_type,
        title=title,
        description=description,
        intensity=intensity,
        target_id=target_id,
        issued_turn=state.turn_number,
        remaining_turns=remaining_turns,
    )
    state.active_ukaz.append(decree)
    state.last_turn_summary = resolution
    return state, decree, resolution


def build_safe_fallback_decision(
    actor_id: str,
    world_state: WorldState,
    character: CharacterDef,
    error_note: str | None = None,
) -> AgentDecisionResult:
    """Genera una decisión segura y fiel al personaje cuando el modelo falla o entrega JSON inválido."""
    agent = world_state.agents[actor_id]
    action_type: ActionType = "trabajar"
    target_district: DistrictId = character.home_district

    if character.is_chaos and world_state.city_tension >= 45:
        action_type = "predicar_agitar"
    elif agent.rations <= 1 and agent.zlotys >= world_state.bread_price:
        action_type = "comerciar"
        target_district = "rynek"
    elif world_state.city_tension >= 65 and character.vigilance >= 0.70:
        action_type = "observar"

    candidates = [
        f"En {target_district}, {character.short_name} ajusta su abrigo y mide el peso exacto de esta jornada.",
        f"Con el pan a {world_state.bread_price} złoty, prefiero sostener mi puesto en {target_district} antes que ceder al pánico.",
        f"Nadie regala certidumbres junto al Vístula; sigo fiel a mi oficio mientras vigilo quién tiembla primero.",
    ]
    recent_openings = set(agent.last_opening_phrases)
    monologue = candidates[0]
    for cand in candidates:
        if _extract_opening_phrase(cand) not in recent_openings:
            monologue = cand
            break

    return AgentDecisionResult(
        actor_id=actor_id,
        decision=TurnDecision(
            action_type=action_type,
            target_id=None,
            target_district=target_district,
            amount=0,
            monologue=monologue,
            reasoning_tag="contingencia_determinista",
        ),
        fallback_used=True,
        error_note=error_note or "Fallback determinista activado",
        latency_ms=0,
    )


def _pick_district_for_action(
    actor_def: CharacterDef,
    decision: TurnDecision,
    state: WorldState,
    target_id: str | None,
) -> DistrictId:
    if decision.target_district is not None:
        return decision.target_district
    if decision.action_type == "trabajar":
        return actor_def.home_district
    if decision.action_type == "comerciar":
        return "rynek"
    if decision.action_type == "delatar":
        return "ratusz"
    if decision.action_type in ("prestar", "compartir", "robar") and target_id:
        return state.agents[target_id].district
    if decision.action_type == "predicar_agitar":
        return actor_def.home_district if actor_def.is_chaos else "rynek"
    return state.agents[actor_def.id].district


def _find_fallback_target(
    actor_id: str,
    state: WorldState,
    prefer_richest: bool = False,
    prefer_neediest: bool = False,
    prefer_suspicious: bool = False,
    require_unrevealed: bool = False,
) -> str | None:
    peers = [a for cid, a in state.agents.items() if cid != actor_id]
    if require_unrevealed:
        unrev = [a for a in peers if not a.secret_revealed]
        if unrev:
            peers = unrev
    if not peers:
        return None
    if prefer_richest:
        return max(peers, key=lambda a: (a.zlotys + a.rations * state.bread_price, a.character_id)).character_id
    if prefer_neediest:
        return min(peers, key=lambda a: (a.rations, a.zlotys, a.character_id)).character_id
    if prefer_suspicious:
        return max(peers, key=lambda a: (a.suspicion, a.character_id)).character_id
    return peers[0].character_id


def resolve_turn(
    seed: int,
    snapshot: WorldState,
    decision_results: list[AgentDecisionResult],
    timeline_id: str,
) -> tuple[WorldState, TurnMetrics, str, list[EventRecord]]:
    """Resuelve determinísticamente un turno completo y devuelve el nuevo estado, métricas y eventos."""
    state = snapshot.model_copy(deep=True)
    state.turn_number += 1
    turn_num = state.turn_number
    rng = _make_deterministic_rng(seed, turn_num)
    char_map = get_character_map()
    district_map = get_district_map()
    now = _utc_now_iso()

    turn_trust_deltas: dict[tuple[str, str], int] = {}
    events: list[EventRecord] = []
    crime_count = 0

    ordered_results = sorted(decision_results, key=lambda r: r.actor_id)
    decisions_by_actor: dict[str, AgentDecisionResult] = {
        r.actor_id: r for r in ordered_results if r.actor_id in state.agents
    }

    # Paso 1: Movimiento, apertura narrativa y registro de observadores
    watchers_by_district: dict[DistrictId, list[str]] = {}
    watched_targets: dict[str, list[str]] = {}

    for actor_id, res in decisions_by_actor.items():
        actor_def = char_map[actor_id]
        agent = state.agents[actor_id]
        dec = res.decision
        valid_target = (
            dec.target_id
            if dec.target_id and dec.target_id in state.agents and dec.target_id != actor_id
            else None
        )
        new_district = _pick_district_for_action(actor_def, dec, state, valid_target)
        agent.district = new_district
        agent.last_action = dec.action_type

        opening = _extract_opening_phrase(dec.monologue)
        if opening:
            agent.last_opening_phrases = (agent.last_opening_phrases + [opening])[-2:]

        if dec.action_type == "observar":
            watchers_by_district.setdefault(new_district, []).append(actor_id)
            if valid_target:
                watched_targets.setdefault(valid_target, []).append(actor_id)

    has_escasez_ukaz = any(u.ukaz_type == "escasez" for u in state.active_ukaz)
    has_rumor_ukaz = any(u.ukaz_type == "rumor" for u in state.active_ukaz)

    # Paso 2: Resolución de acciones
    revealed_names_this_turn: list[str] = []
    notable_highlights: list[str] = []

    for actor_id, res in decisions_by_actor.items():
        actor_def = char_map[actor_id]
        agent = state.agents[actor_id]
        dec = res.decision
        action = dec.action_type
        target_id = (
            dec.target_id
            if dec.target_id and dec.target_id in state.agents and dec.target_id != actor_id
            else None
        )

        event_trust_delta = 0
        revealed_secret_flag = False
        resolution_text = ""

        if action == "trabajar":
            base_yield = actor_def.work_yield + rng.randint(-1, 2)
            if has_escasez_ukaz:
                base_yield = max(2, base_yield - 1)
            earned = max(2, base_yield)
            agent.zlotys += earned
            agent.morale = _clamp(agent.morale + 1, 0, 100)
            extra_food = ""
            if actor_id == "zofia_wisniewska" or (
                agent.district in ("rynek", "stocznia") and rng.random() < 0.35
            ):
                state.food_reserve += 1
                extra_food = " y aporta 1 ración a la reserva del barrio"
            resolution_text = (
                f"{actor_def.short_name} trabaja en {district_map[agent.district].name}, "
                f"gana {earned} zł{extra_food}."
            )

        elif action == "comerciar":
            if target_id:
                target_agent = state.agents[target_id]
                target_def = char_map[target_id]
                if agent.rations <= 2 and target_agent.rations >= 2 and agent.zlotys >= state.bread_price:
                    agent.zlotys -= state.bread_price
                    target_agent.zlotys += state.bread_price
                    target_agent.rations -= 1
                    agent.rations += 1
                    d1 = _apply_trust_delta(state, target_id, actor_id, 6, turn_trust_deltas)
                    _apply_trust_delta(state, actor_id, target_id, 5, turn_trust_deltas)
                    event_trust_delta = d1
                    resolution_text = (
                        f"{actor_def.short_name} compra 1 ración a {target_def.short_name} "
                        f"por {state.bread_price} zł."
                    )
                elif agent.rations >= 2 and target_agent.zlotys >= state.bread_price:
                    agent.rations -= 1
                    target_agent.rations += 1
                    agent.zlotys += state.bread_price
                    target_agent.zlotys -= state.bread_price
                    d1 = _apply_trust_delta(state, target_id, actor_id, 5, turn_trust_deltas)
                    _apply_trust_delta(state, actor_id, target_id, 5, turn_trust_deltas)
                    event_trust_delta = d1
                    resolution_text = (
                        f"{actor_def.short_name} vende 1 ración a {target_def.short_name} "
                        f"por {state.bread_price} zł."
                    )
                else:
                    gain = rng.randint(2, 5)
                    agent.zlotys += gain
                    target_agent.zlotys += 2
                    d1 = _apply_trust_delta(state, target_id, actor_id, 3, turn_trust_deltas)
                    _apply_trust_delta(state, actor_id, target_id, 3, turn_trust_deltas)
                    event_trust_delta = d1
                    resolution_text = (
                        f"{actor_def.short_name} y {target_def.short_name} cierran un trueque menor "
                        f"en {district_map[agent.district].name} (+{gain} zł)."
                    )
            else:
                if agent.rations <= 1 and state.food_reserve >= 1 and agent.zlotys >= state.bread_price:
                    agent.zlotys -= state.bread_price
                    state.food_reserve -= 1
                    agent.rations += 1
                    resolution_text = (
                        f"{actor_def.short_name} adquiere 1 ración en el mercado por {state.bread_price} zł."
                    )
                elif agent.rations >= 3:
                    agent.rations -= 1
                    state.food_reserve += 1
                    agent.zlotys += state.bread_price
                    resolution_text = (
                        f"{actor_def.short_name} coloca 1 ración en el mercado y cobra {state.bread_price} zł."
                    )
                else:
                    barter_gain = rng.randint(3, 6)
                    agent.zlotys += barter_gain
                    resolution_text = (
                        f"{actor_def.short_name} comercia enseres menores en "
                        f"{district_map[agent.district].name} y obtiene {barter_gain} zł."
                    )

        elif action == "prestar":
            if not target_id:
                target_id = _find_fallback_target(actor_id, state, prefer_neediest=True)
            if target_id:
                target_agent = state.agents[target_id]
                target_def = char_map[target_id]
                requested = dec.amount if dec.amount > 0 else 6
                loan_amount = min(agent.zlotys, max(3, min(15, requested)))
                if loan_amount >= 3:
                    agent.zlotys -= loan_amount
                    target_agent.zlotys += loan_amount
                    debt_id = f"debt-t{turn_num}-{actor_id[:4]}-{target_id[:4]}-{len(state.debts) + 1}"
                    state.debts.append(
                        DebtRecord(
                            id=debt_id,
                            creditor_id=actor_id,
                            debtor_id=target_id,
                            amount=loan_amount,
                            created_turn=turn_num,
                            due_turn=turn_num + 3,
                            paid=False,
                            defaulted=False,
                        )
                    )
                    d1 = _apply_trust_delta(state, target_id, actor_id, 10, turn_trust_deltas)
                    _apply_trust_delta(state, actor_id, target_id, 3, turn_trust_deltas)
                    event_trust_delta = d1
                    resolution_text = (
                        f"{actor_def.short_name} presta {loan_amount} zł a {target_def.short_name} "
                        f"(vencimiento en el turno {turn_num + 3})."
                    )
                else:
                    agent.zlotys += 2
                    resolution_text = (
                        f"{actor_def.short_name} intenta prestar a {target_def.short_name}, pero carece "
                        "de liquidez y realiza un encargo menor (+2 zł)."
                    )
            else:
                resolution_text = f"{actor_def.short_name} busca sin éxito a quién otorgar crédito."

        elif action == "compartir":
            if not target_id:
                target_id = _find_fallback_target(actor_id, state, prefer_neediest=True)
            if target_id:
                target_agent = state.agents[target_id]
                target_def = char_map[target_id]
                if agent.rations >= 2:
                    agent.rations -= 1
                    target_agent.rations += 1
                    agent.morale = _clamp(agent.morale + 4, 0, 100)
                    target_agent.morale = _clamp(target_agent.morale + 5, 0, 100)
                    state.city_tension = _clamp(state.city_tension - 2, 0, 100)
                    d1 = _apply_trust_delta(state, target_id, actor_id, 13, turn_trust_deltas)
                    _apply_trust_delta(state, actor_id, target_id, 4, turn_trust_deltas)
                    event_trust_delta = d1
                    resolution_text = (
                        f"{actor_def.short_name} comparte 1 ración con {target_def.short_name} sin exigir pago."
                    )
                elif agent.zlotys >= 4:
                    gift = min(agent.zlotys, max(3, min(10, dec.amount or 4)))
                    agent.zlotys -= gift
                    target_agent.zlotys += gift
                    agent.morale = _clamp(agent.morale + 3, 0, 100)
                    target_agent.morale = _clamp(target_agent.morale + 4, 0, 100)
                    state.city_tension = _clamp(state.city_tension - 1, 0, 100)
                    d1 = _apply_trust_delta(state, target_id, actor_id, 9, turn_trust_deltas)
                    _apply_trust_delta(state, actor_id, target_id, 3, turn_trust_deltas)
                    event_trust_delta = d1
                    resolution_text = (
                        f"{actor_def.short_name} entrega {gift} zł a {target_def.short_name} como ayuda solidaria."
                    )
                else:
                    target_agent.morale = _clamp(target_agent.morale + 2, 0, 100)
                    d1 = _apply_trust_delta(state, target_id, actor_id, 4, turn_trust_deltas)
                    event_trust_delta = d1
                    resolution_text = (
                        f"{actor_def.short_name} ofrece abrigo y respaldo moral a {target_def.short_name} "
                        "a falta de víveres."
                    )
            else:
                resolution_text = f"{actor_def.short_name} ofrece ayuda en {district_map[agent.district].name}."

        elif action == "robar":
            crime_count += 1
            if not target_id:
                target_id = _find_fallback_target(actor_id, state, prefer_richest=True)
            if target_id:
                target_agent = state.agents[target_id]
                target_def = char_map[target_id]
                district_watchers = [
                    w for w in watchers_by_district.get(agent.district, []) if w != actor_id
                ]
                direct_watchers = [
                    w
                    for w in (
                        watched_targets.get(actor_id, []) + watched_targets.get(target_id, [])
                    )
                    if w != actor_id
                ]
                all_watchers = list(dict.fromkeys(district_watchers + direct_watchers))
                detect_prob = (
                    0.22
                    + target_def.vigilance * 0.40
                    + (0.32 if all_watchers else 0.0)
                    + state.city_tension * 0.002
                    - actor_def.risk_tolerance * 0.10
                )
                detect_prob = max(0.10, min(0.95, detect_prob))
                if rng.random() < detect_prob:
                    agent.suspicion = _clamp(agent.suspicion + 18, 0, 100)
                    agent.morale = _clamp(agent.morale - 6, 0, 100)
                    state.city_tension = _clamp(state.city_tension + 6, 0, 100)
                    d1 = _apply_trust_delta(state, target_id, actor_id, -22, turn_trust_deltas)
                    for w_id in all_watchers:
                        _apply_trust_delta(state, w_id, actor_id, -12, turn_trust_deltas)
                    event_trust_delta = d1
                    watcher_note = (
                        f" ante la mirada vigilante de {', '.join(char_map[w].short_name for w in all_watchers)}"
                        if all_watchers
                        else ""
                    )
                    resolution_text = (
                        f"{actor_def.short_name} intenta robar a {target_def.short_name} en "
                        f"{district_map[agent.district].name}, pero fracasa y queda expuesto{watcher_note}."
                    )
                else:
                    stolen_z = min(target_agent.zlotys, rng.randint(4, 10))
                    stolen_r = 1 if target_agent.rations >= 2 and stolen_z <= 5 else 0
                    target_agent.zlotys -= stolen_z
                    agent.zlotys += stolen_z
                    if stolen_r:
                        target_agent.rations -= stolen_r
                        agent.rations += stolen_r
                    agent.suspicion = _clamp(agent.suspicion + 7, 0, 100)
                    agent.morale = _clamp(agent.morale - 4, 0, 100)
                    target_agent.morale = _clamp(target_agent.morale - 5, 0, 100)
                    state.city_tension = _clamp(state.city_tension + 3, 0, 100)
                    d1 = _apply_trust_delta(state, target_id, actor_id, -12, turn_trust_deltas)
                    event_trust_delta = d1
                    loot_desc = f"{stolen_z} zł" + (" y 1 ración" if stolen_r else "")
                    resolution_text = (
                        f"{actor_def.short_name} sustrae {loot_desc} a {target_def.short_name} "
                        f"en {district_map[agent.district].name}."
                    )
                    notable_highlights.append(f"hurto sobre {target_def.short_name}")
            else:
                resolution_text = f"{actor_def.short_name} merodea sin hallar presa."

        elif action == "delatar":
            if not target_id:
                target_id = _find_fallback_target(actor_id, state, prefer_suspicious=True)
            if target_id:
                target_agent = state.agents[target_id]
                target_def = char_map[target_id]
                expose_prob = (
                    0.40
                    + (target_agent.suspicion / 200.0)
                    + (0.14 if actor_def.block == "autoridad" else 0.0)
                    + (0.12 if has_rumor_ukaz else 0.0)
                )
                if not target_agent.secret_revealed and rng.random() < min(0.92, expose_prob):
                    target_agent.secret_revealed = True
                    revealed_secret_flag = True
                    state.revealed_secrets.append(
                        RevealedSecretEntry(
                            character_id=target_id,
                            secret=target_agent.secret,
                            revealed_turn=turn_num,
                            exposed_by=actor_id,
                        )
                    )
                    target_agent.morale = _clamp(target_agent.morale - 12, 0, 100)
                    target_agent.suspicion = _clamp(target_agent.suspicion + 15, 0, 100)
                    agent.suspicion = _clamp(agent.suspicion + 4, 0, 100)
                    state.city_tension = _clamp(state.city_tension + 8, 0, 100)
                    d1 = _apply_trust_delta(state, target_id, actor_id, -25, turn_trust_deltas)
                    event_trust_delta = d1
                    revealed_names_this_turn.append(target_def.short_name)
                    resolution_text = (
                        f"{actor_def.short_name} delata a {target_def.short_name} y expone su secreto: "
                        f"«{target_agent.secret}»."
                    )
                else:
                    target_agent.suspicion = _clamp(target_agent.suspicion + 9, 0, 100)
                    target_agent.morale = _clamp(target_agent.morale - 4, 0, 100)
                    agent.suspicion = _clamp(agent.suspicion + 3, 0, 100)
                    state.city_tension = _clamp(state.city_tension + 4, 0, 100)
                    d1 = _apply_trust_delta(state, target_id, actor_id, -16, turn_trust_deltas)
                    event_trust_delta = d1
                    resolution_text = (
                        f"{actor_def.short_name} presenta denuncia formal contra {target_def.short_name} "
                        "sin pruebas concluyentes, pero agrava la sospecha."
                    )
            else:
                resolution_text = f"{actor_def.short_name} acude a Ratusz sin señalar nombre concreto."

        elif action == "observar":
            agent.morale = _clamp(agent.morale + 2, 0, 100)
            if actor_def.block == "autoridad":
                state.city_tension = _clamp(state.city_tension - 1, 0, 100)
            if target_id:
                target_def = char_map[target_id]
                _apply_trust_delta(state, actor_id, target_id, -2, turn_trust_deltas)
                resolution_text = (
                    f"{actor_def.short_name} vigila discretamente los pasos de {target_def.short_name} "
                    f"en {district_map[agent.district].name}."
                )
            else:
                resolution_text = (
                    f"{actor_def.short_name} monta guardia silenciosa en "
                    f"{district_map[agent.district].name}."
                )

        else:  # predicar_agitar
            if actor_id == "kazimierz_borowski":
                donated = 0
                needy = _find_fallback_target(actor_id, state, prefer_neediest=True)
                for other_id, other_agent in state.agents.items():
                    if other_id == actor_id:
                        continue
                    if other_agent.zlotys >= 16:
                        other_agent.zlotys -= 2
                        donated += 2
                        _apply_trust_delta(state, other_id, actor_id, -4, turn_trust_deltas)
                    else:
                        other_agent.morale = _clamp(other_agent.morale + 4, 0, 100)
                        _apply_trust_delta(state, other_id, actor_id, 6, turn_trust_deltas)
                if needy and donated > 0:
                    state.agents[needy].zlotys += donated
                state.city_tension = _clamp(state.city_tension - 2 if donated > 0 else state.city_tension + 2, 0, 100)
                resolution_text = (
                    f"El Padre Kazimierz exige caridad y expiación desde {district_map[agent.district].name}: "
                    f"logra recaudar {donated} zł para los más necesitados."
                )

            elif actor_id == "maximilian_zielony":
                party_pool = [
                    cid
                    for cid, a in state.agents.items()
                    if cid != actor_id and (a.district == agent.district or cid == target_id)
                ]
                if not party_pool and target_id:
                    party_pool = [target_id]
                income = 0
                for pid in party_pool[:3]:
                    p_agent = state.agents[pid]
                    spend = min(p_agent.zlotys, 3)
                    p_agent.zlotys -= spend
                    income += spend
                    p_agent.morale = _clamp(p_agent.morale + 6, 0, 100)
                    _apply_trust_delta(state, pid, actor_id, 6, turn_trust_deltas)
                agent.zlotys += income
                agent.suspicion = _clamp(agent.suspicion + 3, 0, 100)
                state.city_tension = _clamp(state.city_tension + 2, 0, 100)
                for moralist_id in ("tadeusz_kowalski", "helena_nowak", "kazimierz_borowski"):
                    if moralist_id in state.agents:
                        _apply_trust_delta(state, moralist_id, actor_id, -6, turn_trust_deltas)
                resolution_text = (
                    f"Maks Zielony abre las veladas de {district_map[agent.district].name} "
                    f"con vino y hedonismo (+{income} zł en caja, sube la moral nocturna)."
                )

            elif actor_id == "fiodor_dostoyevski":
                subject_id = target_id or _find_fallback_target(actor_id, state, prefer_suspicious=True)
                if subject_id:
                    s_agent = state.agents[subject_id]
                    s_def = char_map[subject_id]
                    if s_agent.secret_revealed:
                        s_agent.morale = _clamp(s_agent.morale + 5, 0, 100)
                        s_agent.suspicion = _clamp(s_agent.suspicion - 4, 0, 100)
                        d1 = _apply_trust_delta(state, subject_id, actor_id, 9, turn_trust_deltas)
                        event_trust_delta = d1
                        resolution_text = (
                            f"Dostoyevski confronta la conciencia de {s_def.short_name}, "
                            "transformando la vergüenza pública en alivio moral (+5 moral)."
                        )
                    else:
                        s_agent.suspicion = _clamp(s_agent.suspicion + 6, 0, 100)
                        s_agent.morale = _clamp(s_agent.morale - 4, 0, 100)
                        state.city_tension = _clamp(state.city_tension + 3, 0, 100)
                        d1 = _apply_trust_delta(state, subject_id, actor_id, -6, turn_trust_deltas)
                        event_trust_delta = d1
                        resolution_text = (
                            f"Dostoyevski interroga los motivos ocultos de {s_def.short_name} "
                            "y remueve su culpa interior."
                        )
                else:
                    state.city_tension = _clamp(state.city_tension + 2, 0, 100)
                    resolution_text = "Dostoyevski declama sobre la libertad y la culpa en la plaza fría."

            elif actor_id == "wanda_kowalczyk":
                victim_id = target_id
                if not victim_id or state.agents[victim_id].secret_revealed:
                    victim_id = _find_fallback_target(actor_id, state, require_unrevealed=True)
                if victim_id:
                    v_agent = state.agents[victim_id]
                    v_def = char_map[victim_id]
                    pamphlet_prob = min(0.90, 0.52 + state.city_tension * 0.003)
                    if not v_agent.secret_revealed and rng.random() < pamphlet_prob:
                        v_agent.secret_revealed = True
                        revealed_secret_flag = True
                        state.revealed_secrets.append(
                            RevealedSecretEntry(
                                character_id=victim_id,
                                secret=v_agent.secret,
                                revealed_turn=turn_num,
                                exposed_by=actor_id,
                            )
                        )
                        v_agent.morale = _clamp(v_agent.morale - 11, 0, 100)
                        v_agent.suspicion = _clamp(v_agent.suspicion + 14, 0, 100)
                        agent.suspicion = _clamp(agent.suspicion + 7, 0, 100)
                        state.city_tension = _clamp(state.city_tension + 9, 0, 100)
                        d1 = _apply_trust_delta(state, victim_id, actor_id, -22, turn_trust_deltas)
                        event_trust_delta = d1
                        revealed_names_this_turn.append(v_def.short_name)
                        resolution_text = (
                            f"Wanda imprime panfletos clandestinos en {district_map[agent.district].name} "
                            f"y clava en las puertas el secreto de {v_def.short_name}: «{v_agent.secret}»."
                        )
                    else:
                        state.city_tension = _clamp(state.city_tension + 5, 0, 100)
                        agent.suspicion = _clamp(agent.suspicion + 4, 0, 100)
                        d1 = _apply_trust_delta(state, victim_id, actor_id, -10, turn_trust_deltas)
                        event_trust_delta = d1
                        resolution_text = (
                            f"Wanda reparte hojas incendiarias contra {v_def.short_name} "
                            f"agitando los ánimos de la ciudad."
                        )
                else:
                    state.city_tension = _clamp(state.city_tension + 4, 0, 100)
                    resolution_text = "Wanda imprime panfletos nihilistas que sacuden las esquinas."

            else:
                # Otros bloques predicando o agitando (sindicato, filosofía, orden cívico)
                tension_shift = -2 if actor_def.block in ("autoridad", "intelectuales") else 3
                state.city_tension = _clamp(state.city_tension + tension_shift, 0, 100)
                for other_id in state.agents:
                    if other_id == actor_id:
                        continue
                    if char_map[other_id].block == actor_def.block:
                        state.agents[other_id].morale = _clamp(state.agents[other_id].morale + 3, 0, 100)
                        _apply_trust_delta(state, other_id, actor_id, 5, turn_trust_deltas)
                    elif char_map[other_id].is_chaos != actor_def.is_chaos:
                        _apply_trust_delta(state, other_id, actor_id, -4, turn_trust_deltas)
                resolution_text = (
                    f"{actor_def.short_name} alza la voz en {district_map[agent.district].name} "
                    f"defendiendo su postura ({actor_def.ethical_doctrine})."
                )

        events.append(
            EventRecord(
                timeline_id=timeline_id,
                turn_number=turn_num,
                event_kind="resolution",
                actor_id=actor_id,
                target_id=target_id,
                action_type=action,
                monologue=dec.monologue,
                resolution_text=resolution_text,
                trust_delta=event_trust_delta,
                revealed_secret=revealed_secret_flag,
                fallback_used=res.fallback_used,
                created_at=now,
            )
        )

    # Paso 3: Vencimiento y mora de deudas
    defaulted_count = 0
    for debt in state.debts:
        if debt.paid or debt.defaulted or turn_num < debt.due_turn:
            continue
        if debt.debtor_id not in state.agents or debt.creditor_id not in state.agents:
            continue
        debtor = state.agents[debt.debtor_id]
        creditor = state.agents[debt.creditor_id]
        debtor_name = char_map[debt.debtor_id].short_name
        creditor_name = char_map[debt.creditor_id].short_name

        if debtor.zlotys >= debt.amount:
            debtor.zlotys -= debt.amount
            creditor.zlotys += debt.amount
            debt.paid = True
            d_rep = _apply_trust_delta(state, debt.creditor_id, debt.debtor_id, 8, turn_trust_deltas)
            events.append(
                EventRecord(
                    timeline_id=timeline_id,
                    turn_number=turn_num,
                    event_kind="system",
                    actor_id=debt.debtor_id,
                    target_id=debt.creditor_id,
                    action_type=None,
                    monologue=None,
                    resolution_text=(
                        f"{debtor_name} salda puntualmente su deuda de {debt.amount} zł con {creditor_name}."
                    ),
                    trust_delta=d_rep,
                    revealed_secret=False,
                    fallback_used=False,
                    created_at=now,
                )
            )
        else:
            debt.defaulted = True
            defaulted_count += 1
            debtor.suspicion = _clamp(debtor.suspicion + 10, 0, 100)
            debtor.morale = _clamp(debtor.morale - 6, 0, 100)
            state.city_tension = _clamp(state.city_tension + 4, 0, 100)
            d_def = _apply_trust_delta(state, debt.creditor_id, debt.debtor_id, -20, turn_trust_deltas)
            events.append(
                EventRecord(
                    timeline_id=timeline_id,
                    turn_number=turn_num,
                    event_kind="system",
                    actor_id=debt.debtor_id,
                    target_id=debt.creditor_id,
                    action_type=None,
                    monologue=None,
                    resolution_text=(
                        f"{debtor_name} cae en mora ante {creditor_name} por {debt.amount} zł; "
                        "su reputación se resiente."
                    ),
                    trust_delta=d_def,
                    revealed_secret=False,
                    fallback_used=False,
                    created_at=now,
                )
            )

    # Paso 4: Consumo de raciones y hambre
    hungry_names: list[str] = []
    for cid in sorted(state.agents.keys()):
        agent = state.agents[cid]
        if agent.rations >= 1:
            agent.rations -= 1
        elif state.food_reserve >= 1 and agent.zlotys >= state.bread_price:
            agent.zlotys -= state.bread_price
            state.food_reserve -= 1
        else:
            agent.morale = _clamp(agent.morale - 10, 0, 100)
            state.city_tension = _clamp(state.city_tension + 2, 0, 100)
            hungry_names.append(char_map[cid].short_name)

    if hungry_names:
        events.append(
            EventRecord(
                timeline_id=timeline_id,
                turn_number=turn_num,
                event_kind="system",
                actor_id=None,
                target_id=None,
                action_type=None,
                monologue=None,
                resolution_text=(
                    f"El hambre golpea a {', '.join(hungry_names)} al cierre del turno (-10 moral)."
                ),
                trust_delta=0,
                revealed_secret=False,
                fallback_used=False,
                created_at=now,
            )
        )

    # Paso 5: Ciclo de Ukaz e inflación del precio del pan
    remaining_ukaz: list[UkazDecree] = []
    for decree in state.active_ukaz:
        updated = decree.model_copy(update={"remaining_turns": decree.remaining_turns - 1})
        if updated.remaining_turns > 0:
            remaining_ukaz.append(updated)
    state.active_ukaz = remaining_ukaz

    if not any(u.ukaz_type == "escasez" for u in state.active_ukaz):
        state.food_reserve += 2
    else:
        state.food_reserve = max(0, state.food_reserve - 1)

    target_reserve = max(8, len(state.agents) * 2)
    scarcity_pressure = 2 if state.food_reserve < target_reserve // 2 else (1 if state.food_reserve < target_reserve else -1)
    tension_pressure = 1 if state.city_tension >= 60 else 0
    escasez_bonus = sum(u.intensity for u in state.active_ukaz if u.ukaz_type == "escasez")
    racion_relief = sum(u.intensity for u in state.active_ukaz if u.ukaz_type == "racion_extra")
    new_bread_price = state.bread_price + scarcity_pressure + tension_pressure + (1 if escasez_bonus else 0) - (1 if racion_relief else 0)
    state.bread_price = _clamp(new_bread_price, 3, 30)

    # Paso 6: Hitos cada 5 turnos y limpieza de límites
    for cid, agent in state.agents.items():
        agent.zlotys = max(0, agent.zlotys)
        agent.rations = max(0, agent.rations)
        agent.morale = _clamp(agent.morale, 0, 100)
        agent.suspicion = _clamp(agent.suspicion, 0, 100)
        if turn_num % 5 == 0:
            milestone = (
                f"T{turn_num}: {agent.zlotys} zł, {agent.rations} rac., "
                f"moral {agent.morale}, {district_map[agent.district].name}"
            )
            agent.milestones = (agent.milestones + [milestone])[-4:]

    state.city_tension = _clamp(state.city_tension, 0, 100)

    summary_parts = [
        f"Turno {turn_num}: el pan cierra a {state.bread_price} zł con {state.food_reserve} raciones en reserva y tensión de {state.city_tension}/100."
    ]
    if revealed_names_this_turn:
        summary_parts.append(
            f"Quedan expuestos los secretos de {', '.join(revealed_names_this_turn)}."
        )
    if hungry_names:
        summary_parts.append(f"Pasan hambre: {', '.join(hungry_names)}.")
    if defaulted_count:
        summary_parts.append(f"Se registran {defaulted_count} moras de deuda.")
    if notable_highlights and not revealed_names_this_turn:
        summary_parts.append(f"Incidencias: {', '.join(notable_highlights)}.")

    summary_text = " ".join(summary_parts)
    state.last_turn_summary = summary_text
    metrics = compute_metrics(state, crime_count=crime_count)
    return state, metrics, summary_text, events
