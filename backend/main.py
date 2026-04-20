"""
AI 决策与辩论协作系统 - FastAPI 主应用
"""
import os
import sys
import time
import asyncio
from typing import Dict, List, Optional
from contextlib import asynccontextmanager
from dotenv import load_dotenv

# Windows 终端 UTF-8 编码修复
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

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
from backend.debate.context_builder import DebateContextBuilder
from backend.debate.controller import DebateConfig
from backend.summary import SummaryAggregator, StructuredParser
from backend.streaming import SSEStream, StreamMux
from backend.admin import SecretManager, HealthChecker
from backend.utils import sanitize_for_sse
from backend.types.debate import Rebuttal, DebateRound as DebateRoundType
import json

# 全局状态
sessions: Dict[str, dict] = {}
scaler: Optional[DynamicScaler] = None
secret_manager: Optional[SecretManager] = None
context_builder: Optional[DebateContextBuilder] = None
scheduler: Optional[ConcurrentScheduler] = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    """应用生命周期管理"""
    global scaler, secret_manager, context_builder, scheduler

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

    # 初始化辩论相关组件
    context_builder = DebateContextBuilder()
    scheduler = ConcurrentScheduler()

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
        scaler.register_adapter("glm-4-flash", GLMAdapter(ModelConfig(
            model_id="glm-4-flash",
            provider=ModelProvider.GLM,
            api_key=os.getenv("GLM_API_KEY"),
            api_endpoint="https://open.bigmodel.cn/api/paas/v4"
        )))
        print("已注册 GLM-4-Flash")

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

    if os.getenv("CLAUDE_OPUS_47_API_KEY"):
        # 代理使用 OpenAI 兼容格式
        scaler.register_adapter("claude-opus-4-6", OpenAIAdapter(ModelConfig(
            model_id="claude-opus-4-6",
            provider=ModelProvider.OPENAI,
            api_key=os.getenv("CLAUDE_OPUS_47_API_KEY"),
            api_endpoint="https://cc.580ai.net/v1"
        )))
        print("已注册 Claude Opus 4.6 (proxy)")

        scaler.register_adapter("claude-opus-4-6-thinking", OpenAIAdapter(ModelConfig(
            model_id="claude-opus-4-6-thinking",
            provider=ModelProvider.OPENAI,
            api_key=os.getenv("CLAUDE_OPUS_47_API_KEY"),
            api_endpoint="https://cc.580ai.net/v1"
        )))
        print("已注册 Claude Opus 4.6 Thinking (proxy)")

        scaler.register_adapter("claude-sonnet-4-6", OpenAIAdapter(ModelConfig(
            model_id="claude-sonnet-4-6",
            provider=ModelProvider.OPENAI,
            api_key=os.getenv("CLAUDE_OPUS_47_API_KEY"),
            api_endpoint="https://cc.580ai.net/v1"
        )))
        print("已注册 Claude Sonnet 4.6 (proxy)")

    if os.getenv("GPT_54_API_KEY"):
        scaler.register_adapter("gpt-5.4", OpenAIAdapter(ModelConfig(
            model_id="gpt-5.4",
            provider=ModelProvider.OPENAI,
            api_key=os.getenv("GPT_54_API_KEY"),
            api_endpoint="https://cc.580ai.net/v1"
        )))
        print("已注册 GPT-5.4 (proxy)")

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
allowed_origins = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"],
    max_age=3600,
)


