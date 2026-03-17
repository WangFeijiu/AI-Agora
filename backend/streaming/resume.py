"""
流断点恢复机制（StreamResume）

实现：
- 消息缓存（最近 1000 条）
- 从指定消息 ID 继续推送
- 自动清理过期消息
"""

import asyncio
from typing import Dict, List, Optional, Deque, AsyncGenerator
from collections import deque
from dataclasses import dataclass, field
from datetime import datetime, timedelta
import threading

from .sse_stream import SSEMessage


@dataclass
class CachedMessage:
    """缓存的消息"""
    message: SSEMessage
    timestamp: datetime = field(default_factory=datetime.now)
    session_id: str = ""


class MessageCache:
    """
    消息缓存

    功能：
    - 缓存最近的消息（默认 1000 条）
    - 支持按消息 ID 查询
    - 自动清理过期消息
    - 线程安全
    """

    def __init__(
        self,
        max_size: int = 1000,
        ttl_seconds: int = 3600
    ):
        """
        初始化消息缓存

        Args:
            max_size: 最大缓存数量
            ttl_seconds: 消息过期时间（秒），默认 1 小时
        """
        self.max_size = max_size
        self.ttl = timedelta(seconds=ttl_seconds)

        # 使用 deque 实现 FIFO 缓存
        self._cache: Deque[CachedMessage] = deque(maxlen=max_size)

        # 消息 ID 到索引的映射（用于快速查找）
        self._id_index: Dict[str, int] = {}

        # 线程锁
        self._lock = threading.Lock()

    def add(self, session_id: str, message: SSEMessage):
        """
        添加消息到缓存

        Args:
            session_id: 会话 ID
            message: SSE 消息
        """
        with self._lock:
            cached_msg = CachedMessage(
                message=message,
                timestamp=datetime.now(),
                session_id=session_id
            )

            # 如果缓存已满，移除最旧的消息
            if len(self._cache) >= self.max_size:
                oldest = self._cache[0]
                self._id_index.pop(oldest.message.id, None)

            # 添加新消息
            self._cache.append(cached_msg)
            self._id_index[message.id] = len(self._cache) - 1

    def get_after(
        self,
        session_id: str,
        last_event_id: str
    ) -> List[SSEMessage]:
        """
        获取指定消息 ID 之后的所有消息

        Args:
            session_id: 会话 ID
            last_event_id: 最后接收的消息 ID

        Returns:
            消息列表
        """
        with self._lock:
            # 查找起始位置
            start_index = self._id_index.get(last_event_id)

            if start_index is None:
                # 未找到指定消息 ID，返回空列表
                return []

            # 收集该会话的后续消息
            messages = []
            for i in range(start_index + 1, len(self._cache)):
                cached_msg = self._cache[i]
                if cached_msg.session_id == session_id:
                    messages.append(cached_msg.message)

            return messages

    def get_all(self, session_id: str) -> List[SSEMessage]:
        """
        获取指定会话的所有缓存消息

        Args:
            session_id: 会话 ID

        Returns:
            消息列表
        """
        with self._lock:
            return [
                cached_msg.message
                for cached_msg in self._cache
                if cached_msg.session_id == session_id
            ]

    def cleanup_expired(self):
        """清理过期消息"""
        with self._lock:
            now = datetime.now()
            expired_count = 0

            # 从头部开始移除过期消息
            while self._cache:
                oldest = self._cache[0]
                if now - oldest.timestamp > self.ttl:
                    self._cache.popleft()
                    self._id_index.pop(oldest.message.id, None)
                    expired_count += 1
                else:
                    break

            # 重建索引
            if expired_count > 0:
                self._rebuild_index()

    def _rebuild_index(self):
        """重建消息 ID 索引"""
        self._id_index.clear()
        for i, cached_msg in enumerate(self._cache):
            self._id_index[cached_msg.message.id] = i

    def clear(self, session_id: Optional[str] = None):
        """
        清空缓存

        Args:
            session_id: 如果指定，仅清空该会话的消息；否则清空所有
        """
        with self._lock:
            if session_id is None:
                self._cache.clear()
                self._id_index.clear()
            else:
                # 移除指定会话的消息
                self._cache = deque(
                    (msg for msg in self._cache if msg.session_id != session_id),
                    maxlen=self.max_size
                )
                self._rebuild_index()

    def size(self) -> int:
        """
        获取缓存大小

        Returns:
            缓存的消息数量
        """
        return len(self._cache)


