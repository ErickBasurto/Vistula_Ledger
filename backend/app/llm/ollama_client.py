from __future__ import annotations

import asyncio
import json
import logging
import os
import re
import time
from collections.abc import Awaitable, Callable
from enum import Enum
from typing import Any
from urllib.parse import urlsplit, urlunsplit

import httpx
from pydantic import BaseModel, Field, ValidationError, create_model

from app.engine.arbiter import build_safe_fallback_decision
from app.engine.memory import build_agent_prompts
from app.models.schemas import (
    AgentDecisionResult,
    CharacterDef,
    OllamaModelInfo,
    TurnDecision,
    TurnRecord,
    WorldState,
)

logger = logging.getLogger(__name__)

ACTION_VALUES: tuple[str, ...] = (
    "trabajar",
    "comerciar",
    "prestar",
    "compartir",
    "robar",
    "delatar",
    "observar",
    "predicar_agitar",
)

DISTRICT_VALUES: tuple[str, ...] = (
    "stocznia",
    "rynek",
    "ratusz",
    "kamienice",
    "cisne_negro",
    "kosciol",
    "poddasze",
)

_PARAM_SIZE_RE = re.compile(r"(?:^|[^a-zA-Z0-9])(\d+(?:\.\d+)?)\s*[bB](?:$|[^a-zA-Z])")
_CODE_FENCE_RE = re.compile(r"^```(?:json)?\s*|\s*```$", re.IGNORECASE)
DEFAULT_OLLAMA_BASE_URL = "http://127.0.0.1:11434"


def normalize_ollama_base_url(base_url: str | None = None) -> str:
    """Normaliza la URL de Ollama a IPv4 (127.0.0.1) para evitar resolución IPv6 ::1 en Windows."""
    raw = (base_url if base_url is not None else os.getenv("OLLAMA_HOST", "")).strip()
    if not raw:
        return DEFAULT_OLLAMA_BASE_URL

    if "://" not in raw:
        raw = f"http://{raw}"

    try:
        parsed = urlsplit(raw)
        port = parsed.port
    except ValueError:
        return DEFAULT_OLLAMA_BASE_URL

    scheme = parsed.scheme or "http"
    host = (parsed.hostname or "").strip()
    if not host or host.lower() in {"localhost", "::1", "0.0.0.0"}:
        host = "127.0.0.1"

    formatted_host = f"[{host}]" if ":" in host else host
    if port is not None:
        netloc = f"{formatted_host}:{port}"
    elif host == "127.0.0.1":
        netloc = f"{formatted_host}:11434"
    else:
        netloc = formatted_host

    path = parsed.path.rstrip("/")
    return urlunsplit((scheme, netloc, path, "", ""))


def _model_sort_key(model: OllamaModelInfo) -> tuple[int, str, str]:
    lowered = model.name.lower()
    if lowered == "qwen2.5:7b":
        return (0, lowered, model.name)
    if lowered.startswith("qwen2.5:7b"):
        return (1, lowered, model.name)
    if lowered == "qwen3:8b":
        return (2, lowered, model.name)
    if lowered.startswith("qwen3:8b"):
        return (3, lowered, model.name)
    return (4, lowered, model.name)


def _extract_max_billions(text: str) -> float:
    if not text:
        return 0.0
    matches = _PARAM_SIZE_RE.findall(text)
    if not matches:
        return 0.0
    return max(float(m) for m in matches)


def is_heavy_model(model_name: str, parameter_size: str = "") -> bool:
    """Devuelve True si parameter_size o el nombre del modelo indican >= 12B."""
    return max(_extract_max_billions(parameter_size), _extract_max_billions(model_name)) >= 12.0


def pick_default_model(models: list[OllamaModelInfo]) -> str:
    """Prioriza qwen2.5:7b, luego qwen3:8b, luego el primero disponible, o qwen2.5:7b."""
    if not models:
        return "qwen2.5:7b"

    for prefix in ("qwen2.5:7b", "qwen3:8b"):
        for model in models:
            if model.name.lower() == prefix:
                return model.name
        for model in models:
            if model.name.lower().startswith(prefix):
                return model.name

    return models[0].name


def get_concurrency_limit(model_name: str, models: list[OllamaModelInfo]) -> int:
    """Devuelve 1 si el modelo es pesado (>=12B), si no 2."""
    target = model_name.strip().lower()
    for model in models:
        if model.name.lower() == target:
            return 1 if model.is_heavy else 2
    for model in models:
        if model.name.lower().startswith(target) or target.startswith(model.name.lower()):
            return 1 if model.is_heavy else 2
    return 1 if is_heavy_model(model_name) else 2


