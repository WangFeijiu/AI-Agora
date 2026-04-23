"""
AI 决策与辩论协作系统 - FastAPI 主应用
路由定义 + 依赖注入，业务逻辑委托给 Service 层
"""
import os
import sys
import json
import time
from contextlib import asynccontextmanager
from typing import Dict, List, Optional

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from backend.adapters import (
    OpenAIAdapter, AnthropicAdapter, GoogleAdapter, GLMAdapter,
    MiniMaxAdapter, KimiAdapter, ModelConfig, ModelProvider,
)
from backend.services import SessionService, StreamingService, DebateService, SummaryService, AdminService
from backend.services.round_table import round_table_service
from backend.services.history import history_service
from backend.security import InputFilter
from backend.types.debate import Rebuttal, DebateRound as DebateRoundType

# ── Model Registry ──────────────────────────────────────────────────────────
MODEL_REGISTRY = [
    ("OPENAI_API_KEY",         "gpt-4",                  OpenAIAdapter,   ModelProvider.OPENAI,   "https://api.openai.com/v1"),
    ("ANTHROPIC_API_KEY",      "claude-3-opus",          AnthropicAdapter, ModelProvider.ANTHROPIC, "https://api.anthropic.com/v1"),
    ("GOOGLE_API_KEY",         "gemini-3-flash-preview", GoogleAdapter,   ModelProvider.GOOGLE,   "https://generativelanguage.googleapis.com/v1beta"),
    ("GLM_API_KEY",            "glm-4-flash",            GLMAdapter,      ModelProvider.GLM,      "https://open.bigmodel.cn/api/paas/v4"),
    ("MINIMAX_API_KEY",        "MiniMax-M2.5-highspeed", MiniMaxAdapter,  ModelProvider.MINIMAX,  "https://api.minimax.chat/v1"),
    ("KIMI_API_KEY",           "kimi-k2-thinking",       KimiAdapter,     ModelProvider.KIMI,     "https://api.kimi.com/coding"),
    ("CLAUDE_OPUS_47_API_KEY", "claude-opus-4-6",        OpenAIAdapter,   ModelProvider.OPENAI,   "https://cc.580ai.net/v1"),
    ("CLAUDE_OPUS_47_API_KEY", "claude-opus-4-6-thinking", OpenAIAdapter, ModelProvider.OPENAI,   "https://cc.580ai.net/v1"),
    ("CLAUDE_OPUS_47_API_KEY", "claude-sonnet-4-6",      OpenAIAdapter,   ModelProvider.OPENAI,   "https://cc.580ai.net/v1"),
    ("GPT_54_API_KEY",         "gpt-5.4",                OpenAIAdapter,   ModelProvider.OPENAI,   "https://cc.580ai.net/v1"),
]

MODEL_DISPLAY = {
    "gpt-4": ("GPT-4", "OpenAI"),
    "claude-3-opus": ("Claude 3 Opus", "Anthropic"),
    "gemini-3-flash-preview": ("Gemini 3 Flash", "Google"),
    "glm-4-flash": ("GLM-4-Flash", "智谱AI"),
    "MiniMax-M2.5-highspeed": ("MiniMax M2.5", "MiniMax"),
    "kimi-k2-thinking": ("Kimi K2 Thinking", "Kimi"),
    "claude-opus-4-6": ("Claude Opus 4.6", "Anthropic (proxy)"),
    "claude-opus-4-6-thinking": ("Claude Opus 4.6 Thinking", "Anthropic (proxy)"),
    "claude-sonnet-4-6": ("Claude Sonnet 4.6", "Anthropic (proxy)"),
    "gpt-5.4": ("GPT-5.4", "OpenAI (proxy)"),
}

SYSTEM_PROMPT = """你是一个面向前端 UI 的内容生成器。
【输出格式强制要求】
- 所有输出必须是合法 Markdown
- 必须使用 ## / ### 作为标题，- 或 1. 作为列表
- 禁止使用 HTML 标签
- 任何时刻中断，已输出内容都必须是合法 Markdown"""


# ── Request Models ───────────────────────────────────────────────────────────
class CreateSessionRequest(BaseModel):
    question: str
    modelIds: List[str]
    mode: str = "single"


