import re
import json
import time

_API_KEY_PATTERN = re.compile(r'(sk-|key-|Bearer\s+)[\w-]{8,}')


def sse(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


def safe_error(msg: str) -> str:
    return _API_KEY_PATTERN.sub("[REDACTED]", msg)


def save_rebuttal(ctx, rebuttal_id: str, model_id: str, round_num: int, content: str):
    from ..types.debate import Rebuttal, DebateRound as DebateRoundType
    rounds = ctx.metadata.setdefault("debateRounds", [])
    rebuttal = Rebuttal(id=rebuttal_id, model_id=model_id, target_model_id=None,
                        content=content, quoted_text=None, is_complete=True)
    for rd in rounds:
        if rd["roundNumber"] == round_num:
            rd["rebuttals"].append(rebuttal.to_dict())
            return
    rounds.append(DebateRoundType(round_number=round_num, rebuttals=[rebuttal]).to_dict())


def format_debate_event(event: dict, session_id: str, ctx, _sse=sse, _save=save_rebuttal) -> str:
    etype = event.get("event")
    if etype == "debate:round:start":
        return _sse("debate:round:start", {"roundNumber": event.get("round"), "timestamp": event.get("timestamp")})
    if etype == "model:stream:chunk":
        mid = event["model_id"]
        rn = event.get("round", 1)
        rid = f"{session_id}-r{rn}-{mid}"
        chunk = event.get("data", {}).get("chunk", "")
        parts = []
        seen = ctx.metadata.setdefault("_seen", set())
        if rid not in seen:
            seen.add(rid)
            parts.append(_sse("debate:model:start", {
                "rebuttalId": rid, "modelId": mid,
                "targetModelId": None, "roundNumber": rn, "timestamp": time.time()
            }))
        parts.append(_sse("debate:model:chunk", {
            "rebuttalId": rid, "modelId": mid, "chunk": chunk, "timestamp": time.time()
        }))
        return "".join(parts)
    if etype == "debate:model:end":
        mid = event["model_id"]
        rn = event.get("round", 1)
        rid = f"{session_id}-r{rn}-{mid}"
        content = event.get("content", "")
        _save(ctx, rid, mid, rn, content)
        return _sse("debate:model:end", {
            "rebuttalId": rid, "modelId": mid,
            "roundNumber": rn, "content": content, "timestamp": time.time()
        })
    if etype == "debate:round:end":
        return _sse("debate:round:end", {"roundNumber": event.get("round"), "timestamp": event.get("timestamp")})
    if etype in ("model:stream:error", "debate:error"):
        return _sse("debate:error", {"error": event.get("error"), "modelId": event.get("model_id"), "timestamp": time.time()})
    return ""