def build_dynamic_decision_model(active_ids: list[str], actor_id: str) -> type[BaseModel]:
    """Construye un modelo Pydantic dinámico restringido al actor y sus pares activos."""
    action_enum = Enum("ActionEnum", {val: val for val in ACTION_VALUES}, type=str)
    district_enum = Enum("DistrictEnum", {val: val for val in DISTRICT_VALUES}, type=str)

    other_ids = [cid for cid in active_ids if cid != actor_id]
    if other_ids:
        target_enum = Enum("TargetIdEnum", {cid: cid for cid in other_ids}, type=str)
        target_id_field: tuple[Any, Any] = (target_enum | None, Field(default=None))
    else:
        target_id_field = (None, Field(default=None))

    safe_actor = re.sub(r"[^a-zA-Z0-9_]", "_", actor_id)
    return create_model(
        f"DynamicTurnDecision_{safe_actor}",
        action_type=(action_enum, ...),
        target_id=target_id_field,
        target_district=(district_enum | None, Field(default=None)),
        amount=(int, Field(default=0, ge=0, le=20)),
        monologue=(str, Field(min_length=8, max_length=600)),
        reasoning_tag=(str, Field(default="deliberacion", max_length=60)),
    )


def _normalize_prompts_to_messages(prompts: Any) -> list[dict[str, str]]:
    """Adapta la salida de build_agent_prompts al formato messages de /api/chat."""
    if isinstance(prompts, list):
        normalized: list[dict[str, str]] = []
        for item in prompts:
            if isinstance(item, dict) and "role" in item and "content" in item:
                normalized.append({"role": str(item["role"]), "content": str(item["content"])})
        if normalized:
            return normalized
    if isinstance(prompts, tuple) and len(prompts) == 2:
        system_prompt, user_prompt = prompts
        return [
            {"role": "system", "content": str(system_prompt)},
            {"role": "user", "content": str(user_prompt)},
        ]
    if isinstance(prompts, dict):
        system_prompt = str(prompts.get("system") or "")
        user_prompt = str(prompts.get("user") or "")
        msgs: list[dict[str, str]] = []
        if system_prompt:
            msgs.append({"role": "system", "content": system_prompt})
        if user_prompt:
            msgs.append({"role": "user", "content": user_prompt})
        if msgs:
            return msgs
    return [{"role": "user", "content": str(prompts)}]


def _parse_and_validate_decision(
    raw_content: str,
    dynamic_model: type[BaseModel],
) -> TurnDecision:
    cleaned = _CODE_FENCE_RE.sub("", raw_content.strip()).strip()
    if not cleaned:
        raise ValueError("Respuesta vacía del modelo.")
    parsed = json.loads(cleaned)
    if not isinstance(parsed, dict):
        raise ValueError("La respuesta JSON debe ser un objeto.")
    if parsed.get("target_id") == "":
        parsed["target_id"] = None
    if parsed.get("target_district") == "":
        parsed["target_district"] = None

    validated_dynamic = dynamic_model.model_validate(parsed)
    return TurnDecision.model_validate(validated_dynamic.model_dump())


