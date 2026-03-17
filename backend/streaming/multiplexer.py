"""
多路复用器（StreamMux）

将多个模型的独立流合并为单一 SSE 通道。

功能：
- 合并多个异步生成器
- 保证消息 ID 严格递增
- 支持动态添加/移除流
- 线程安全的消息队列
"""

import asyncio
from typing import AsyncGenerator, Dict, List, Optional, Any
from dataclasses import dataclass
from collections import defaultdict
import time

from .sse_stream import SSEMessage


@dataclass
class StreamSource:
    """流源定义"""
    model_id: str
    generator: AsyncGenerator[Dict[str, Any], None]
    active: bool = True


class StreamMux:
    """
    多路复用器

    将多个模型的流合并为单一 SSE 通道，确保：
    - 消息 ID 严格递增（msg-001, msg-002...）
    - 支持同时推送多个模型的数据块
    - 动态添加新的流源
    """

    def __init__(self, session_id: str):
        """
        初始化多路复用器

        Args:
            session_id: 会话 ID
        """
        self.session_id = session_id
        self._sources: Dict[str, StreamSource] = {}
        self._message_queue: asyncio.Queue = asyncio.Queue()
        self._message_counter = 0
        self._lock = asyncio.Lock()
        self._active = True

    def add_source(
        self,
        model_id: str,
        generator: AsyncGenerator[Dict[str, Any], None]
    ):
        """
        添加流源

        Args:
            model_id: 模型 ID
            generator: 数据生成器（产生原始数据字典）
        """
        source = StreamSource(
            model_id=model_id,
            generator=generator
        )
        self._sources[model_id] = source

        # 启动消费任务
        asyncio.create_task(self._consume_source(source))

    def remove_source(self, model_id: str):
        """
        移除流源

        Args:
            model_id: 模型 ID
        """
        if model_id in self._sources:
            self._sources[model_id].active = False
            del self._sources[model_id]

    async def _consume_source(self, source: StreamSource):
        """
        消费单个流源

        Args:
            source: 流源对象
        """
        try:
            async for data in source.generator:
                if not source.active or not self._active:
                    break

                # 将数据放入队列
                await self._message_queue.put((source.model_id, data))

        except Exception as e:
            # 发送错误消息
            error_data = {
                "modelId": source.model_id,
                "error": str(e),
                "recoverable": False
            }
            await self._message_queue.put((source.model_id, error_data))

        finally:
            # 标记流源为非活跃
            source.active = False

    async def multiplex(self) -> AsyncGenerator[SSEMessage, None]:
        """
        多路复用生成器

        Yields:
            SSEMessage 对象
        """
        while self._active or not self._message_queue.empty():
            try:
                # 等待消息（带超时）
                model_id, data = await asyncio.wait_for(
                    self._message_queue.get(),
                    timeout=1.0
                )

                # 生成消息 ID
                async with self._lock:
                    self._message_counter += 1
                    message_id = f"msg-{self._message_counter:03d}"

                # 确定事件类型
                event_type = self._determine_event_type(data)

                # 创建 SSE 消息
                message = SSEMessage(
                    event=event_type,
                    id=message_id,
                    data=data
                )

                yield message

                # 检查是否所有流源都已完成
                if self._all_sources_completed():
                    break

            except asyncio.TimeoutError:
                # 超时，检查是否所有流源都已完成
                if self._all_sources_completed():
                    break
                continue

    def _determine_event_type(self, data: Dict[str, Any]) -> str:
        """
        根据数据内容确定事件类型

        Args:
            data: 数据字典

        Returns:
            事件类型字符串
        """
        # 检查是否是错误消息
        if "error" in data:
            return "model:stream:error"

        # 检查是否是完成消息
        if data.get("isComplete", False):
            return "model:stream:end"

        # 检查是否是开始消息
        if "chunk" in data and data.get("tokenCount", 0) == 1:
            return "model:stream:start"

        # 检查是否是状态变更
        if "from" in data and "to" in data:
            return "state:change"

        # 默认为数据块
        return "model:stream:chunk"

    def _all_sources_completed(self) -> bool:
        """
        检查是否所有流源都已完成

        Returns:
            是否所有流源都已完成
        """
        if not self._sources:
            return True

        return all(not source.active for source in self._sources.values())

    async def stop(self):
        """停止多路复用器"""
        self._active = False

        # 停止所有流源
        for source in self._sources.values():
            source.active = False

    def get_active_sources(self) -> List[str]:
        """
        获取活跃的流源列表

        Returns:
            活跃的模型 ID 列表
        """
        return [
            model_id
            for model_id, source in self._sources.items()
            if source.active
        ]

    def get_message_count(self) -> int:
        """
        获取已发送的消息数量

        Returns:
            消息计数
        """
        return self._message_counter


# 使用示例
async def example_usage():
    """使用示例"""

    # 创建多路复用器
    mux = StreamMux(session_id="session-123")

    # 模拟 GPT-4 流
    async def gpt4_generator():
        for i in range(5):
            yield {
                "modelId": "gpt-4",
                "chunk": f"GPT-4 token {i}",
                "tokenCount": i + 1,
                "isComplete": i == 4
            }
            await asyncio.sleep(0.1)

    # 模拟 Claude 流
    async def claude_generator():
        for i in range(5):
            yield {
                "modelId": "claude-3",
                "chunk": f"Claude token {i}",
                "tokenCount": i + 1,
                "isComplete": i == 4
            }
            await asyncio.sleep(0.15)

    # 添加流源
    mux.add_source("gpt-4", gpt4_generator())
    mux.add_source("claude-3", claude_generator())

    # 消费合并后的流
    async for message in mux.multiplex():
        print(f"[{message.id}] {message.event}: {message.data}")

    print(f"Total messages: {mux.get_message_count()}")


if __name__ == "__main__":
    asyncio.run(example_usage())
