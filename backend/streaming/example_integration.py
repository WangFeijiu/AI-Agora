"""
完整集成示例

演示如何将 SSEStream、StreamMux 和 StreamResume 集成到 FastAPI 应用中。
"""

import asyncio
from typing import AsyncGenerator, Dict, Any
from fastapi import FastAPI, Request, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from backend.streaming import SSEStream, StreamMux, StreamResume, SSEMessage


# 创建 FastAPI 应用
app = FastAPI(title="AI Debate Streaming API")

# 配置 CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 全局服务实例
sse_stream = SSEStream(heartbeat_interval=30, enable_cors=True)
resume_service = StreamResume()

# 会话管理
active_sessions: Dict[str, StreamMux] = {}


@app.on_event("startup")
async def startup_event():
    """应用启动时初始化"""
    resume_service.start()
    print("✅ StreamResume service started")


@app.on_event("shutdown")
async def shutdown_event():
    """应用关闭时清理"""
    await resume_service.stop()
    print("✅ StreamResume service stopped")


# ============================================================================
# 模拟模型生成器（实际应用中应该调用真实的模型 API）
# ============================================================================

async def simulate_model_stream(
    model_id: str,
    prompt: str,
    delay: float = 0.1
) -> AsyncGenerator[Dict[str, Any], None]:
    """
    模拟模型流式输出

    Args:
        model_id: 模型 ID
        prompt: 用户提示
        delay: 每个 token 的延迟（秒）

    Yields:
        数据字典
    """
    tokens = [
        "这是", "一个", "模拟", "的", "流式", "输出", "示例", "。",
        "模型", "ID", "是", model_id, "。"
    ]

    for i, token in enumerate(tokens):
        yield {
            "modelId": model_id,
            "chunk": token,
            "tokenCount": i + 1,
            "isComplete": i == len(tokens) - 1
        }
        await asyncio.sleep(delay)


# ============================================================================
# API 端点
# ============================================================================

@app.post("/api/session")
async def create_session(
    question: str,
    model_ids: list[str],
    mode: str = "multi"
):
    """
    创建新会话

    Args:
        question: 用户问题
        model_ids: 模型 ID 列表
        mode: 模式（single / multi）

    Returns:
        会话信息
    """
    import uuid

    session_id = str(uuid.uuid4())

    # 创建多路复用器
    mux = StreamMux(session_id=session_id)

    # 添加模型流源
    for model_id in model_ids:
        generator = simulate_model_stream(model_id, question)
        mux.add_source(model_id, generator)

    # 保存会话
    active_sessions[session_id] = mux

    return {
        "sessionId": session_id,
        "sseUrl": f"/api/stream/{session_id}",
        "modelIds": model_ids,
        "mode": mode
    }


@app.get("/api/stream/{session_id}")
async def stream_endpoint(session_id: str, request: Request):
    """
    SSE 流式端点

    Args:
        session_id: 会话 ID
        request: FastAPI Request 对象

    Returns:
        StreamingResponse
    """
    # 检查会话是否存在
    if session_id not in active_sessions:
        raise HTTPException(status_code=404, detail="Session not found")

    mux = active_sessions[session_id]

    # 提取 Last-Event-ID（用于断点续传）
    last_event_id = request.headers.get("Last-Event-ID")

    # 创建消息生成器
    async def message_generator() -> AsyncGenerator[SSEMessage, None]:
        """生成 SSE 消息"""

        # 如果提供了 last_event_id，先推送缓存的消息
        if last_event_id:
            cached_messages = resume_service.cache.get_after(
                session_id, last_event_id
            )
            for message in cached_messages:
                yield message

        # 继续推送新消息
        async for message in mux.multiplex():
            # 记录消息到缓存
            resume_service.record_message(session_id, message)
            yield message

    # 创建 SSE 响应
    return sse_stream.create_response(
        session_id=session_id,
        message_generator=message_generator(),
        request=request
    )


@app.post("/api/session/{session_id}/expand")
async def expand_session(session_id: str, model_ids: list[str]):
    """
    动态扩容模型

    Args:
        session_id: 会话 ID
        model_ids: 新增的模型 ID 列表

    Returns:
        扩容结果
    """
    if session_id not in active_sessions:
        raise HTTPException(status_code=404, detail="Session not found")

    mux = active_sessions[session_id]

    # 添加新的模型流源
    for model_id in model_ids:
        generator = simulate_model_stream(model_id, "继续之前的讨论")
        mux.add_source(model_id, generator)

    return {
        "sessionId": session_id,
        "addedModels": model_ids,
        "activeModels": mux.get_active_sources()
    }


@app.post("/api/session/{session_id}/stop")
async def stop_session(session_id: str):
    """
    停止会话

    Args:
        session_id: 会话 ID

    Returns:
        停止结果
    """
    if session_id not in active_sessions:
        raise HTTPException(status_code=404, detail="Session not found")

    mux = active_sessions[session_id]
    await mux.stop()

    # 停止 SSE 流
    sse_stream.stop_stream(session_id)

    # 清理会话
    active_sessions.pop(session_id, None)

    return {
        "sessionId": session_id,
        "status": "stopped"
    }


@app.get("/api/session/{session_id}/status")
async def get_session_status(session_id: str):
    """
    获取会话状态

    Args:
        session_id: 会话 ID

    Returns:
        会话状态
    """
    if session_id not in active_sessions:
        raise HTTPException(status_code=404, detail="Session not found")

    mux = active_sessions[session_id]

    return {
        "sessionId": session_id,
        "activeModels": mux.get_active_sources(),
        "messageCount": mux.get_message_count(),
        "isActive": sse_stream.is_active(session_id),
        "lastMessageId": resume_service.get_last_message_id(session_id)
    }


@app.delete("/api/session/{session_id}")
async def delete_session(session_id: str):
    """
    删除会话

    Args:
        session_id: 会话 ID

    Returns:
        删除结果
    """
    if session_id in active_sessions:
        mux = active_sessions[session_id]
        await mux.stop()
        active_sessions.pop(session_id)

    # 清理缓存
    resume_service.cache.clear(session_id)

    return {
        "sessionId": session_id,
        "status": "deleted"
    }


@app.get("/health")
async def health_check():
    """健康检查"""
    return {
        "status": "healthy",
        "activeSessions": len(active_sessions),
        "cacheSize": resume_service.cache.size()
    }


# ============================================================================
# 运行应用
# ============================================================================

if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        app,
        host="0.0.0.0",
        port=8000,
        log_level="info"
    )
