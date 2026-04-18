"""
Claude-powered chat grounded in a specific analysis result.

System prompt is marked with `cache_control: ephemeral` so follow-up messages
in the same conversation hit the prompt cache (cheap + fast).
"""

from __future__ import annotations

import json
import logging
import time
from collections import defaultdict, deque
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from auth import AuthUser, get_optional_user
from middleware.rate_limit_deps import chat_rate_limit
from config import settings
from database import get_client, _rest_url
from services.history_service import history_service

logger = logging.getLogger(__name__)
router = APIRouter()

# In-memory rate-limit (20 msgs / analysis / hour). Production: move to Redis.
_RATE_LIMIT: dict[str, deque] = defaultdict(deque)
_RATE_LIMIT_MAX = 20
_RATE_LIMIT_WINDOW = 3600  # seconds

# MAX analysis JSON size we inject into the prompt — trim if larger.
_MAX_CONTEXT_CHARS = 4000


class ChatMessage(BaseModel):
    role: str  # "user" | "assistant"
    content: str


class ChatRequest(BaseModel):
    message: str
    history: list[ChatMessage] = []


def _check_rate_limit(analysis_id: str) -> None:
    now = time.time()
    bucket = _RATE_LIMIT[analysis_id]
    while bucket and now - bucket[0] > _RATE_LIMIT_WINDOW:
        bucket.popleft()
    if len(bucket) >= _RATE_LIMIT_MAX:
        raise HTTPException(
            status_code=429,
            detail="Too many chat messages for this analysis. Try again later.",
        )
    bucket.append(now)


def _trim_context(payload: dict) -> dict:
    """Drop large arrays if the JSON dump is too big."""
    encoded = json.dumps(payload)
    if len(encoded) <= _MAX_CONTEXT_CHARS:
        return payload
    trimmed = dict(payload)
    # Drop the chunkier fields first.
    for key in ("weather", "soil", "contributing_factors"):
        if key in trimmed and isinstance(trimmed[key], dict) and "daily_forecast" in trimmed[key]:
            trimmed[key] = {**trimmed[key], "daily_forecast": trimmed[key]["daily_forecast"][:3]}
        encoded = json.dumps(trimmed)
        if len(encoded) <= _MAX_CONTEXT_CHARS:
            return trimmed
    # Hard truncate.
    return {"summary": encoded[:_MAX_CONTEXT_CHARS]}


def _build_system_prompt(analysis: dict) -> str:
    context = json.dumps(_trim_context(analysis), indent=2, default=str)
    return (
        "You are CropGuard AI's agronomy assistant. Answer only from the provided "
        "analysis data for a specific field. Quote specific numbers (risk score, "
        "severity, weather readings) when relevant.\n\n"
        "Rules:\n"
        "- If the user asks about something not in the data (e.g. generic pesticide "
        "dosages, prices, unrelated topics), respond: \"The current analysis doesn't "
        "specify — consult your local extension service.\"\n"
        "- Never invent treatment dosages, active ingredients, or regulatory info.\n"
        "- Keep answers under ~150 words unless the user asks for detail.\n"
        "- Politely refuse off-topic questions (weather in Paris, capitals, etc.).\n\n"
        f"ANALYSIS DATA:\n{context}"
    )


async def _log_message(analysis_id: str, role: str, content: str) -> None:
    try:
        client = get_client()
        await client.post(
            _rest_url("chat_messages"),
            json={"analysis_id": analysis_id, "role": role, "content": content},
            headers={"Prefer": "return=minimal"},
        )
    except Exception as exc:
        # Never break the chat stream because of logging failure.
        logger.warning("chat_messages insert failed: %s", exc)


@router.get("/{analysis_id}/history")
async def get_chat_history(
    analysis_id: str,
    user: Optional[AuthUser] = Depends(get_optional_user),
) -> dict:
    """Return prior chat messages for an analysis (oldest first)."""
    # Enforce analysis ownership via history service.
    analysis = await history_service.get_by_id(
        analysis_id, user_id=user.id if user else None
    )
    if analysis is None:
        raise HTTPException(status_code=404, detail="Analysis not found")
    try:
        client = get_client()
        resp = await client.get(
            _rest_url("chat_messages"),
            params={
                "analysis_id": f"eq.{analysis_id}",
                "order": "created_at.asc",
                "limit": "200",
            },
        )
        resp.raise_for_status()
        rows = resp.json()
        return {
            "messages": [
                {"role": r.get("role"), "content": r.get("content")} for r in rows
            ]
        }
    except Exception as exc:
        logger.warning("chat history fetch failed: %s", exc)
        return {"messages": []}


@router.post("/{analysis_id}", dependencies=[Depends(chat_rate_limit)])
async def chat(
    analysis_id: str,
    req: ChatRequest,
    user: Optional[AuthUser] = Depends(get_optional_user),
):
    if not settings.anthropic_api_key:
        raise HTTPException(status_code=503, detail="Chat is not configured (missing ANTHROPIC_API_KEY).")

    _check_rate_limit(analysis_id)

    analysis = await history_service.get_by_id(
        analysis_id, user_id=user.id if user else None
    )
    if analysis is None:
        raise HTTPException(status_code=404, detail="Analysis not found")

    try:
        from anthropic import AsyncAnthropic
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"anthropic SDK unavailable: {exc}")

    client = AsyncAnthropic(api_key=settings.anthropic_api_key)
    system_prompt = _build_system_prompt(analysis.model_dump())

    # Build message list: prior history + new user message.
    messages: list[dict] = [
        {"role": m.role, "content": m.content} for m in req.history if m.role in ("user", "assistant")
    ]
    messages.append({"role": "user", "content": req.message})

    # Persist the user turn immediately.
    await _log_message(analysis_id, "user", req.message)

    async def event_stream():
        assistant_chunks: list[str] = []
        try:
            async with client.messages.stream(
                model="claude-haiku-4-5-20251001",
                max_tokens=1024,
                system=[
                    {
                        "type": "text",
                        "text": system_prompt,
                        "cache_control": {"type": "ephemeral"},
                    }
                ],
                messages=messages,
            ) as stream:
                async for text in stream.text_stream:
                    assistant_chunks.append(text)
                    yield f"data: {json.dumps({'delta': text})}\n\n"
                final = await stream.get_final_message()
                usage = {
                    "cache_read_input_tokens": getattr(final.usage, "cache_read_input_tokens", 0),
                    "cache_creation_input_tokens": getattr(final.usage, "cache_creation_input_tokens", 0),
                    "input_tokens": getattr(final.usage, "input_tokens", 0),
                    "output_tokens": getattr(final.usage, "output_tokens", 0),
                }
                yield f"data: {json.dumps({'done': True, 'usage': usage})}\n\n"
        except Exception as exc:
            logger.error("chat stream failed: %s", exc)
            yield f"data: {json.dumps({'error': str(exc)})}\n\n"
            return
        finally:
            if assistant_chunks:
                await _log_message(analysis_id, "assistant", "".join(assistant_chunks))

    return StreamingResponse(event_stream(), media_type="text/event-stream")
