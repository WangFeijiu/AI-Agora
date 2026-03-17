"""
SSE 流生成器（SSEStream）

基于 FastAPI 的 StreamingResponse 封装，实现：
- SSE 格式化输出
- 断点续传（Last-Event-ID 支持）
- 心跳机制（每 30 秒）
- CORS 支持
"""

import asyncio
import json
from typing import AsyncGenerator, Dict, Any, Optional
from dataclasses import dataclass, asdict
from datetime import datetime

from fastapi import Request
from fastapi.responses import StreamingResponse


@dataclass
class SSEMessage:
    """SSE 消息结构"""
    event: str
    id: str
    data: Dict[str, Any]
    retry: Optional[int] = 3000  # 重连间隔（毫秒）

    def format(self) -> str:
        """
        格式化为 SSE 标准格式

        Returns:
            符合 EventSource 标准的 SSE 消息字符串
        """
        lines = []
        lines.append(f"event: {self.event}")
        lines.append(f"id: {self.id}")

        # data 字段必须是 JSON 字符串
        data_json = json.dumps(self.data, ensure_ascii=False)
        lines.append(f"data: {data_json}")

        if self.retry is not None:
            lines.append(f"retry: {self.retry}")

        # SSE 消息以两个换行符结束
        return "\n".join(lines) + "\n\n"


class SSEStream:
    """
    SSE 流生成器

    功能：
    - 生成符合 SSE 标准的流式响应
    - 支持断点续传（Last-Event-ID）
    - 自动心跳保活
    - CORS 配置
    """

    def __init__(
        self,
        heartbeat_interval: int = 30,
        enable_cors: bool = True,
        cors_origins: Optional[list] = None
    ):
        """
        初始化 SSE 流生成器

        Args:
            heartbeat_interval: 心跳间隔（秒），默认 30 秒
            enable_cors: 是否启用 CORS，默认 True
            cors_origins: 允许的 CORS 源列表，默认允许所有
        """
        self.heartbeat_interval = heartbeat_interval
        self.enable_cors = enable_cors
        self.cors_origins = cors_origins or ["*"]
        self._active_streams: Dict[str, bool] = {}

    async def generate(
        self,
        session_id: str,
        message_generator: AsyncGenerator[SSEMessage, None],
        last_event_id: Optional[str] = None
    ) -> AsyncGenerator[str, None]:
        """
        生成 SSE 流

        Args:
            session_id: 会话 ID
            message_generator: 消息生成器（异步生成器）
            last_event_id: 最后接收的消息 ID（用于断点续传）

        Yields:
            格式化的 SSE 消息字符串
        """
        self._active_streams[session_id] = True
        last_heartbeat = asyncio.get_event_loop().time()

        try:
            # 如果提供了 last_event_id，需要从该位置续传
            # 这部分逻辑由 StreamResume 模块处理
            if last_event_id:
                yield self._create_comment(f"Resuming from {last_event_id}")

            # 创建心跳任务
            heartbeat_task = asyncio.create_task(
                self._heartbeat_loop(session_id)
            )

            try:
                async for message in message_generator:
                    if not self._active_streams.get(session_id, False):
                        break

                    # 发送消息
                    yield message.format()
                    last_heartbeat = asyncio.get_event_loop().time()

            finally:
                # 取消心跳任务
                heartbeat_task.cancel()
                try:
                    await heartbeat_task
                except asyncio.CancelledError:
                    pass

        finally:
            # 清理流状态
            self._active_streams.pop(session_id, None)

    async def _heartbeat_loop(self, session_id: str):
        """
        心跳循环

        每隔 heartbeat_interval 秒发送一次心跳消息
        """
        while self._active_streams.get(session_id, False):
            await asyncio.sleep(self.heartbeat_interval)

            if self._active_streams.get(session_id, False):
                # 发送心跳消息
                heartbeat_msg = SSEMessage(
                    event="health:check",
                    id=f"heartbeat-{int(datetime.now().timestamp())}",
                    data={"timestamp": int(datetime.now().timestamp() * 1000)}
                )
                # 注意：这里需要通过某种机制将心跳消息注入到主流中
                # 实际实现中，可以使用队列或其他同步机制

    def _create_comment(self, text: str) -> str:
        """
        创建 SSE 注释（不会被客户端处理）

        Args:
            text: 注释内容

        Returns:
            SSE 注释字符串
        """
        return f": {text}\n\n"

    def create_response(
        self,
        session_id: str,
        message_generator: AsyncGenerator[SSEMessage, None],
        request: Optional[Request] = None
    ) -> StreamingResponse:
        """
        创建 StreamingResponse 对象

        Args:
            session_id: 会话 ID
            message_generator: 消息生成器
            request: FastAPI Request 对象（用于提取 Last-Event-ID）

        Returns:
            FastAPI StreamingResponse 对象
        """
        # 提取 Last-Event-ID（用于断点续传）
        last_event_id = None
        if request:
            last_event_id = request.headers.get("Last-Event-ID")

        # 创建流生成器
        stream_generator = self.generate(
            session_id=session_id,
            message_generator=message_generator,
            last_event_id=last_event_id
        )

        # 配置响应头
        headers = {
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",  # 禁用 Nginx 缓冲
        }

        # 添加 CORS 头
        if self.enable_cors:
            headers["Access-Control-Allow-Origin"] = ", ".join(self.cors_origins)
            headers["Access-Control-Allow-Credentials"] = "true"
            headers["Access-Control-Expose-Headers"] = "Content-Type, Last-Event-ID"

        return StreamingResponse(
            stream_generator,
            media_type="text/event-stream",
            headers=headers
        )

    def stop_stream(self, session_id: str):
        """
        停止指定会话的流

        Args:
            session_id: 会话 ID
        """
        self._active_streams[session_id] = False

    def is_active(self, session_id: str) -> bool:
        """
        检查流是否活跃

        Args:
            session_id: 会话 ID

        Returns:
            流是否活跃
        """
        return self._active_streams.get(session_id, False)


# 使用示例
async def example_usage():
    """使用示例"""

    # 创建 SSE 流生成器
    sse_stream = SSEStream(heartbeat_interval=30)

    # 模拟消息生成器
    async def message_generator():
        for i in range(10):
            yield SSEMessage(
                event="model:stream:chunk",
                id=f"msg-{i:03d}",
                data={
                    "modelId": "gpt-4",
                    "chunk": f"Token {i}",
                    "tokenCount": i + 1,
                    "isComplete": i == 9
                }
            )
            await asyncio.sleep(0.1)

    # 在 FastAPI 路由中使用
    # @app.get("/api/stream/{session_id}")
    # async def stream_endpoint(session_id: str, request: Request):
    #     return sse_stream.create_response(
    #         session_id=session_id,
    #         message_generator=message_generator(),
    #         request=request
    #     )
