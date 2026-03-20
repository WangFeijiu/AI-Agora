"""
AI 决策与辩论协作系统 - FastAPI 主应用
"""
import os
import asyncio
from typing import Dict, List, Optional
from contextlib import asynccontextmanager
from dotenv import load_dotenv

# 加载 .env 文件
load_dotenv()

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from backend.adapters import (
    OpenAIAdapter, AnthropicAdapter, GoogleAdapter, GLMAdapter, MiniMaxAdapter, KimiAdapter,
    ModelConfig, ModelProvider
)
from backend.core import ConcurrentScheduler, DynamicScaler
from backend.debate import DebateController, DebateMode
from backend.summary import SummaryAggregator, StructuredParser
from backend.streaming import SSEStream, StreamMux
from backend.admin import SecretManager, HealthChecker
from backend.utils import sanitize_for_sse

# 全局状态
sessions: Dict[str, dict] = {}
scaler: Optional[DynamicScaler] = None
secret_manager: Optional[SecretManager] = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    """应用生命周期管理"""
    global scaler, secret_manager

    # 启动时初始化
    print("启动 AI 决策与辩论协作系统...")

    # 初始化密钥管理器
    master_key = os.getenv("MASTER_KEY")
    if not master_key:
        print("警告: 未设置 MASTER_KEY，使用默认密钥（不安全）")
        master_key = "default-insecure-key-please-change"

    secret_manager = SecretManager(master_key)

    # 初始化动态扩容器
    scaler = DynamicScaler()

    # 注册可用的模型适配器
    if os.getenv("OPENAI_API_KEY"):
        scaler.register_adapter("gpt-4", OpenAIAdapter(ModelConfig(
            model_id="gpt-4",
            provider=ModelProvider.OPENAI,
            api_key=os.getenv("OPENAI_API_KEY"),
            api_endpoint="https://api.openai.com/v1"
        )))
        print("已注册 OpenAI GPT-4")

    if os.getenv("ANTHROPIC_API_KEY"):
        scaler.register_adapter("claude-3-opus", AnthropicAdapter(ModelConfig(
            model_id="claude-3-opus-20240229",
            provider=ModelProvider.ANTHROPIC,
            api_key=os.getenv("ANTHROPIC_API_KEY"),
            api_endpoint="https://api.anthropic.com/v1"
        )))
        print("已注册 Anthropic Claude-3-Opus")

    if os.getenv("GOOGLE_API_KEY"):
        scaler.register_adapter("gemini-3-flash-preview", GoogleAdapter(ModelConfig(
            model_id="gemini-3-flash-preview",
            provider=ModelProvider.GOOGLE,
            api_key=os.getenv("GOOGLE_API_KEY"),
            api_endpoint="https://generativelanguage.googleapis.com/v1beta"
        )))
        print("已注册 Google Gemini-3-Flash-Preview")

    if os.getenv("GLM_API_KEY"):
        scaler.register_adapter("glm-4", GLMAdapter(ModelConfig(
            model_id="glm-4",
            provider=ModelProvider.GLM,
            api_key=os.getenv("GLM_API_KEY"),
            api_endpoint="https://open.bigmodel.cn/api/paas/v4"
        )))
        print("已注册 GLM-4")

    if os.getenv("MINIMAX_API_KEY"):
        scaler.register_adapter("MiniMax-M2.5-highspeed", MiniMaxAdapter(ModelConfig(
            model_id="MiniMax-M2.5-highspeed",
            provider=ModelProvider.MINIMAX,
            api_key=os.getenv("MINIMAX_API_KEY"),
            api_endpoint="https://api.minimax.chat/v1"
        )))
        print("已注册 MiniMax-M2.5-highspeed")

    if os.getenv("KIMI_API_KEY"):
        scaler.register_adapter("kimi-k2-thinking", KimiAdapter(ModelConfig(
            model_id="kimi-k2-thinking",
            provider=ModelProvider.KIMI,
            api_key=os.getenv("KIMI_API_KEY"),
            api_endpoint="https://api.kimi.com/coding"
        )))
        print("已注册 Kimi K2 Thinking")

    print("系统启动完成\n")

    yield

    # 关闭时清理
    print("\n关闭系统...")


# 创建 FastAPI 应用
app = FastAPI(
    title="AI 决策与辩论协作系统",
    description="多模型并发回答、辩论与决策支持系统",
    version="1.0.0",
    lifespan=lifespan
)

# CORS 配置
allowed_origins = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ========== Pydantic 模型 ==========

class CreateSessionRequest(BaseModel):
    question: str
    modelIds: List[str]
    mode: str = "single"  # single | multi


class ExpandRequest(BaseModel):
    modelIds: List[str]


class DebateRequest(BaseModel):
    mode: str = "sequential"  # sequential | concurrent


# ========== API 端点 ==========

@app.get("/")
async def root():
    """健康检查"""
    return {
        "status": "healthy",
        "service": "AI Debate System",
        "version": "1.0.0"
    }


@app.post("/api/session")
async def create_session(request: CreateSessionRequest):
    """创建新会话"""
    import uuid
    session_id = str(uuid.uuid4())

    # 创建会话
    session = scaler.create_session(
        session_id=session_id,
        question=request.question,
        initial_models=request.modelIds
    )

    sessions[session_id] = {
        "session": session,
        "question": request.question,
        "mode": request.mode
    }

    return {
        "sessionId": session_id,
        "sseUrl": f"/api/session/{session_id}/stream"
    }