class StreamResume:
    """
    流断点恢复机制

    功能：
    - 管理消息缓存
    - 支持从指定消息 ID 继续推送
    - 自动清理过期消息
    """

    def __init__(
        self,
        cache: Optional[MessageCache] = None,
        cleanup_interval: int = 300
    ):
        """
        初始化流断点恢复

        Args:
            cache: 消息缓存实例（如果不提供则创建新实例）
            cleanup_interval: 清理间隔（秒），默认 5 分钟
        """
        self.cache = cache or MessageCache()
        self.cleanup_interval = cleanup_interval
        self._cleanup_task: Optional[asyncio.Task] = None

    async def start_cleanup_loop(self):
        """启动清理循环"""
        while True:
            await asyncio.sleep(self.cleanup_interval)
            self.cache.cleanup_expired()

    def start(self):
        """启动断点恢复服务"""
        self._cleanup_task = asyncio.create_task(self.start_cleanup_loop())

    async def stop(self):
        """停止断点恢复服务"""
        if self._cleanup_task:
            self._cleanup_task.cancel()
            try:
                await self._cleanup_task
            except asyncio.CancelledError:
                pass

    async def resume_stream(
        self,
        session_id: str,
        last_event_id: str,
        new_generator: Optional[AsyncGenerator] = None
    ) -> AsyncGenerator[SSEMessage, None]:
        """
        恢复流

        Args:
            session_id: 会话 ID
            last_event_id: 最后接收的消息 ID
            new_generator: 新的消息生成器（可选）

        Yields:
            SSE 消息
        """
        # 1. 先推送缓存的消息
        cached_messages = self.cache.get_after(session_id, last_event_id)

        for message in cached_messages:
            yield message

        # 2. 如果提供了新生成器，继续推送新消息
        if new_generator:
            async for message in new_generator:
                # 缓存新消息
                self.cache.add(session_id, message)
                yield message

    def record_message(self, session_id: str, message: SSEMessage):
        """
        记录消息到缓存

        Args:
            session_id: 会话 ID
            message: SSE 消息
        """
        self.cache.add(session_id, message)

    def get_last_message_id(self, session_id: str) -> Optional[str]:
        """
        获取指定会话的最后一条消息 ID

        Args:
            session_id: 会话 ID

        Returns:
            最后一条消息的 ID，如果没有则返回 None
        """
        messages = self.cache.get_all(session_id)
        if messages:
            return messages[-1].id
        return None


# 使用示例
async def example_usage():
    """使用示例"""

    # 创建断点恢复服务
    resume_service = StreamResume()
    resume_service.start()

    session_id = "session-123"

    # 模拟记录消息
    for i in range(10):
        message = SSEMessage(
            event="model:stream:chunk",
            id=f"msg-{i:03d}",
            data={
                "modelId": "gpt-4",
                "chunk": f"Token {i}",
                "tokenCount": i + 1,
                "isComplete": i == 9
            }
        )
        resume_service.record_message(session_id, message)

    # 模拟断点续传（从 msg-005 继续）
    print("=== 断点续传：从 msg-005 继续 ===")
    async for message in resume_service.resume_stream(
        session_id=session_id,
        last_event_id="msg-005"
    ):
        print(f"[{message.id}] {message.data['chunk']}")

    # 停止服务
    await resume_service.stop()


if __name__ == "__main__":
    asyncio.run(example_usage())
