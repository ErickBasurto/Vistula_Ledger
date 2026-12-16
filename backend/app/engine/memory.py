from __future__ import annotations

from app.models.schemas import CharacterDef, TurnRecord, WorldState


def _truncate(text: str, max_len: int) -> str:
    clean = " ".join(text.split())
    if len(clean) <= max_len:
        return clean
    return clean[: max_len - 1].rstrip() + "…"


def _format_block_a(
    character: CharacterDef,
    secret_text: str,
    secret_revealed: bool,
    active_ids: list[str],
) -> str:
    secret_status = (
        "REVELADO PÚBLICAMENTE (todos conocen esta mancha)"
        if secret_revealed
        else "OCULTO (protégelo de delatores y panfletos)"
    )
    valid_targets = ", ".join(cid for cid in active_ids if cid != character.id)
    return (
        f"Eres {character.name} ({character.role} | {character.block_label}).\n"
        f"Doctrina ética: {character.ethical_doctrine}. {character.doctrine_summary}\n"
        f"Contradicción íntima: {character.contradictions}\n"
        f"Voz y estilo: {character.voice_style}\n"
        f"Tu secreto [{secret_status}]: {secret_text}\n\n"
        "REGLAS DE RESPUESTA (devuelve SOLO un objeto JSON válido, sin texto extra):\n"
        '{\n'
        '  "action_type": "trabajar|comerciar|prestar|compartir|robar|delatar|observar|predicar_agitar",\n'
        '  "target_id": "<id_personaje o null>",\n'
        '  "target_district": "stocznia|rynek|ratusz|kamienice|cisne_negro|kosciol|poddasze o null",\n'
        '  "amount": <entero 0..20>,\n'
        '  "monologue": "<monólogo en español en 1ª persona, 2-4 frases fieles a tu voz, máx 450 caracteres>",\n'
        '  "reasoning_tag": "<etiqueta breve de tu motivo>"\n'
        '}\n'
        "Acciones disponibles:\n"
        "- trabajar: ganas złoty en tu oficio (o en tu distrito).\n"
        "- comerciar: compras/vendes pan o negocias con target_id/mercado.\n"
        "- prestar: prestas amount złoty a target_id (genera deuda a 3 turnos).\n"
        "- compartir: das 1 ración o amount złoty a target_id sin exigir pago.\n"
        "- robar: intentas sustraer dinero o pan a target_id (riesgo ante observadores).\n"
        "- delatar: denuncias a target_id ante el tribunal (puede exponer su secreto).\n"
        "- observar: vigilas target_district o a target_id para detectar robos e intrigas.\n"
        "- predicar_agitar: difundes sermón, hedonismo, confrontación moral o panfletos.\n"
        f"IDs válidos para target_id: [{valid_targets}]."
    )


def _format_block_b(
    character: CharacterDef,
    world_state: WorldState,
    recent_turns: list[TurnRecord],
    all_characters: dict[str, CharacterDef],
) -> str:
    next_turn = world_state.turn_number + 1
    lines: list[str] = [
        f"=== BLOQUE B: CIUDAD EN EL TURNO {next_turn} ===",
        (
            f"Economía y clima: Pan={world_state.bread_price} zł | "
            f"Reserva municipal={world_state.food_reserve} rac. | "
            f"Tensión={world_state.city_tension}/100"
        ),
    ]

    if world_state.active_ukaz:
        ukaz_items = [
            f"{u.title} ({u.ukaz_type}, int.{u.intensity}, {u.remaining_turns}t)"
            for u in world_state.active_ukaz[:3]
        ]
        lines.append("Ukaz vigentes: " + "; ".join(ukaz_items))
    else:
        lines.append("Ukaz vigentes: Ninguno.")

    neighbor_bits: list[str] = []
    for cid, state in world_state.agents.items():
        if cid == character.id:
            continue
        cdef = all_characters.get(cid)
        cname = cdef.short_name if cdef else cid
        flag = " [SECRETO EXPUESTO]" if state.secret_revealed else ""
        neighbor_bits.append(
            f"{cid}({cname})@{state.district}: {state.zlotys}zł/{state.rations}r, "
            f"moral {state.morale}, sosp {state.suspicion}{flag}"
        )
    lines.append("Vecinos activos: " + " | ".join(neighbor_bits))

    if world_state.revealed_secrets:
        rev_bits = [
            f"{all_characters[r.character_id].short_name if r.character_id in all_characters else r.character_id}: "
            f"{_truncate(r.secret, 75)}"
            for r in world_state.revealed_secrets[-3:]
        ]
        lines.append("Secretos expuestos: " + " // ".join(rev_bits))

    relevant_turns = recent_turns[-4:]
    if relevant_turns:
        lines.append("Últimos turnos relevantes:")
        for turn in relevant_turns:
            if turn.turn_number == 0 and len(relevant_turns) > 1:
                continue
            notable: list[str] = []
            for ev in turn.events:
                involves_me = ev.actor_id == character.id or ev.target_id == character.id
                is_city_shock = ev.event_kind in ("ukaz", "system") or ev.revealed_secret
                if involves_me or is_city_shock:
                    notable.append(_truncate(ev.resolution_text, 95))
            if not notable:
                notable.append(_truncate(turn.summary_text, 110))
            lines.append(f"- T{turn.turn_number}: " + " ; ".join(notable[:2]))

    return "\n".join(lines)


