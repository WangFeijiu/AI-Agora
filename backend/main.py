"""
AI 决策与辩论协作系统 - FastAPI 主应用
App 创建 + Lifespan + 路由注册，业务逻辑在 routers/ 和 services/ 中
"""
import os
import sys

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.adapters import (
    OpenAIAdapter, AnthropicAdapter, GoogleAdapter, GLMAdapter,
    MiniMaxAdapter, KimiAdapter, ModelConfig, ModelProvider,
)
from backend.services import SessionService, StreamingService, DebateService, SummaryService, AdminService
from backend.services.round_table import round_table_service
from backend.services.faction_debate import FactionDebateService
from backend.services.history import history_service
from backend.repositories import create_repository
from backend.routers import sessions, debate, admin, costs, routing, batch

from contextlib import asynccontextmanager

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


def _register_models(session_svc, admin_svc):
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


# ── App Setup ────────────────────────────────────────────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    print("启动 AI 决策与辩论协作系统...")

    database_url = os.getenv("DATABASE_URL")
    repo = create_repository(database_url)
    if database_url:
        await repo.init_db()
        print(f"已连接 PostgreSQL: {database_url.split('@')[-1]}")
    else:
        print("使用内存存储（未设置 DATABASE_URL）")

    session_svc = SessionService(repo=repo)
    admin_svc = AdminService(os.getenv("MASTER_KEY", "default-insecure-key-please-change"))
    _register_models(session_svc, admin_svc)

    # Store services on app.state for routers to access
    app.state.repo = repo
    app.state.session_svc = session_svc
    app.state.streaming_svc = StreamingService()
    app.state.debate_svc = DebateService()
    app.state.summary_svc = SummaryService()
    app.state.admin_svc = admin_svc
    app.state.round_table_svc = round_table_service
    app.state.faction_svc = FactionDebateService()
    app.state.history_svc = history_service
    app.state.model_display = MODEL_DISPLAY
    app.state.system_prompt = SYSTEM_PROMPT
    print("系统启动完成\n")
    yield
    print("\n关闭系统...")
    await repo.close()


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


@app.get("/")
async def root():
    return {"status": "healthy", "service": "AI Debate System", "version": "1.0.0"}


# Register routers
app.include_router(sessions.router)
app.include_router(debate.router)
app.include_router(admin.router)
app.include_router(costs.router)
app.include_router(routing.router)
app.include_router(batch.router)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host=os.getenv("HOST", "0.0.0.0"),
                port=int(os.getenv("PORT", 8000)), reload=True)
