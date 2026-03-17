"""
并发调度引擎（ConcurrentScheduler）
负责管理多个模型的并发调用、超时检测和重试机制
"""
import asyncio
from typing import List, Dict, Any, Optional, AsyncIterator
from dataclasses import dataclass
from enum import Enum
import time
import logging

from ..adapters.base import IModelAdapter, StreamChunk

logger = logging.getLogger(__name__)


class TaskStatus(str, Enum):
    """任务状态"""
    PENDING = "pending"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"
    TIMEOUT = "timeout"


@dataclass
class ScheduledTask:
    """调度任务"""
    task_id: str
    model_id: str
    adapter: IModelAdapter
    messages: List[Dict[str, str]]
    context: Optional[Dict[str, Any]] = None
    status: TaskStatus = TaskStatus.PENDING
    start_time: Optional[float] = None
    end_time: Optional[float] = None
    error: Optional[str] = None


class AsyncQueue:
    """异步任务队列"""

    def __init__(self, max_size: int = 100):
        self.queue: asyncio.Queue = asyncio.Queue(maxsize=max_size)
        self.tasks: Dict[str, ScheduledTask] = {}

    async def enqueue(self, task: ScheduledTask):
        """入队"""
        self.tasks[task.task_id] = task
        await self.queue.put(task)

    async def dequeue(self) -> ScheduledTask:
        """出队"""
        return await self.queue.get()

    def get_task(self, task_id: str) -> Optional[ScheduledTask]:
        """获取任务"""
        return self.tasks.get(task_id)

    def is_empty(self) -> bool:
        """队列是否为空"""
        return self.queue.empty()


class ConcurrentScheduler:
    """
    并发调度引擎
    支持多模型并发调用、超时检测、重试机制
    """

    def __init__(self, timeout: int = 30, max_concurrent: int = 10):
        """
        初始化调度器

        Args:
            timeout: 超时时间（秒），硬编码为 30 秒
            max_concurrent: 最大并发数
        """
        self.timeout = timeout
        self.max_concurrent = max_concurrent
        self.queue = AsyncQueue()
        self.running_tasks: Dict[str, asyncio.Task] = {}

    async def schedule_stream(
        self,
        adapters: List[IModelAdapter],
        messages: List[Dict[str, str]],
        context: Optional[Dict[str, Any]] = None
    ) -> AsyncIterator[Dict[str, Any]]:
        """
        调度多个模型并发流式输出

        Args:
            adapters: 模型适配器列表
            messages: 对话消息
            context: 上下文信息

        Yields:
            Dict: 流式输出事件
                {
                    "model_id": str,
                    "chunk": str,
                    "token_count": int,
                    "is_complete": bool,
                    "metadata": dict
                }
        """
        # 创建任务队列
        tasks = []
        for adapter in adapters:
            task = ScheduledTask(
                task_id=f"{adapter.model_id}_{int(time.time() * 1000)}",
                model_id=adapter.model_id,
                adapter=adapter,
                messages=messages,
                context=context
            )
            tasks.append(task)

        # 并发执行所有任务
        async for event in self._execute_concurrent_streams(tasks):
            yield event

    async def _execute_concurrent_streams(
        self,
        tasks: List[ScheduledTask]
    ) -> AsyncIterator[Dict[str, Any]]:
        """
        并发执行流式任务

        Args:
            tasks: 任务列表

        Yields:
            Dict: 流式输出事件
        """
        # 创建输出队列
        output_queue: asyncio.Queue = asyncio.Queue()

        # 为每个任务创建协程
        async def run_task(task: ScheduledTask):
            """运行单个任务"""
            task.status = TaskStatus.RUNNING
            task.start_time = time.time()

            try:
                # 使用 asyncio.wait_for 实现超时控制
                async for chunk in asyncio.wait_for(
                    task.adapter.stream_generate(task.messages, task.context),
                    timeout=self.timeout
                ):
                    await output_queue.put({
                        "model_id": chunk.model_id,
                        "chunk": chunk.chunk,
                        "token_count": chunk.token_count,
                        "is_complete": chunk.is_complete,
                        "metadata": chunk.metadata,
                        "task_id": task.task_id
                    })

                task.status = TaskStatus.COMPLETED
                task.end_time = time.time()

            except asyncio.TimeoutError:
                task.status = TaskStatus.TIMEOUT
                task.error = f"Task timeout after {self.timeout} seconds"
                logger.warning(f"Task {task.task_id} timeout")

                # 发送超时事件
                await output_queue.put({
                    "model_id": task.model_id,
                    "chunk": "",
                    "token_count": 0,
                    "is_complete": True,
                    "metadata": {"error": "timeout"},
                    "task_id": task.task_id,
                    "error": task.error
                })

            except Exception as e:
                task.status = TaskStatus.FAILED
                task.error = str(e)
                logger.error(f"Task {task.task_id} failed: {e}")

                # 发送错误事件
                await output_queue.put({
                    "model_id": task.model_id,
                    "chunk": "",
                    "token_count": 0,
                    "is_complete": True,
                    "metadata": {"error": str(e)},
                    "task_id": task.task_id,
                    "error": task.error
                })

        # 启动所有任务
        task_coroutines = [run_task(task) for task in tasks]
        all_tasks = asyncio.gather(*task_coroutines, return_exceptions=True)

        # 监控任务完成情况
        completed_count = 0
        total_tasks = len(tasks)

        # 异步生成输出
        while completed_count < total_tasks:
            try:
                # 等待输出，设置超时避免死锁
                event = await asyncio.wait_for(output_queue.get(), timeout=1.0)

                # 检查是否是完成事件
                if event.get("is_complete"):
                    completed_count += 1

                yield event

            except asyncio.TimeoutError:
                # 检查所有任务是否已完成
                if all_tasks.done():
                    break
                continue

        # 等待所有任务完成
        await all_tasks

    async def cancel_task(self, task_id: str):
        """
        取消任务

        Args:
            task_id: 任务 ID
        """
        if task_id in self.running_tasks:
            task = self.running_tasks[task_id]
            task.cancel()
            del self.running_tasks[task_id]
            logger.info(f"Task {task_id} cancelled")

    def get_task_status(self, task_id: str) -> Optional[Dict[str, Any]]:
        """
        获取任务状态

        Args:
            task_id: 任务 ID

        Returns:
            Dict: 任务状态信息
        """
        task = self.queue.get_task(task_id)
        if not task:
            return None

        return {
            "task_id": task.task_id,
            "model_id": task.model_id,
            "status": task.status.value,
            "start_time": task.start_time,
            "end_time": task.end_time,
            "duration": (task.end_time - task.start_time) if task.end_time and task.start_time else None,
            "error": task.error
        }