# ========== Pydantic 模型 ==========
# Force reload v2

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

            # 并发调用所有模型（过滤掉不存在的模型）
            scheduler = ConcurrentScheduler()
            valid_models = [m for m in active_models if m in scaler.adapters]
            if not valid_models:
                raise Exception("没有可用的模型，请检查API配置")
            adapters = [scaler.adapters[model_id] for model_id in valid_models]

            async for event in scheduler.schedule_stream(adapters, messages):
                model_id = event.get("model_id")
                chunk = event.get("chunk")
                is_complete = event.get("is_complete", False)

                # 调试：打印每个事件
                if is_complete:
                    print(f"[DEBUG] Received is_complete event for {model_id}", flush=True)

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
                    # 如果有错误，发送错误事件给前端
                    if event.get("error"):
                        error_msg = event["error"]
                        print(f"[STREAM] [ERROR] Model {model_id} error: {error_msg}", flush=True)
                        error_data = sanitize_for_sse({
                            "modelId": model_id,
                            "error": error_msg
                        })
                        yield f"event: model:stream:error\ndata: {error_data}\n\n"

                    # 保存模型输出（full_output在metadata中）
                    print(f"\n{'='*60}", flush=True)
                    print(f"[STREAM] Complete event for {model_id}", flush=True)
                    print(f"[STREAM] Event keys: {list(event.keys())}", flush=True)
                    metadata = event.get("metadata", {})
                    print(f"[STREAM] Metadata keys: {list(metadata.keys())}", flush=True)
                    output = metadata.get("full_output", "")
                    print(f"[STREAM] Saving output for {model_id}, length: {len(output)} chars", flush=True)
                    if not output:
                        print(f"[STREAM] [WARNING] Empty output for {model_id}!", flush=True)
                        print(f"[STREAM] Full event: {event}", flush=True)
                    else:
                        print(f"[STREAM] [OK] Output preview: {output[:100]}...", flush=True)
                    print(f"{'='*60}\n", flush=True)
                    scaler.update_model_output(session_id, model_id, output)

            # 发送完成事件
            state_data = sanitize_for_sse({"from": "multi_gen", "to": "completed"})
            yield f"event: state:change\ndata: {state_data}\n\n"

        except Exception as e:
            import traceback
            traceback.print_exc()
            print(f"[ERROR] Stream error: {type(e).__name__}: {e}", flush=True)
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