class ExpandRequest(BaseModel):
    modelIds: List[str]


class RoundTableRequest(BaseModel):
    modelId: str
    maxRounds: int = 1


# ── Helpers ──────────────────────────────────────────────────────────────────
_API_KEY_PATTERN = __import__('re').compile(r'(sk-|key-|Bearer\s+)[\w-]{8,}')

def _sse(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"

def _safe_error(msg: str) -> str:
    """Strip API key fragments from error messages."""
    return _API_KEY_PATTERN.sub("[REDACTED]", msg)


def _register_models(session_svc: SessionService, admin_svc: AdminService):
    registered = set()
    for env_key, model_id, adapter_cls, provider, endpoint in MODEL_REGISTRY:
        api_key = os.getenv(env_key)
        if not api_key or model_id in registered:
            continue
        masked = f"{api_key[:4]}***{api_key[-4:]}" if len(api_key) > 8 else "***"
        adapter = adapter_cls(ModelConfig(
            model_id=model_id, provider=provider,
            api_key=api_key, api_endpoint=endpoint,
        ))
        session_svc.register_adapter(model_id, adapter)
        admin_svc.register_adapter(model_id, adapter)
        registered.add(model_id)
        print(f"已注册 {model_id} (key={masked})")


def _save_rebuttal(ctx, rebuttal_id: str, model_id: str, round_num: int, content: str):
    rounds = ctx.metadata.setdefault("debateRounds", [])
    rebuttal = Rebuttal(id=rebuttal_id, model_id=model_id, target_model_id=None,
                        content=content, quoted_text=None, is_complete=True)
    for rd in rounds:
        if rd["roundNumber"] == round_num:
            rd["rebuttals"].append(rebuttal.to_dict())
            return
    rounds.append(DebateRoundType(round_number=round_num, rebuttals=[rebuttal]).to_dict())


def _format_debate_event(event: dict, session_id: str, ctx) -> str:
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
        _save_rebuttal(ctx, rid, mid, rn, content)
        return _sse("debate:model:end", {
            "rebuttalId": rid, "modelId": mid,
            "roundNumber": rn, "content": content, "timestamp": time.time()
        })
    if etype == "debate:round:end":
        return _sse("debate:round:end", {"roundNumber": event.get("round"), "timestamp": event.get("timestamp")})
    if etype in ("model:stream:error", "debate:error"):
        return _sse("debate:error", {"error": event.get("error"), "modelId": event.get("model_id"), "timestamp": time.time()})
    return ""


# ── App Setup ────────────────────────────────────────────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    print("启动 AI 决策与辩论协作系统...")
    session_svc = SessionService()
    admin_svc = AdminService(os.getenv("MASTER_KEY", "default-insecure-key-please-change"))
    _register_models(session_svc, admin_svc)
    app.state.session_svc = session_svc
    app.state.streaming_svc = StreamingService()
    app.state.debate_svc = DebateService()
    app.state.summary_svc = SummaryService()
    app.state.admin_svc = admin_svc
    app.state.round_table_svc = round_table_service
    print("系统启动完成\n")
    yield
    print("\n关闭系统...")


app = FastAPI(
    title="AI 决策与辩论协作系统",
    description="多模型并发回答、辩论与决策支持系统",
    version="1.0.0",
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("ALLOWED_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(","),
    allow_credentials=True, allow_methods=["*"], allow_headers=["*"],
    expose_headers=["*"], max_age=3600,
)


_input_filter = InputFilter()


# ── Routes ───────────────────────────────────────────────────────────────────

@app.get("/")
async def root():
    return {"status": "healthy", "service": "AI Debate System", "version": "1.0.0"}


@app.post("/api/session")
async def create_session(req: CreateSessionRequest, request: Request):
    is_safe, reason = _input_filter.check(req.question)
    if not is_safe:
        raise HTTPException(400, reason)
    svc: SessionService = request.app.state.session_svc
    result = svc.create_session(req.question, req.modelIds)
    ctx = svc.get_session(result["session_id"])
    ctx.metadata["mode"] = req.mode
    return result


@app.get("/api/models")
async def list_models(request: Request):
    adapters = request.app.state.session_svc.scaler.adapters
    return {"models": [
        {"id": mid, "name": MODEL_DISPLAY.get(mid, (mid, ""))[0],
         "provider": MODEL_DISPLAY.get(mid, ("", mid))[1], "available": True}
        for mid in adapters
    ]}


@app.get("/api/health")
async def health_check(request: Request):
    adapters = request.app.state.session_svc.scaler.adapters
    return {"status": "healthy", "models": {mid: "available" for mid in adapters}}


# ── Streaming ────────────────────────────────────────────────────────────────

@app.get("/api/session/{session_id}/stream")
async def stream_session(session_id: str, request: Request):
    svc: SessionService = request.app.state.session_svc
    stream_svc: StreamingService = request.app.state.streaming_svc
    ctx = svc.get_session(session_id)
    if not ctx:
        raise HTTPException(404, "Session not found")

    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": InputFilter.wrap_user_input(ctx.question)},
    ]

    async def generate():
        async for sse_str in stream_svc.stream_session(
            session_id, messages, ctx.active_models, svc.scaler.adapters,
            on_output=svc.update_model_output,
        ):
            yield sse_str

    return StreamingResponse(generate(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "Connection": "keep-alive"})


# ── Expand ───────────────────────────────────────────────────────────────────

@app.post("/api/session/{session_id}/expand")
async def expand_session(session_id: str, req: ExpandRequest, request: Request):
    svc: SessionService = request.app.state.session_svc
    ctx = svc.get_session(session_id)
    if not ctx:
        raise HTTPException(404, "Session not found")
    added = [mid for mid in req.modelIds if mid in svc.scaler.adapters and mid not in ctx.active_models]
    for mid in added:
        ctx.active_models.append(mid)
    return {"success": True, "addedModels": added}


# ── Debate ───────────────────────────────────────────────────────────────────

@app.get("/api/session/{session_id}/debate")
async def start_debate(session_id: str, mode: str = "sequential", request: Request = None):
    svc: SessionService = request.app.state.session_svc
    debate_svc: DebateService = request.app.state.debate_svc
    ctx = svc.get_session(session_id)
    if not ctx:
        raise HTTPException(404, "Session not found")
    if not ctx.model_outputs:
        raise HTTPException(400, "需要先生成首轮回答才能进入辩论")

    valid = {m: c for m, c in ctx.model_outputs.items() if c.strip() and m in svc.scaler.adapters}
    if len(valid) < 2:
        raise HTTPException(400, "至少需要 2 个有输出的模型才能辩论")

    adapters = {mid: svc.scaler.adapters[mid] for mid in valid}
    ctx.metadata["debateMode"] = mode
    ctx.metadata["debateRounds"] = []
    ctx.metadata["_seen"] = set()

    async def generate():
        try:
            async for event in debate_svc.start_debate(
                session_id, ctx.question, valid, adapters, mode=mode, max_rounds=1
            ):
                sse = _format_debate_event(event, session_id, ctx)
                if sse:
                    yield sse
            yield _sse("debate:complete", {"totalRounds": 1, "timestamp": time.time()})
        except Exception as e:
            yield _sse("debate:error", {"error": str(e), "timestamp": time.time()})

    return StreamingResponse(generate(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "Connection": "keep-alive",
                                      "X-Accel-Buffering": "no"})


@app.post("/api/session/{session_id}/round-table")
async def start_round_table_debate(session_id: str, req: RoundTableRequest, request: Request):
    """圆桌辩论：单个模型扮演多个角色"""
    svc: SessionService = request.app.state.session_svc
    round_table_svc = request.app.state.round_table_svc
    ctx = svc.get_session(session_id)
    if not ctx:
        raise HTTPException(404, "Session not found")

    # 验证模型是否存在
    if req.modelId not in svc.scaler.adapters:
        raise HTTPException(400, f"模型 {req.modelId} 未配置")

    adapter = svc.scaler.adapters[req.modelId]
    ctx.metadata["debateMode"] = "round_table"
    ctx.metadata["debateRounds"] = []
    ctx.metadata["_seen"] = set()

    async def generate():
        try:
            async for event in round_table_svc.start_round_table_debate(
                session_id=session_id,
                question=ctx.question,
                adapter=adapter,
                model_id=req.modelId,
                model_outputs=ctx.model_outputs or {},
                max_rounds=req.maxRounds
            ):
                # 格式化事件为 SSE
                etype = event.get("event", "")
                if etype == "debate:mode":
                    yield _sse("debate:mode", {"mode": "round_table", "timestamp": event.get("timestamp")})
                elif etype == "debate:round:start":
                    yield _sse("debate:round:start", {
                        "roundNumber": event.get("round"),
                        "totalRounds": event.get("total_rounds"),
                        "timestamp": event.get("timestamp")
                    })
                elif etype == "model:stream:chunk":
                    rid = event.get("role_id", "")
                    parts = []
                    seen = ctx.metadata.setdefault("_seen_rt", set())
                    if rid not in seen:
                        seen.add(rid)
                        parts.append(_sse("debate:model:start", {
                            "rebuttalId": rid,
                            "modelId": event.get("model_id"),
                            "role": event.get("role"),
                            "color": event.get("color"),
                            "icon": event.get("icon"),
                            "roundNumber": event.get("round", 1),
                            "timestamp": event.get("timestamp")
                        }))
                    parts.append(_sse("debate:model:chunk", {
                        "rebuttalId": rid,
                        "modelId": event.get("model_id"),
                        "chunk": event.get("data", {}).get("chunk", ""),
                        "timestamp": event.get("timestamp")
                    }))
                    yield "".join(parts)
                elif etype == "model:stream:end":
                    yield _sse("debate:model:end", {
                        "rebuttalId": event.get("role_id"),
                        "modelId": event.get("model_id"),
                        "role": event.get("role"),
                        "roundNumber": event.get("round", 1),
                        "content": event.get("content", ""),
                        "timestamp": event.get("timestamp")
                    })
                elif etype == "debate:round:end":
                    yield _sse("debate:round:end", {
                        "roundNumber": event.get("round"),
                        "timestamp": event.get("timestamp")
                    })
                elif etype == "model:stream:error":
                    yield _sse("debate:error", {
                        "error": event.get("error"),
                        "modelId": event.get("model_id"),
                        "timestamp": event.get("timestamp")
                    })

            yield _sse("debate:complete", {"totalRounds": req.maxRounds, "timestamp": time.time()})
        except Exception as e:
            yield _sse("debate:error", {"error": str(e), "timestamp": time.time()})

    return StreamingResponse(generate(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "Connection": "keep-alive",
                                      "X-Accel-Buffering": "no"})


# ── Summary ──────────────────────────────────────────────────────────────────

@app.post("/api/session/{session_id}/summary")
async def generate_summary(session_id: str, request: Request):
    svc: SessionService = request.app.state.session_svc
    summary_svc: SummaryService = request.app.state.summary_svc
    ctx = svc.get_session(session_id)
    if not ctx:
        raise HTTPException(404, "Session not found")
    if not ctx.model_outputs:
        raise HTTPException(400, "需要先生成首轮回答才能生成决策建议")

    summarizer_id = svc.get_summarizer() or "MiniMax-M2.5-highspeed"
    if summarizer_id not in svc.scaler.adapters:
        raise HTTPException(400, f"汇总模型 {summarizer_id} 未配置")

    result = await summary_svc.generate_summary(
        session_id, ctx.question, ctx.model_outputs,
        debate_rounds=ctx.metadata.get("debateRounds"),
        summarizer_adapter=svc.scaler.adapters[summarizer_id],
        summarizer_model_id=summarizer_id,
    )
    if "error" in result:
        raise HTTPException(500, result["error"])
    return {"sessionId": session_id,
            "summary": _input_filter.sanitize_output(result["raw_summary"]),
            "modelId": result["model_id"], "timestamp": time.time()}


# ── Control ──────────────────────────────────────────────────────────────────

@app.post("/api/session/{session_id}/stop")
async def stop_session(session_id: str, request: Request):
    svc: SessionService = request.app.state.session_svc
    ctx = svc.get_session(session_id)
    if not ctx:
        raise HTTPException(404, "Session not found")
    ctx.metadata["stopped"] = True
    return {"success": True, "message": "已中断当前流程"}


@app.get("/api/session/{session_id}/debate/status")
async def get_debate_status(session_id: str, request: Request):
    svc: SessionService = request.app.state.session_svc
    ctx = svc.get_session(session_id)
    if not ctx:
        raise HTTPException(404, "Session not found")
    return {
        "sessionId": session_id,
        "mode": ctx.metadata.get("mode", "single"),
        "debateMode": ctx.metadata.get("debateMode"),
        "stopped": ctx.metadata.get("stopped", False),
    }


# ── Admin ────────────────────────────────────────────────────────────────────

class UpdateKeyRequest(BaseModel):
    apiKey: str

class UpdateTemplateRequest(BaseModel):
    content: str


@app.get("/api/admin/models")
async def admin_list_models(request: Request, refresh_health: bool = False):
    adapters = request.app.state.session_svc.scaler.adapters
    admin_svc: AdminService = request.app.state.admin_svc
    health = await admin_svc.check_all_health() if refresh_health else []
    models = []
    for mid in adapters:
        h = next((h for h in health if h["model_id"] == mid), None)
        models.append({
            "id": mid, "name": MODEL_DISPLAY.get(mid, (mid, ""))[0],
            "provider": MODEL_DISPLAY.get(mid, ("", mid))[1],
            "health": h["status"] if h else "registered",
            "latency_ms": h["latency_ms"] if h else None,
        })
    return {"models": models}


@app.put("/api/admin/models/{model_id}/key")
async def admin_update_key(model_id: str, req: UpdateKeyRequest, request: Request):
    svc: SessionService = request.app.state.session_svc
    admin_svc: AdminService = request.app.state.admin_svc
    if model_id not in svc.scaler.adapters:
        raise HTTPException(404, f"Model {model_id} not found")
    encrypted = admin_svc.secret_manager.encrypt(req.apiKey)
    admin_svc.secret_manager.store(model_id, encrypted)
    return {"success": True, "model_id": model_id, "key_preview": f"{req.apiKey[:4]}***{req.apiKey[-4:]}"}


@app.get("/api/admin/templates")
async def admin_list_templates(category: Optional[str] = None, request: Request = None):
    admin_svc: AdminService = request.app.state.admin_svc
    return {"templates": admin_svc.list_templates(category)}


@app.put("/api/admin/templates/{template_id}")
async def admin_update_template(template_id: str, req: UpdateTemplateRequest, request: Request):
    admin_svc: AdminService = request.app.state.admin_svc
    result = admin_svc.update_template(template_id, req.content)
    if not result:
        raise HTTPException(404, f"Template {template_id} not found")
    return result


@app.get("/api/admin/health")
async def admin_health_check(request: Request):
    admin_svc: AdminService = request.app.state.admin_svc
    return {"checks": await admin_svc.check_all_health()}


# ── History ─────────────────────────────────────────────────────────────────

@app.post("/api/history")
async def save_history(session_id: str, request: Request):
    """保存辩论历史"""
    svc: SessionService = request.app.state.session_svc
    ctx = svc.get_session(session_id)

    if not ctx:
        raise HTTPException(404, "Session not found")

    history = history_service.save_history(
        question=ctx.question,
        model_ids=ctx.active_models,
        model_outputs=ctx.model_outputs,
        debate_rounds=ctx.metadata.get("debateRounds"),
        summary=ctx.metadata.get("summary"),
        mode=ctx.metadata.get("mode", "multi_model")
    )

    return {"success": True, "history": history}


@app.get("/api/history")
async def list_histories(
    limit: int = 20,
    offset: int = 0,
    search: str = None
):
    """获取历史列表"""
    result = history_service.list_histories(
        limit=limit,
        offset=offset,
        search=search
    )
    return result


@app.get("/api/history/{history_id}")
async def get_history(history_id: str):
    """获取单条历史记录"""
    history = history_service.get_history(history_id)
    if not history:
        raise HTTPException(404, "History not found")
    return history


@app.delete("/api/history/{history_id}")
async def delete_history(history_id: str):
    """删除历史记录"""
    success = history_service.delete_history(history_id)
    if not success:
        raise HTTPException(404, "History not found")
    return {"success": True}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host=os.getenv("HOST", "0.0.0.0"),
                port=int(os.getenv("PORT", 8000)), reload=True)