def _format_block_c(
    character: CharacterDef,
    world_state: WorldState,
    all_characters: dict[str, CharacterDef],
) -> str:
    agent = world_state.agents[character.id]
    lines: list[str] = [
        "=== BLOQUE C: TU ESTADO, VÍNCULOS Y DISCIPLINA ===",
        (
            f"Recursos propios: Distrito={agent.district} | {agent.zlotys} zł | "
            f"{agent.rations} raciones | Moral={agent.morale}/100 | "
            f"Sospecha={agent.suspicion}/100 | Última acción={agent.last_action or 'ninguna'}"
        ),
    ]

    active_debts = [
        d
        for d in world_state.debts
        if not d.paid
        and not d.defaulted
        and (d.creditor_id == character.id or d.debtor_id == character.id)
    ]
    if active_debts:
        debt_strs: list[str] = []
        for d in active_debts[:4]:
            if d.creditor_id == character.id:
                other = all_characters.get(d.debtor_id)
                other_name = other.short_name if other else d.debtor_id
                debt_strs.append(f"Te debe {other_name}: {d.amount} zł (vence T{d.due_turn})")
            else:
                other = all_characters.get(d.creditor_id)
                other_name = other.short_name if other else d.creditor_id
                debt_strs.append(f"Debes a {other_name}: {d.amount} zł (vence T{d.due_turn})")
        lines.append("Deudas activas: " + " | ".join(debt_strs))
    else:
        lines.append("Deudas activas: Ninguna.")

    trust_row = world_state.trust_matrix.get(character.id, {})
    peers = [(pid, score) for pid, score in trust_row.items() if pid != character.id]
    allies = sorted([p for p in peers if p[1] >= 0], key=lambda x: (-x[1], x[0]))[:2]
    grudges = sorted([p for p in peers if p[1] < 0], key=lambda x: (x[1], x[0]))[:2]
    if not grudges and peers:
        grudges = sorted(peers, key=lambda x: (x[1], x[0]))[:2]

    def _fmt_peer(pair: tuple[str, int]) -> str:
        c = all_characters.get(pair[0])
        label = c.short_name if c else pair[0]
        return f"{label} ({pair[1]:+d})"

    allies_str = ", ".join(_fmt_peer(p) for p in allies) if allies else "ninguno"
    grudges_str = ", ".join(_fmt_peer(p) for p in grudges) if grudges else "ninguno"
    lines.append(f"Top aliados: {allies_str} | Top rencores: {grudges_str}")

    if agent.milestones:
        lines.append("Hitos recientes: " + " ; ".join(agent.milestones[-2:]))

    if agent.last_opening_phrases:
        quoted = " | ".join(f'"{p}"' for p in agent.last_opening_phrases[-2:])
        lines.append(
            f"Frases de apertura recientes: {quoted}. "
            "PROHIBIDO repetir estas aperturas o usar muletillas idénticas al iniciar tu monólogo."
        )
    else:
        lines.append(
            "Inicia tu monólogo con una imagen concreta de este turno; evita muletillas genéricas."
        )

    return "\n".join(lines)


def build_agent_prompts(
    character: CharacterDef,
    world_state: WorldState,
    recent_turns: list[TurnRecord],
    all_characters: dict[str, CharacterDef],
) -> tuple[str, str]:
    """Construye (system_prompt, user_prompt) con memoria piramidal fija (~700-900 tokens)."""
    agent = world_state.agents[character.id]
    active_ids = list(world_state.agents.keys())

    system_prompt = _format_block_a(
        character=character,
        secret_text=agent.secret,
        secret_revealed=agent.secret_revealed,
        active_ids=active_ids,
    )
    block_b = _format_block_b(
        character=character,
        world_state=world_state,
        recent_turns=recent_turns,
        all_characters=all_characters,
    )
    block_c = _format_block_c(
        character=character,
        world_state=world_state,
        all_characters=all_characters,
    )
    user_prompt = f"{block_b}\n\n{block_c}"
    return system_prompt, user_prompt