@app.get("/api/session/{session_id}/debate")
async def start_debate(session_id: str, mode: str = "sequential"):
    """触发辩论 - 返回 SSE 流"""
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="Session not found")

    session_data = sessions[session_id]
    session = session_data["session"]

    # 验证至少有 2 个模型
    active_models = session.active_models

    if len(active_models) < 2:
        raise HTTPException(
            status_code=400,
            detail=f"至少需要 2 个模型才能进入辩论，当前只有 {len(active_models)} 个"
        )

    # 验证首轮输出是否存在

    if not session.model_outputs:
        raise HTTPException(
            status_code=400,
            detail="需要先生成首轮回答才能进入辩论"
        )

    # 将首轮输出添加到 context_builder
    import time
    print(f"\n{'#'*60}")
    print(f"[DEBATE] Adding first round outputs to context_builder")
    print(f"[DEBATE] Session ID: {session_id}")
    print(f"[DEBATE] session.model_outputs keys: {list(session.model_outputs.keys())}")
    for model_id, content in session.model_outputs.items():
        print(f"[DEBATE] Model: {model_id}")
        print(f"[DEBATE]   Content length: {len(content)} chars")
        print(f"[DEBATE]   Content preview: {content[:100]}...")
        context_builder.add_model_output(
            session_id=session_id,
            model_id=model_id,
            content=content,
            token_count=len(content.split()),  # 简单估算
            timestamp=time.time()
        )
    print(f"{'#'*60}\n")

    # 获取模型适配器（只获取有输出的模型）
    adapters = []
    valid_models = []
    for model_id in active_models:
        # 检查该模型是否有输出
        if model_id not in session.model_outputs or not session.model_outputs[model_id].strip():
            print(f"[DEBATE] Skipping {model_id}: no output available")
            continue

        if model_id in scaler.adapters:
            adapters.append(scaler.adapters[model_id])
            valid_models.append(model_id)
        else:
            raise HTTPException(
                status_code=400,
                detail=f"模型 {model_id} 不可用"
            )

    # 验证至少有2个有效模型
    if len(valid_models) < 2:
        raise HTTPException(
            status_code=400,
            detail=f"至少需要 2 个有输出的模型才能进入辩论，当前只有 {len(valid_models)} 个"
        )

    print(f"[DEBATE] Using {len(valid_models)} models for debate: {valid_models}")

    # 创建辩论控制器
    debate_controller = DebateController(
        scheduler=scheduler,
        context_builder=context_builder,
        interrupt_handler=None  # 暂不使用中断处理
    )

    # 创建辩论配置
    debate_mode = DebateMode.SEQUENTIAL if mode == "sequential" else DebateMode.CONCURRENT
    config = DebateConfig(
        mode=debate_mode,
        max_rounds=1,  # 默认 1 轮
        enable_interrupt=False  # 暂不启用
    )

    # 标记会话进入辩论模式
    sessions[session_id]["mode"] = "debate"
    sessions[session_id]["debateMode"] = mode
    sessions[session_id]["debateRounds"] = []

    import logging
    logger = logging.getLogger(__name__)
    logger.info(f"[DEBATE-MAIN] About to create generator for session {session_id}")

    async def debate_event_generator():
        """生成辩论 SSE 事件"""
        import logging
        logger = logging.getLogger(__name__)
        logger.info(f"[DEBATE] Generator started for session {session_id}")

        try:
            # 启动辩论
            logger.info(f"[DEBATE] Calling start_debate with {len(adapters)} adapters")
            event_count = 0
            async for event in debate_controller.start_debate(
                session_id=session_id,
                original_question=session_data["question"],
                adapters=adapters,
                config=config
            ):
                event_count += 1
                event_type = event.get("event")
                logger.info(f"[DEBATE] Event #{event_count}: {event_type}")


                # 转换事件格式以匹配前端期望
                if event_type == "debate:round:start":
                    sse_event = {
                        "event": "debate:round:start",
                        "data": {
                            "roundNumber": event.get("round"),
                            "timestamp": event.get("timestamp")
                        }
                    }
                    yield f"event: {sse_event['event']}\n"
                    yield f"data: {json.dumps(sse_event['data'])}\n\n"

                elif event_type == "model:stream:chunk":
                    # 为辩论阶段创建 Rebuttal ID
                    model_id = event.get("model_id")
                    round_num = event.get("round")
                    rebuttal_id = f"{session_id}-r{round_num}-{model_id}"

                    # 检查是否是新的反驳开始
                    if rebuttal_id not in session_data.get("active_rebuttals", set()):
                        if "active_rebuttals" not in session_data:
                            session_data["active_rebuttals"] = set()
                        session_data["active_rebuttals"].add(rebuttal_id)

                        # 发送 model:start 事件
                        start_event = {
                            "event": "debate:model:start",
                            "data": {
                                "rebuttalId": rebuttal_id,
                                "modelId": model_id,
                                "targetModelId": None,
                                "roundNumber": round_num,
                                "timestamp": event.get("timestamp", time.time())
                            }
                        }
                        yield f"event: {start_event['event']}\n"
                        yield f"data: {json.dumps(start_event['data'])}\n\n"

                    # 发送流式块事件
                    chunk_data = event.get("data", {})
                    chunk_event = {
                        "event": "debate:model:chunk",
                        "data": {
                            "rebuttalId": rebuttal_id,
                            "modelId": model_id,
                            "chunk": chunk_data.get("chunk", ""),
                            "timestamp": time.time()
                        }
                    }
                    yield f"event: {chunk_event['event']}\n"
                    yield f"data: {json.dumps(chunk_event['data'])}\n\n"

                    # 如果完成，发送 end 事件
                    if chunk_data.get("is_complete"):
                        # 收集完整内容（需要从 controller 的会话中获取）
                        debate_session = debate_controller.get_session(session_id)
                        if debate_session:
                            # 找到对应的轮次记录
                            for round_record in debate_session.rounds:
                                if round_record.model_id == model_id and round_record.round_number == round_num:
                                    end_event = {
                                        "event": "debate:model:end",
                                        "data": {
                                            "rebuttalId": rebuttal_id,
                                            "modelId": model_id,
                                            "content": round_record.content,
                                            "timestamp": time.time()
                                        }
                                    }
                                    yield f"event: {end_event['event']}\n"
                                    yield f"data: {json.dumps(end_event['data'])}\n\n"

                                    # 保存到会话
                                    rebuttal = Rebuttal(
                                        id=rebuttal_id,
                                        model_id=model_id,
                                        target_model_id=None,
                                        content=round_record.content,
                                        quoted_text=None,
                                        is_complete=True
                                    )

                                    # 添加到 debateRounds
                                    if "debateRounds" not in session_data:
                                        session_data["debateRounds"] = []

                                    # 查找或创建对应的轮次
                                    round_found = False
                                    for dr in session_data["debateRounds"]:
                                        if dr["roundNumber"] == round_num:
                                            dr["rebuttals"].append(rebuttal.to_dict())
                                            round_found = True
                                            break

                                    if not round_found:
                                        new_round = DebateRoundType(
                                            round_number=round_num,
                                            rebuttals=[rebuttal]
                                        )
                                        session_data["debateRounds"].append(new_round.to_dict())

                                    break

                        session_data["active_rebuttals"].discard(rebuttal_id)

                elif event_type == "debate:model:end":
                    # 处理从 controller 直接生成的 model:end 事件
                    model_id = event.get("model_id")
                    round_num = event.get("round")
                    rebuttal_id = f"{session_id}-r{round_num}-{model_id}"

                    end_event = {
                        "event": "debate:model:end",
                        "data": {
                            "rebuttalId": rebuttal_id,
                            "modelId": model_id,
                            "roundNumber": round_num,
                            "content": event.get("content", ""),
                            "timestamp": event.get("timestamp", time.time())
                        }
                    }
                    yield f"event: {end_event['event']}\n"
                    yield f"data: {json.dumps(end_event['data'])}\n\n"

                    logger.info(f"[DEBATE] Sent model:end event for {model_id}, content length: {len(event.get('content', ''))}")

                    # 保存到会话
                    rebuttal = Rebuttal(
                        id=rebuttal_id,
                        model_id=model_id,
                        target_model_id=None,
                        content=event.get("content", ""),
                        quoted_text=None,
                        is_complete=True
                    )

                    # 添加到 debateRounds
                    if "debateRounds" not in session_data:
                        session_data["debateRounds"] = []

                    # 查找或创建对应的轮次
                    round_found = False
                    for dr in session_data["debateRounds"]:
                        if dr["roundNumber"] == round_num:
                            dr["rebuttals"].append(rebuttal.to_dict())
                            round_found = True
                            break

                    if not round_found:
                        new_round = DebateRoundType(
                            round_number=round_num,
                            rebuttals=[rebuttal]
                        )
                        session_data["debateRounds"].append(new_round.to_dict())

                    # 从活跃列表中移除
                    session_data.get("active_rebuttals", set()).discard(rebuttal_id)

                elif event_type == "debate:round:end":
                    # 在轮次结束前，为所有还在活跃状态的 rebuttal 发送 model:end 事件
                    round_num = event.get("round")
                    debate_session = debate_controller.get_session(session_id)

                    logger.info(f"[DEBATE] Round end detected, round_num={round_num}")
                    logger.info(f"[DEBATE] debate_session={debate_session is not None}")
                    logger.info(f"[DEBATE] session_data has active_rebuttals={'active_rebuttals' in session_data}")
                    if debate_session:
                        logger.info(f"[DEBATE] debate_session.rounds count={len(debate_session.rounds)}")
                        for r in debate_session.rounds:
                            logger.info(f"[DEBATE]   Round: {r.round_number}, Model: {r.model_id}, Content length: {len(r.content)}")
                    if "active_rebuttals" in session_data:
                        logger.info(f"[DEBATE] active_rebuttals={session_data['active_rebuttals']}")

                    if debate_session and "active_rebuttals" in session_data:
                        for rebuttal_id in list(session_data["active_rebuttals"]):
                            # 从 rebuttal_id 中提取 model_id
                            parts = rebuttal_id.split("-r")
                            if len(parts) >= 2:
                                model_info = parts[1].split("-", 1)
                                if len(model_info) >= 2:
                                    model_id = model_info[1]

                                    # 查找对应的轮次记录
                                    for round_record in debate_session.rounds:
                                        if round_record.model_id == model_id and round_record.round_number == round_num:
                                            end_event = {
                                                "event": "debate:model:end",
                                                "data": {
                                                    "rebuttalId": rebuttal_id,
                                                    "modelId": model_id,
                                                    "roundNumber": round_num,
                                                    "content": round_record.content,
                                                    "timestamp": time.time()
                                                }
                                            }
                                            yield f"event: {end_event['event']}\n"
                                            yield f"data: {json.dumps(end_event['data'])}\n\n"

                                            # 保存到会话
                                            rebuttal = Rebuttal(
                                                id=rebuttal_id,
                                                model_id=model_id,
                                                target_model_id=None,
                                                content=round_record.content,
                                                quoted_text=None,
                                                is_complete=True
                                            )

                                            # 添加到 debateRounds
                                            if "debateRounds" not in session_data:
                                                session_data["debateRounds"] = []

                                            # 查找或创建对应的轮次
                                            round_found = False
                                            for dr in session_data["debateRounds"]:
                                                if dr["roundNumber"] == round_num:
                                                    dr["rebuttals"].append(rebuttal.to_dict())
                                                    round_found = True
                                                    break

                                            if not round_found:
                                                new_round = DebateRoundType(
                                                    round_number=round_num,
                                                    rebuttals=[rebuttal]
                                                )
                                                session_data["debateRounds"].append(new_round.to_dict())
                                            break

                        # 清空活跃 rebuttals
                        session_data["active_rebuttals"].clear()

                    # 发送轮次结束事件
                    round_end_event = {
                        "event": "debate:round:end",
                        "data": {
                            "roundNumber": round_num,
                            "timestamp": event.get("timestamp")
                        }
                    }
                    yield f"event: {round_end_event['event']}\n"
                    yield f"data: {json.dumps(round_end_event['data'])}\n\n"

                elif event_type == "model:stream:error":
                    error_event = {
                        "event": "debate:error",
                        "data": {
                            "error": event.get("error"),
                            "modelId": event.get("model_id"),
                            "timestamp": time.time()
                        }
                    }
                    yield f"event: {error_event['event']}\n"
                    yield f"data: {json.dumps(error_event['data'])}\n\n"

            # 发送完成事件
            complete_event = {
                "event": "debate:complete",
                "data": {
                    "totalRounds": config.max_rounds,
                    "timestamp": time.time()
                }
            }
            yield f"event: {complete_event['event']}\n"
            yield f"data: {json.dumps(complete_event['data'])}\n\n"

        except Exception as e:
            import traceback
            traceback.print_exc()
            error_event = {
                "event": "debate:error",
                "data": {
                    "error": str(e),
                    "timestamp": time.time()
                }
            }
            yield f"event: {error_event['event']}\n"
            yield f"data: {json.dumps(error_event['data'])}\n\n"

    return StreamingResponse(
        debate_event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no"
        }
    )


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