@app.get("/api/session/{session_id}/stream")
async def stream_session(session_id: str):
    """SSE 流式输出"""
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="Session not found")

    session_data = sessions[session_id]
    question = session_data["question"]

    async def event_generator():
        """生成 SSE 事件"""
        try:
            # 发送开始事件
            state_data = sanitize_for_sse({"from": "idle", "to": "multi_gen"})
            yield f"event: state:change\ndata: {state_data}\n\n"

            # 获取活跃模型
            active_models = scaler.get_active_models(session_id)

            # Markdown 格式化系统提示词
            MARKDOWN_SYSTEM_PROMPT = """你是一个面向前端 UI 的内容生成器。

【输出格式强制要求】
- 所有输出必须是 **合法 Markdown**
- 必须使用以下 Markdown 结构：
  - 使用 `##` / `###` 作为标题
  - 使用 `-` 或 `1.` 作为列表
  - 表格必须使用 Markdown Table 语法
  - 引用必须使用 `>` 语法
- 禁止输出纯文本段落（必须归类到标题、列表或引用下）
- 禁止使用 HTML 标签
- 禁止在 Markdown 外输出任何解释性文本

【流式输出要求】
- 任何时刻中断，已输出内容都必须是合法 Markdown
- 不允许输出破坏 Markdown 结构的残缺表格或标题

【目标】
- 输出内容将直接交给 react-markdown + remark-gfm 渲染"""

            messages = [
                {"role": "system", "content": MARKDOWN_SYSTEM_PROMPT},
                {"role": "user", "content": question}
            ]

            # 并发调用所有模型
            scheduler = ConcurrentScheduler()
            adapters = [scaler.adapters[model_id] for model_id in active_models]

            async for event in scheduler.schedule_stream(adapters, messages):
                model_id = event.get("model_id")
                chunk = event.get("chunk")

                if chunk:
                    # 发送流式数据块
                    data = sanitize_for_sse({
                        "modelId": model_id,
                        "chunk": chunk,
                        "tokenCount": 1,
                        "isComplete": event.get("is_complete", False)
                    })
                    yield f"event: model:stream:chunk\ndata: {data}\n\n"

                if event.get("is_complete"):
                    # 保存模型输出
                    output = event.get("full_output", "")
                    scaler.update_model_output(session_id, model_id, output)

            # 发送完成事件
            state_data = sanitize_for_sse({"from": "multi_gen", "to": "completed"})
            yield f"event: state:change\ndata: {state_data}\n\n"

        except Exception as e:
            error_data = sanitize_for_sse({"error": str(e)})
            yield f"event: model:stream:error\ndata: {error_data}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
        }
    )


@app.post("/api/session/{session_id}/expand")
async def expand_session(session_id: str, request: ExpandRequest):
    """动态扩容模型"""
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="Session not found")

    # 扩容模型
    added = []
    for model_id in request.modelIds:
        if model_id in scaler.adapters:
            scaler.get_active_models(session_id).append(model_id)
            added.append(model_id)

    return {
        "success": True,
        "addedModels": added
    }


@app.post("/api/session/{session_id}/debate")
async def start_debate(session_id: str, request: DebateRequest):
    """触发辩论"""
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="Session not found")

    session_data = sessions[session_id]
    session = session_data["session"]

    # 创建辩论控制器
    # 标记会话进入辩论模式
    if session_id in sessions:
        sessions[session_id]["mode"] = "debate"
        sessions[session_id]["debateMode"] = request.mode

    return {
        "success": True,
        "sessionId": session_id,
        "debateMode": request.mode,
        "message": "辩论已开始"
    }


@app.post("/api/session/{session_id}/stop")
async def stop_session(session_id: str):
    """人工中断当前流程"""
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="Session not found")

    # 标记会话为已停止
    sessions[session_id]["stopped"] = True

    return {
        "success": True,
        "message": "已中断当前流程"
    }


@app.get("/api/session/{session_id}/debate")
async def get_debate_status(session_id: str):
    """获取辩论状态"""
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="Session not found")

    session_data = sessions[session_id]

    return {
        "sessionId": session_id,
        "mode": session_data.get("mode", "single"),
        "debateMode": session_data.get("debateMode"),
        "stopped": session_data.get("stopped", False)
    }


@app.get("/api/models")
async def list_models():
    """获取可用模型列表"""
    models = []

    if "gpt-4" in scaler.adapters:
        models.append({
            "id": "gpt-4",
            "name": "GPT-4",
            "provider": "OpenAI",
            "available": True
        })

    if "claude-3-opus" in scaler.adapters:
        models.append({
            "id": "claude-3-opus",
            "name": "Claude 3 Opus",
            "provider": "Anthropic",
            "available": True
        })

    if "gemini-3-flash-preview" in scaler.adapters:
        models.append({
            "id": "gemini-3-flash-preview",
            "name": "Gemini 3 Flash",
            "provider": "Google",
            "available": True
        })

    if "glm-4" in scaler.adapters:
        models.append({
            "id": "glm-4",
            "name": "GLM-4",
            "provider": "智谱AI",
            "available": True
        })

    if "MiniMax-M2.5-highspeed" in scaler.adapters:
        models.append({
            "id": "MiniMax-M2.5-highspeed",
            "name": "MiniMax M2.5",
            "provider": "MiniMax",
            "available": True
        })

    if "kimi-k2-thinking" in scaler.adapters:
        models.append({
            "id": "kimi-k2-thinking",
            "name": "Kimi K2 Thinking",
            "provider": "Kimi",
            "available": True
        })

    return {"models": models}


@app.get("/api/health")
async def health_check():
    """系统健康检查"""
    health_checker = HealthChecker()
    results = {}

    for model_id, adapter in scaler.adapters.items():
        status = await health_checker.check_adapter(adapter)
        results[model_id] = status

    return {
        "status": "healthy",
        "models": results
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host=os.getenv("HOST", "0.0.0.0"),
        port=int(os.getenv("PORT", 8000)),
        reload=True
    )

