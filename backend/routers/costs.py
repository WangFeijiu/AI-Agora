"""
Cost tracking routes — session costs, period summaries, pricing config
"""
from typing import Optional

from fastapi import APIRouter, HTTPException, Request

from ..repositories.base import IRepository

router = APIRouter()

# Default pricing (USD per 1M tokens) — from official model pages
DEFAULT_PRICING = {
    "gpt-4":                   {"input": 30.0,  "output": 60.0},
    "claude-3-opus":           {"input": 15.0,  "output": 75.0},
    "gemini-3-flash-preview":  {"input": 0.075, "output": 0.30},
    "glm-4-flash":             {"input": 0.1,   "output": 0.1},
    "MiniMax-M2.5-highspeed":  {"input": 0.1,   "output": 0.1},
    "kimi-k2-thinking":        {"input": 2.0,   "output": 10.0},
    "claude-opus-4-6":         {"input": 15.0,  "output": 75.0},
    "claude-opus-4-6-thinking":{"input": 15.0,  "output": 75.0},
    "claude-sonnet-4-6":       {"input": 3.0,   "output": 15.0},
    "gpt-5.4":                 {"input": 10.0,  "output": 30.0},
}


def _cost_for_model(model_id: str, prompt_tokens: int, completion_tokens: int,
                    overrides: dict | None = None) -> float:
    """Calculate cost in USD given token counts and per-M-token pricing."""
    pricing = (overrides or {}).get(model_id) or DEFAULT_PRICING.get(model_id, {"input": 0, "output": 0})
    return (prompt_tokens * pricing.get("input", 0) + completion_tokens * pricing.get("output", 0)) / 1_000_000


@router.get("/api/costs/session/{session_id}")
async def session_cost(session_id: str, request: Request):
    repo: IRepository = request.app.state.repo
    usage = await repo.get_token_usage(session_id)
    if not usage:
        return {"sessionId": session_id, "items": [], "total": 0}
    items = []
    total = 0.0
    for u in usage:
        cost = _cost_for_model(u["model_id"], u["prompt_tokens"], u["completion_tokens"])
        items.append({**u, "cost_usd": round(cost, 6)})
        total += cost
    return {"sessionId": session_id, "items": items, "total": round(total, 6)}


@router.get("/api/costs/summary")
async def cost_summary(period: str = "day", request: Request = None):
    repo: IRepository = request.app.state.repo
    rows = await repo.get_cost_summary(period=period)
    items = []
    total = 0.0
    for r in rows:
        cost = _cost_for_model(r["model_id"], r["prompt_tokens"], r["completion_tokens"])
        items.append({"model_id": r["model_id"], "prompt_tokens": r["prompt_tokens"],
                       "completion_tokens": r["completion_tokens"], "cost_usd": round(cost, 6)})
        total += cost
    return {"period": period, "items": items, "total": round(total, 6)}


@router.get("/api/costs/pricing")
async def list_pricing(request: Request):
    """Return all model pricing (defaults + any overrides from DB)."""
    return {"pricing": {mid: {"input": p["input"], "output": p["output"]} for mid, p in DEFAULT_PRICING.items()}}