class OllamaClient:
    """Cliente asíncrono persistente para deliberación estructurada con Ollama."""

    def __init__(self, base_url: str | None = None) -> None:
        self.base_url = normalize_ollama_base_url(base_url)
        parsed_host = (urlsplit(self.base_url).hostname or "").lower()
        self._client = httpx.AsyncClient(
            base_url=self.base_url,
            timeout=httpx.Timeout(120.0, connect=4.0),
            trust_env=parsed_host not in {"127.0.0.1", "localhost"},
        )
        self._think_unsupported = False
        self._status_cache_ttl = 2.5
        self._cached_online = False
        self._cached_models: list[OllamaModelInfo] = []
        self._cached_at = 0.0

    async def close(self) -> None:
        await self._client.aclose()

    def _update_status_cache(self, online: bool, models: list[OllamaModelInfo]) -> None:
        if online:
            self._cached_online = True
            self._cached_models = list(models)
            self._cached_at = time.monotonic()
        else:
            self._cached_online = False
            self._cached_models = []
            self._cached_at = 0.0

    def _parse_models_payload(self, payload: Any) -> list[OllamaModelInfo]:
        raw_models = payload.get("models") or [] if isinstance(payload, dict) else []
        models: list[OllamaModelInfo] = []
        seen_names: set[str] = set()
        for item in raw_models:
            if not isinstance(item, dict):
                continue
            name = str(item.get("name") or item.get("model") or "").strip()
            if not name or name in seen_names:
                continue
            seen_names.add(name)
            size_bytes = float(item.get("size") or 0)
            size_gb = round(size_bytes / (1024**3), 2)
            details = item.get("details") or {}
            parameter_size = str(details.get("parameter_size") or "").strip()
            if not parameter_size:
                match = _PARAM_SIZE_RE.search(name)
                if match:
                    parameter_size = f"{match.group(1)}B"
            models.append(
                OllamaModelInfo(
                    name=name,
                    size_gb=size_gb,
                    parameter_size=parameter_size,
                    is_heavy=is_heavy_model(name, parameter_size),
                )
            )
        models.sort(key=_model_sort_key)
        return models

    async def probe_status(self) -> tuple[bool, list[OllamaModelInfo]]:
        """Consulta /api/tags para /api/health con caché breve (~2.5 s) solo cuando online=True."""
        now = time.monotonic()
        if self._cached_online and (now - self._cached_at) < self._status_cache_ttl:
            return True, list(self._cached_models)

        try:
            resp = await self._client.get(
                "/api/tags",
                timeout=httpx.Timeout(3.5, connect=1.5),
            )
            if resp.status_code != 200:
                self._update_status_cache(False, [])
                return False, []
            models = self._parse_models_payload(resp.json())
            self._update_status_cache(True, models)
            return True, list(models)
        except (httpx.HTTPError, ValueError, Exception):
            self._update_status_cache(False, [])
            return False, []

    async def is_online(self) -> bool:
        try:
            resp = await self._client.get(
                "/api/tags",
                timeout=httpx.Timeout(3.0, connect=1.5),
            )
            if resp.status_code == 200:
                return True
            self._update_status_cache(False, [])
            return False
        except (httpx.HTTPError, Exception):
            self._update_status_cache(False, [])
            return False

    async def list_models(self) -> list[OllamaModelInfo]:
        """Consulta en vivo /api/tags y sincroniza la caché si Ollama responde 200."""
        try:
            resp = await self._client.get(
                "/api/tags",
                timeout=httpx.Timeout(5.0, connect=2.0),
            )
            if resp.status_code != 200:
                self._update_status_cache(False, [])
                return []
            models = self._parse_models_payload(resp.json())
            self._update_status_cache(True, models)
            return list(models)
        except (httpx.HTTPError, ValueError, Exception):
            self._update_status_cache(False, [])
            return []

    async def _post_chat(self, payload: dict[str, Any]) -> dict[str, Any]:
        send_payload = dict(payload)
        if self._think_unsupported and "think" in send_payload:
            send_payload.pop("think", None)

        resp = await self._client.post("/api/chat", json=send_payload)
        if resp.status_code in (400, 422) and "think" in send_payload:
            self._think_unsupported = True
            retry_payload = {k: v for k, v in send_payload.items() if k != "think"}
            resp = await self._client.post("/api/chat", json=retry_payload)

        resp.raise_for_status()
        data = resp.json()
        if not isinstance(data, dict):
            raise ValueError("Respuesta inesperada de /api/chat.")
        return data

    def _build_fallback_result(
        self,
        actor: CharacterDef,
        world_state: WorldState,
        error_note: str,
        started: float,
    ) -> AgentDecisionResult:
        elapsed_ms = int((time.perf_counter() - started) * 1000)
        fallback_raw = build_safe_fallback_decision(
            actor.id,
            world_state,
            actor,
            error_note=error_note,
        )
        if isinstance(fallback_raw, AgentDecisionResult):
            return fallback_raw.model_copy(
                update={
                    "fallback_used": True,
                    "error_note": fallback_raw.error_note or error_note,
                    "latency_ms": elapsed_ms,
                }
            )
        return AgentDecisionResult(
            actor_id=actor.id,
            decision=fallback_raw,
            fallback_used=True,
            error_note=error_note,
            latency_ms=elapsed_ms,
        )

    async def deliberate_agent(
        self,
        model_name: str,
        actor: CharacterDef,
        world_state: WorldState,
        recent_turns: list[TurnRecord],
        all_characters: dict[str, CharacterDef],
        active_ids: list[str],
        semaphore: asyncio.Semaphore,
        on_start: Callable[[], Awaitable[None]] | None = None,
    ) -> AgentDecisionResult:
        started = time.perf_counter()

        async with semaphore:
            if on_start is not None:
                await on_start()

            try:
                prompts = build_agent_prompts(actor, world_state, recent_turns, all_characters)
                base_messages = _normalize_prompts_to_messages(prompts)
                dynamic_model = build_dynamic_decision_model(active_ids, actor.id)
                schema = dynamic_model.model_json_schema()
                use_think_false = ("qwen3" in model_name.lower()) and not self._think_unsupported

                # Capa 1: temperatura creativa controlada + esquema JSON estricto
                payload_1: dict[str, Any] = {
                    "model": model_name,
                    "messages": base_messages,
                    "stream": False,
                    "format": schema,
                    "options": {
                        "temperature": 0.78,
                        "repeat_penalty": 1.12,
                        "num_predict": 320,
                    },
                }
                if use_think_false:
                    payload_1["think"] = False

                chat_data_1 = await self._post_chat(payload_1)
                raw_1 = str((chat_data_1.get("message") or {}).get("content") or "")

                try:
                    decision = _parse_and_validate_decision(raw_1, dynamic_model)
                    elapsed_ms = int((time.perf_counter() - started) * 1000)
                    return AgentDecisionResult(
                        actor_id=actor.id,
                        decision=decision,
                        fallback_used=False,
                        error_note=None,
                        latency_ms=elapsed_ms,
                    )
                except (json.JSONDecodeError, ValidationError, ValueError) as exc_1:
                    err_1 = f"Error de validación JSON/Pydantic en intento 1: {exc_1}"
                    logger.warning("Agente %s falló Capa 1: %s", actor.id, err_1)

                    # Capa 2: 1 reintento determinista a temperature=0.2 con el error exacto
                    repair_messages = list(base_messages)
                    if raw_1:
                        repair_messages.append({"role": "assistant", "content": raw_1})
                    repair_messages.append(
                        {
                            "role": "user",
                            "content": (
                                "Tu respuesta anterior no cumplió el esquema JSON requerido.\n"
                                f"Error exacto:\n{exc_1}\n"
                                "Devuelve ÚNICAMENTE un objeto JSON válido que cumpla el esquema."
                            ),
                        }
                    )

                    payload_2: dict[str, Any] = {
                        "model": model_name,
                        "messages": repair_messages,
                        "stream": False,
                        "format": schema,
                        "options": {
                            "temperature": 0.2,
                            "repeat_penalty": 1.12,
                            "num_predict": 320,
                        },
                    }
                    if use_think_false and not self._think_unsupported:
                        payload_2["think"] = False

                    chat_data_2 = await self._post_chat(payload_2)
                    raw_2 = str((chat_data_2.get("message") or {}).get("content") or "")

                    try:
                        decision_2 = _parse_and_validate_decision(raw_2, dynamic_model)
                        elapsed_ms = int((time.perf_counter() - started) * 1000)
                        return AgentDecisionResult(
                            actor_id=actor.id,
                            decision=decision_2,
                            fallback_used=False,
                            error_note=None,
                            latency_ms=elapsed_ms,
                        )
                    except (json.JSONDecodeError, ValidationError, ValueError) as exc_2:
                        err_2 = f"Error de validación tras reintento (Capa 2): {exc_2}"
                        logger.warning("Agente %s falló Capa 2: %s", actor.id, err_2)
                        return self._build_fallback_result(actor, world_state, err_2, started)

            except (httpx.HTTPError, asyncio.TimeoutError, Exception) as exc:
                err_msg = f"Fallo de comunicación/ejecución Ollama ({type(exc).__name__}): {exc}"
                logger.warning("Agente %s activó Capa 3 fallback: %s", actor.id, err_msg)
                return self._build_fallback_result(actor, world_state, err_msg, started)

    async def unload_models(self, model_names: list[str]) -> list[str]:
        candidates: list[str] = []
        seen: set[str] = set()

        for name in model_names:
            clean = name.strip()
            if clean and clean not in seen:
                seen.add(clean)
                candidates.append(clean)

        try:
            ps_resp = await self._client.get(
                "/api/ps",
                timeout=httpx.Timeout(2.0, connect=1.0),
            )
            if ps_resp.status_code == 200:
                ps_data = ps_resp.json()
                for item in ps_data.get("models") or []:
                    if not isinstance(item, dict):
                        continue
                    loaded_name = str(item.get("name") or item.get("model") or "").strip()
                    if loaded_name and loaded_name not in seen:
                        seen.add(loaded_name)
                        candidates.append(loaded_name)
        except (httpx.HTTPError, ValueError, Exception):
            pass

        unloaded: list[str] = []
        for model in candidates:
            try:
                resp = await self._client.post(
                    "/api/generate",
                    json={"model": model, "keep_alive": 0},
                    timeout=httpx.Timeout(3.0, connect=1.5),
                )
                if resp.status_code == 200:
                    unloaded.append(model)
            except (httpx.HTTPError, Exception):
                continue

        return unloaded
