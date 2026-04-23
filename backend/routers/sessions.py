"""
Session routes — CRUD, streaming, expand, control
"""
import time
from typing import Optional

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from ..security import InputFilter

router = APIRouter()


class CreateSessionRequest(BaseModel):
    question: str
    modelIds: list[str]
    mode: str = "single"


class ExpandRequest(BaseModel):
    modelIds: list[str]


@router.post("/api/session")
async def create_session(req: CreateSessionRequest, request: Request):
    svc = request.app.state.session_svc
    display = request.app.state.model_display
    system_prompt = request.app.state.system_prompt

    is_safe, reason = InputFilter().check(req.question)
    if not is_safe:
        raise HTTPException(400, reason)
    result = await svc.create_session(req.question, req.modelIds)
    ctx = svc.get_session(result["session_id"])
    ctx.metadata["mode"] = req.mode
    return result


@router.get("/api/models")
async def list_models(request: Request):
    adapters = request.app.state.session_svc.scaler.adapters
    display = request.app.state.model_display
    return {"models": [
        {"id": mid, "name": display.get(mid, (mid, ""))[0],
         "provider": display.get(mid, ("", mid))[1], "available": True}
        for mid in adapters
    ]}


@router.get("/api/health")
async def health_check(request: Request):
    adapters = request.app.state.session_svc.scaler.adapters
    return {"status": "healthy", "models": {mid: "available" for mid in adapters}}


@router.get("/api/session/{session_id}/stream")
async def stream_session(session_id: str, request: Request):
    svc = request.app.state.session_svc
    stream_svc = request.app.state.streaming_svc
    ctx = svc.get_session(session_id)
    if not ctx:
        raise HTTPException(404, "Session not found")

    messages = [
        {"role": "system", "content": request.app.state.system_prompt},
        {"role": "user", "content": InputFilter.wrap_user_input(ctx.question)},
    ]
    repo = request.app.state.repo

    async def on_token_usage(sid, model_id, prompt_tokens, completion_tokens):
        if repo:
            try:
                await repo.save_token_usage(sid, model_id, prompt_tokens, completion_tokens, phase="generation")
            except Exception:
                pass

    async def generate():
        from ..utils.sse import sse
        async for sse_str in stream_svc.stream_session(
            session_id, messages, ctx.active_models, svc.scaler.adapters,
            on_output=svc.update_model_output,
            on_token_usage=on_token_usage,
        ):
            yield sse_str

    return StreamingResponse(generate(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "Connection": "keep-alive"})


@router.post("/api/session/{session_id}/expand")
async def expand_session(session_id: str, req: ExpandRequest, request: Request):
    svc = request.app.state.session_svc
    ctx = svc.get_session(session_id)
    if not ctx:
        raise HTTPException(404, "Session not found")
    added = [mid for mid in req.modelIds if mid in svc.scaler.adapters and mid not in ctx.active_models]
    for mid in added:
        ctx.active_models.append(mid)
    return {"success": True, "addedModels": added}


@router.post("/api/session/{session_id}/stop")
async def stop_session(session_id: str, request: Request):
    svc = request.app.state.session_svc
    ctx = svc.get_session(session_id)
    if not ctx:
        raise HTTPException(404, "Session not found")
    ctx.metadata["stopped"] = True
    return {"success": True, "message": "已中断当前流程"}


@router.get("/api/session/{session_id}/debate/status")
async def get_debate_status(session_id: str, request: Request):
    svc = request.app.state.session_svc
    ctx = svc.get_session(session_id)
    if not ctx:
        raise HTTPException(404, "Session not found")
    return {
        "sessionId": session_id,
        "mode": ctx.metadata.get("mode", "single"),
        "debateMode": ctx.metadata.get("debateMode"),
        "stopped": ctx.metadata.get("stopped", False),
    }


# ── Sessions (Repository-backed) ────────────────────────────────────────────

@router.get("/api/sessions")
async def list_sessions(page: int = 1, per_page: int = 20, search: Optional[str] = None, request: Request = None):
    repo = request.app.state.repo
    sessions = await repo.list_sessions(page=page, per_page=per_page, search=search)
    return {"sessions": sessions, "page": page, "per_page": per_page}


@router.get("/api/sessions/{session_id}")
async def get_session_detail(session_id: str, request: Request):
    repo = request.app.state.repo
    session = await repo.get_session(session_id)
    if not session:
        raise HTTPException(404, "Session not found")
    return session


@router.delete("/api/sessions/{session_id}")
async def delete_session(session_id: str, request: Request):
    repo = request.app.state.repo
    deleted = await repo.delete_session(session_id)
    if not deleted:
        raise HTTPException(404, "Session not found")
    return {"success": True}


# ── Sharing ─────────────────────────────────────────────────────────────────

@router.post("/api/sessions/{session_id}/share")
async def share_session(session_id: str, request: Request):
    repo = request.app.state.repo
    session = await repo.get_session(session_id)
    if not session:
        raise HTTPException(404, "Session not found")
    share_id = await repo.create_share(session_id)
    return {"shareId": share_id, "url": f"/share/{share_id}"}


@router.get("/api/share/{share_id}")
async def get_shared_session(share_id: str, request: Request):
    repo = request.app.state.repo
    session = await repo.get_shared_session(share_id)
    if not session:
        raise HTTPException(404, "分享链接无效或已过期")
    return session
