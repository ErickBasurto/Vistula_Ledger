from __future__ import annotations

from app.data.catalog import get_character_map, get_district_map
from app.models.schemas import TimelineDetail


def export_timeline_markdown(detail: TimelineDetail) -> str:
    """Exporta una línea temporal completa como crónica literaria en formato Markdown."""
    char_map = get_character_map()
    district_map = get_district_map()

    lines: list[str] = [
        f"# Vistula Ledger — {detail.title}",
        "",
        "## Metadatos de la Crónica",
        "",
        f"- **ID de línea temporal:** `{detail.id}`",
        f"- **Semilla determinista:** `{detail.seed}`",
        f"- **Modelo LLM:** `{detail.model_name}`",
        f"- **Modo Caos (Bloque 5):** {'Activado' if detail.chaos_enabled else 'Desactivado'}",
        f"- **Último turno registrado:** `{detail.latest_turn}`",
        f"- **Creada:** `{detail.created_at}`",
        f"- **Actualizada:** `{detail.updated_at}`",
    ]
    if detail.parent_timeline_id:
        lines.append(
            f"- **Bifurcada de:** `{detail.parent_timeline_id}` en el turno `{detail.forked_from_turn}`"
        )
    lines.append("")

    latest_world = detail.turns[-1].world_state if detail.turns else None
    revealed_lookup = (
        {entry.character_id: entry for entry in latest_world.revealed_secrets}
        if latest_world
        else {}
    )

    lines.extend(["## Elenco y Secretos", ""])
    for cid in detail.active_character_ids:
        cdef = char_map.get(cid)
        agent_state = latest_world.agents.get(cid) if latest_world else None
        if cdef:
            home_name = district_map[cdef.home_district].name if cdef.home_district in district_map else cdef.home_district
            header = f"### {cdef.name} — *{cdef.role}*"
            meta_line = (
                f"- **Bloque:** {cdef.block_label} | **Doctrina:** {cdef.ethical_doctrine} | "
                f"**Distrito natal:** {home_name}"
            )
        else:
            header = f"### {cid}"
            meta_line = "- **Personaje del elenco**"

        lines.append(header)
        lines.append(meta_line)
        if agent_state:
            current_dist = (
                district_map[agent_state.district].name
                if agent_state.district in district_map
                else agent_state.district
            )
            lines.append(
                f"- **Estado final:** {current_dist} | {agent_state.zlotys} zł | "
                f"{agent_state.rations} raciones | Moral {agent_state.morale}/100 | "
                f"Sospecha {agent_state.suspicion}/100"
            )
            if agent_state.secret_revealed:
                rev_entry = revealed_lookup.get(cid)
                rev_turn = f"turno {rev_entry.revealed_turn}" if rev_entry else "durante la crónica"
                by_actor = (
                    char_map[rev_entry.exposed_by].name
                    if rev_entry and rev_entry.exposed_by and rev_entry.exposed_by in char_map
                    else (rev_entry.exposed_by if rev_entry and rev_entry.exposed_by else "desconocido")
                )
                lines.append(
                    f"- **Secreto (REVELADO en {rev_turn} por {by_actor}):** {agent_state.secret}"
                )
            else:
                lines.append(f"- **Secreto (Oculto):** {agent_state.secret}")
        lines.append("")

    lines.extend(
        [
            "## Evolución Económica y Social por Turno",
            "",
            "| Turno | Pan (zł) | Reserva | Confianza Media | Tensión | Delitos | Secretos Expuestos | Gini Riqueza | Moral Media |",
            "| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
        ]
    )
    for turn in detail.turns:
        m = turn.metrics
        lines.append(
            f"| {m.turn_number} | {m.bread_price} | {m.food_reserve} | "
            f"{m.avg_trust:+.2f} | {m.city_tension} | {m.crime_count} | "
            f"{m.secrets_revealed_count} | {m.gini_wealth:.4f} | {m.avg_morale:.2f} |"
        )
    lines.append("")

    lines.extend(["## Bitácora Turno a Turno", ""])
    for turn in detail.turns:
        lines.append(f"### Turno {turn.turn_number}")
        lines.append("")
        lines.append(f"**Resumen:** {turn.summary_text}")
        lines.append("")

        if turn.ukaz:
            lines.append("**Decretos *Ukaz* activos:**")
            for decree in turn.ukaz:
                target_note = ""
                if decree.target_id:
                    tname = char_map[decree.target_id].name if decree.target_id in char_map else decree.target_id
                    target_note = f" — Objetivo: {tname}"
                lines.append(
                    f"- *{decree.title}* (`{decree.ukaz_type}`, intensidad {decree.intensity}, "
                    f"{decree.remaining_turns} turnos restantes{target_note}): {decree.description}"
                )
            lines.append("")

        if turn.events:
            lines.append("**Crónica de sucesos:**")
            for ev in turn.events:
                actor_label = (
                    char_map[ev.actor_id].name
                    if ev.actor_id and ev.actor_id in char_map
                    else (ev.actor_id or "Ciudad")
                )
                target_label = (
                    char_map[ev.target_id].name
                    if ev.target_id and ev.target_id in char_map
                    else ev.target_id
                )

                tags: list[str] = [ev.event_kind]
                if ev.action_type:
                    tags.append(ev.action_type)
                if ev.trust_delta:
                    tags.append(f"confianza {ev.trust_delta:+d}")
                if ev.revealed_secret:
                    tags.append("SECRETO REVELADO")
                if ev.fallback_used:
                    tags.append("contingencia")

                header_actor = f"{actor_label} → {target_label}" if target_label else actor_label
                lines.append(f"- **{header_actor}** `[{', '.join(tags)}]`: {ev.resolution_text}")
                if ev.monologue:
                    clean_mono = " ".join(ev.monologue.strip().split())
                    lines.append(f"  > «{clean_mono}»")
            lines.append("")

    return "\n".join(lines).rstrip() + "\n"