@app.get("/api/session/{session_id}/debate/status")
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


@app.post("/api/session/{session_id}/summary")
async def generate_summary(session_id: str):
    """生成决策建议 - 使用 MiniMax 模型"""
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="Session not found")

    session_data = sessions[session_id]
    session = session_data["session"]

    # 检查 MiniMax 是否可用
    minimax_model_id = "MiniMax-M2.5-highspeed"
    if minimax_model_id not in scaler.adapters:
        raise HTTPException(
            status_code=400,
            detail=f"MiniMax 模型未配置，请先配置 API Key"
        )

    # 收集所有模型的首轮输出
    if not session.model_outputs:
        raise HTTPException(
            status_code=400,
            detail="需要先生成首轮回答才能生成决策建议"
        )

    # 构建汇总 prompt
    question = session_data["question"]

    # 格式化所有模型的输出
    model_outputs_formatted = []
    for model_id, content in session.model_outputs.items():
        model_outputs_formatted.append(f"""
## {model_id} 的观点

{content}
""")

    # 如果有辩论内容，也包含进来
    debate_content = ""
    if "debateRounds" in session_data and len(session_data["debateRounds"]) > 0:
        debate_content = "\n\n# 辩论过程\n\n"
        for round_data in session_data["debateRounds"]:
            round_num = round_data.get("roundNumber", 1)
            debate_content += f"\n## 第 {round_num} 轮辩论\n\n"
            for rebuttal in round_data.get("rebuttals", []):
                model_id = rebuttal.get("modelId", "Unknown")
                content = rebuttal.get("content", "")
                debate_content += f"""
### {model_id} 的反驳

{content}
"""

    # 汇总 prompt
    summary_prompt = f"""你是一个客观、理性的决策分析助手。请基于以下多个 AI 模型的回答和辩论过程，生成一份结构化的决策建议报告。

# 原始问题

{question}

# 各模型的首次回答

{"".join(model_outputs_formatted)}
{debate_content}

# 你的任务

请生成一份结构化的决策建议报告，包含以下部分（使用 Markdown 格式，每个部分使用一级标题 #）：

# 综合总结

2-3句话的总结，对问题的总体概述和各模型观点的简要归纳。

# 共识点

- 列出所有模型都认同的观点（使用列表格式 - 或 *）
- 每个共识点用简洁的语言表述

# 冲突点

- 列出各模型之间存在分歧的观点
- 简要说明分歧的原因
- 如果有辩论过程，重点提及辩论中暴露的争议

# 决策建议

- 基于共识和冲突分析，给出具体的行动建议
- 建议应该具有可操作性
- 考虑不同场景下的优先级

请确保报告客观、中立、有洞察力。不要偏向任何特定模型的观点。
"""

    # 使用 MiniMax 生成汇总
    adapter = scaler.adapters[minimax_model_id]
    messages = [{"role": "user", "content": summary_prompt}]

    try:
        full_response = ""
        async for chunk in adapter.stream_generate(messages):
            full_response += chunk.chunk

        # 安全打印，避免 GBK 编码错误
        try:
            safe_response = full_response.encode('gbk', errors='replace').decode('gbk')
            print(f"\n[SUMMARY] Full response ({len(full_response)} chars):\n{safe_response[:500]}...\n", flush=True)
        except Exception:
            print(f"[SUMMARY] Response length: {len(full_response)} chars (encoding skipped)", flush=True)

        return {
            "sessionId": session_id,
            "summary": full_response,
            "modelId": minimax_model_id,
            "timestamp": time.time()
        }

    except Exception as e:
        import logging
        logging.getLogger(__name__).error(f"Summary generation error: {e}")
        raise HTTPException(
            status_code=500,
            detail=f"生成决策建议失败: {str(e)}"
        )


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

    if "glm-4-flash" in scaler.adapters:
        models.append({
            "id": "glm-4-flash",
            "name": "GLM-4-Flash",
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

    if "claude-opus-4-6" in scaler.adapters:
        models.append({
            "id": "claude-opus-4-6",
            "name": "Claude Opus 4.6",
            "provider": "Anthropic (proxy)",
            "available": True
        })

    if "claude-opus-4-6-thinking" in scaler.adapters:
        models.append({
            "id": "claude-opus-4-6-thinking",
            "name": "Claude Opus 4.6 Thinking",
            "provider": "Anthropic (proxy)",
            "available": True
        })

    if "claude-sonnet-4-6" in scaler.adapters:
        models.append({
            "id": "claude-sonnet-4-6",
            "name": "Claude Sonnet 4.6",
            "provider": "Anthropic (proxy)",
            "available": True
        })

    if "gpt-5.4" in scaler.adapters:
        models.append({
            "id": "gpt-5.4",
            "name": "GPT-5.4",
            "provider": "OpenAI (proxy)",
            "available": True
        })

    return {"models": models}


@app.get("/api/health")
async def health_check():
    """系统健康检查"""
    available_models = list(scaler.adapters.keys())
    return {
        "status": "healthy",
        "models": {model_id: "available" for model_id in available_models}
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host=os.getenv("HOST", "0.0.0.0"),
        port=int(os.getenv("PORT", 8000)),
        reload=True
    )

