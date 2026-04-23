"""
Admin + History routes
"""
from typing import Optional

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel

router = APIRouter()


class UpdateKeyRequest(BaseModel):
    apiKey: str

class UpdateTemplateRequest(BaseModel):
    content: str


@router.get("/api/admin/models")
async def admin_list_models(request: Request, refresh_health: bool = False):
    from ..services import AdminService
    adapters = request.app.state.session_svc.scaler.adapters
    admin_svc: AdminService = request.app.state.admin_svc
    display = request.app.state.model_display
    health = await admin_svc.check_all_health() if refresh_health else []
    models = []
    for mid in adapters:
        h = next((h for h in health if h["model_id"] == mid), None)
        models.append({
            "id": mid, "name": display.get(mid, (mid, ""))[0],
            "provider": display.get(mid, ("", mid))[1],
            "health": h["status"] if h else "registered",
            "latency_ms": h["latency_ms"] if h else None,
        })
    return {"models": models}


@router.put("/api/admin/models/{model_id}/key")
async def admin_update_key(model_id: str, req: UpdateKeyRequest, request: Request):
    svc = request.app.state.session_svc
    admin_svc = request.app.state.admin_svc
    if model_id not in svc.scaler.adapters:
        raise HTTPException(404, f"Model {model_id} not found")
    encrypted = admin_svc.secret_manager.encrypt(req.apiKey)
    admin_svc.secret_manager.store(model_id, encrypted)
    return {"success": True, "model_id": model_id, "key_preview": f"{req.apiKey[:4]}***{req.apiKey[-4:]}"}


@router.get("/api/admin/templates")
async def admin_list_templates(category: Optional[str] = None, request: Request = None):
    admin_svc = request.app.state.admin_svc
    return {"templates": admin_svc.list_templates(category)}


@router.put("/api/admin/templates/{template_id}")
async def admin_update_template(template_id: str, req: UpdateTemplateRequest, request: Request):
    admin_svc = request.app.state.admin_svc
    result = admin_svc.update_template(template_id, req.content)
    if not result:
        raise HTTPException(404, f"Template {template_id} not found")
    return result


@router.get("/api/admin/health")
async def admin_health_check(request: Request):
    admin_svc = request.app.state.admin_svc
    return {"checks": await admin_svc.check_all_health()}


# ── History (JSON file-backed) ─────────────────────────────────────────────────

@router.post("/api/history")
async def save_history(session_id: str, request: Request):
    svc = request.app.state.session_svc
    history_service = request.app.state.history_svc
    ctx = svc.get_session(session_id)
    if not ctx:
        raise HTTPException(404, "Session not found")
    history = history_service.save_history(
        question=ctx.question, model_ids=ctx.active_models,
        model_outputs=ctx.model_outputs, debate_rounds=ctx.metadata.get("debateRounds"),
        summary=ctx.metadata.get("summary"), mode=ctx.metadata.get("mode", "multi_model")
    )
    return {"success": True, "history": history}


@router.get("/api/history")
async def list_histories(limit: int = 20, offset: int = 0, search: str = None, request: Request = None):
    history_service = request.app.state.history_svc
    return history_service.list_histories(limit=limit, offset=offset, search=search)


@router.get("/api/history/{history_id}")
async def get_history(history_id: str, request: Request):
    history_service = request.app.state.history_svc
    history = history_service.get_history(history_id)
    if not history:
        raise HTTPException(404, "History not found")
    return history


@router.delete("/api/history/{history_id}")
async def delete_history(history_id: str, request: Request):
    history_service = request.app.state.history_svc
    success = history_service.delete_history(history_id)
    if not success:
        raise HTTPException(404, "History not found")
    return {"success": True}
