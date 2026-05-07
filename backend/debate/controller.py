"""
辩论轮次控制器（DebateController）

负责管理辩论流程：
- 顺序流模式（Sequential Mode）：模型 A 先喷 B，B 再喷 A
- 并发流模式（Concurrent Mode）：所有模型同时输出反驳
- 支持多轮辩论（可配置轮数）
- 集成人工干预处理
"""

import asyncio
from typing import List, Dict, Any, Optional, AsyncIterator
from dataclasses import dataclass
from enum import Enum
import logging
import time

from ..adapters.base import IModelAdapter, StreamChunk
from ..core.scheduler import ConcurrentScheduler
from .context_builder import DebateContextBuilder
from .interrupt import InterruptHandler, InterruptSignal, get_interrupt_handler

logger = logging.getLogger(__name__)


class DebateMode(str, Enum):
    """辩论模式"""
    SEQUENTIAL = "sequential"  # 顺序流模式
    CONCURRENT = "concurrent"  # 并发流模式


@dataclass
class DebateConfig:
    """辩论配置"""
    mode: DebateMode
    max_rounds: int = 3  # 最大辩论轮数
    min_models: int = 2  # 最少模型数量
    timeout_per_round: int = 60  # 每轮超时时间（秒）
    enable_interrupt: bool = True  # 是否启用人工干预


@dataclass
class DebateRound:
    """辩论轮次记录"""
    round_number: int
    model_id: str
    content: str
    token_count: int
    start_time: float
    end_time: float
    metadata: Dict[str, Any]


@dataclass
class DebateSession:
    """辩论会话"""
    session_id: str
    original_question: str
    participating_models: List[str]
    config: DebateConfig
    rounds: List[DebateRound]
    start_time: float
    end_time: Optional[float] = None
    is_interrupted: bool = False
    interrupt_reason: Optional[str] = None


class DebateController:
    """
    辩论轮次控制器

    功能：
    - 管理辩论流程（顺序/并发）
    - 控制辩论轮次
    - 集成人工干预
    - 保存辩论历史
    """

    def __init__(
        self,
        scheduler: ConcurrentScheduler,
        context_builder: DebateContextBuilder,
        interrupt_handler: Optional[InterruptHandler] = None
    ):
        """
        初始化辩论控制器

        Args:
            scheduler: 并发调度器
            context_builder: 上下文构建器
            interrupt_handler: 中断处理器（可选，默认使用全局实例）
        """
        self.scheduler = scheduler
        self.context_builder = context_builder
        self.interrupt_handler = interrupt_handler or get_interrupt_handler()
        self.sessions: Dict[str, DebateSession] = {}

    async def start_debate(
        self,
        session_id: str,
        original_question: str,
        adapters: List[IModelAdapter],
        config: DebateConfig
    ) -> AsyncIterator[Dict[str, Any]]:
        """
        启动辩论

        Args:
            session_id: 会话 ID
            original_question: 原始问题
            adapters: 模型适配器列表
            config: 辩论配置

        Yields:
            Dict: 辩论事件
                {
                    "event": "debate:round:start" | "debate:round:end" | "model:stream:chunk",
                    "session_id": str,
                    "round": int,
                    "model_id": str,
                    "data": dict
                }

        Raises:
            ValueError: 如果模型数量不足
        """
        # 验证模型数量
        if len(adapters) < config.min_models:
            raise ValueError(
                f"至少需要 {config.min_models} 个模型才能进入辩论，"
                f"当前只有 {len(adapters)} 个"
            )

        # 创建辩论会话
        session = DebateSession(
            session_id=session_id,
            original_question=original_question,
            participating_models=[adapter.model_id for adapter in adapters],
            config=config,
            rounds=[],
            start_time=time.time()
        )
        self.sessions[session_id] = session

        # 注册中断处理
        if config.enable_interrupt:
            self.interrupt_handler.register_session(session_id)

        logger.info(
            f"Starting debate for session {session_id}, "
            f"mode: {config.mode.value}, max_rounds: {config.max_rounds}"
        )

        try:
            # 根据模式选择执行策略
            if config.mode == DebateMode.SEQUENTIAL:
                async for event in self._run_sequential_debate(
                    session_id, original_question, adapters, config
                ):
                    yield event
            else:  # CONCURRENT
                async for event in self._run_concurrent_debate(
                    session_id, original_question, adapters, config
                ):
                    yield event

        except Exception as e:
            logger.error(f"Debate error for session {session_id}: {e}")
            yield {
                "event": "debate:error",
                "session_id": session_id,
                "error": str(e)
            }

        finally:
            # 结束会话
            session.end_time = time.time()
            if config.enable_interrupt:
                self.interrupt_handler.unregister_session(session_id)

            logger.info(
                f"Debate ended for session {session_id}, "
                f"total rounds: {len(session.rounds)}"
            )

    async def _run_sequential_debate(
        self,
        session_id: str,
        original_question: str,
        adapters: List[IModelAdapter],
        config: DebateConfig
    ) -> AsyncIterator[Dict[str, Any]]:
        """
        运行顺序流辩论

        Args:
            session_id: 会话 ID
            original_question: 原始问题
            adapters: 模型适配器列表
            config: 辩论配置

        Yields:
            Dict: 辩论事件
        """
        session = self.sessions[session_id]

        for round_num in range(1, config.max_rounds + 1):
            # 检查中断
            if config.enable_interrupt and self.interrupt_handler.is_interrupted(session_id):
                session.is_interrupted = True
                state = self.interrupt_handler.get_state(session_id)
                session.interrupt_reason = f"User interrupted at round {round_num}"
                logger.info(f"Debate interrupted at round {round_num}")
                break

            # 发送轮次开始事件
            yield {
                "event": "debate:round:start",
                "session_id": session_id,
                "round": round_num,
                "mode": config.mode.value,
                "timestamp": time.time()
            }

            # 收集其他模型的输出（用于构建上下文）
            # 第 1 轮：使用首轮输出；后续轮：使用上一轮的反驳
            if round_num == 1:
                # 从会话历史获取首轮输出
                all_outputs = self.context_builder.get_session_outputs(session_id)
                logger.info(f"[DEBATE] Round 1: Retrieved {len(all_outputs)} outputs from context_builder")
                for output in all_outputs:
                    logger.info(f"[DEBATE]   - {output.model_id}: {len(output.content)} chars")
                other_models_outputs_map = {
                    output.model_id: output.content
                    for output in all_outputs
                }
            else:
                # 使用上一轮的反驳
                # 将 DebateRound 对象转换为字典格式
                previous_round_rebuttals = [
                    {
                        "modelId": r.model_id,
                        "content": r.content,
                        "targetModelId": None  # 可以后续添加目标模型逻辑
                    }
                    for r in session.rounds
                    if r.round_number == round_num - 1
                ]

            # 顺序执行每个模型
            for adapter in adapters:
                # 再次检查中断
                if config.enable_interrupt and await self.interrupt_handler.check_interrupt_point(session_id):
                    break

                # 构建辩论上下文
                if round_num == 1:
                    # 过滤掉当前模型的输出
                    other_outputs = {
                        mid: content
                        for mid, content in other_models_outputs_map.items()
                        if mid != adapter.model_id
                    }
                    context = self.context_builder.build_context(
                        session_id=session_id,
                        current_model_id=adapter.model_id,
                        round_number=round_num,
                        original_question=original_question,
                        other_models_outputs=other_outputs,
                        previous_rebuttals=None
                    )
                else:
                    context = self.context_builder.build_context(
                        session_id=session_id,
                        current_model_id=adapter.model_id,
                        round_number=round_num,
                        original_question=original_question,
                        other_models_outputs=None,
                        previous_rebuttals=previous_round_rebuttals
                    )

                # 准备消息
                messages = self._prepare_messages(context)

                # 流式生成
                round_content = ""
                round_tokens = 0
                start_time = time.time()

                try:
                    async for chunk in adapter.stream_generate(messages):
                        # 检查中断
                        if config.enable_interrupt and await self.interrupt_handler.check_interrupt_point(session_id):
                            break

                        round_content += chunk.chunk
                        round_tokens = chunk.token_count

                        # 发送流式数据块
                        yield {
                            "event": "model:stream:chunk",
                            "session_id": session_id,
                            "round": round_num,
                            "model_id": adapter.model_id,
                            "data": {
                                "chunk": chunk.chunk,
                                "token_count": chunk.token_count,
                                "is_complete": chunk.is_complete
                            },
                            "metadata": chunk.metadata
                        }

                        if chunk.is_complete:
                            break

                except Exception as e:
                    logger.error(f"Error in sequential debate for {adapter.model_id}: {e}")
                    yield {
                        "event": "model:stream:error",
                        "session_id": session_id,
                        "round": round_num,
                        "model_id": adapter.model_id,
                        "error": str(e)
                    }
                    continue

                # 保存轮次记录
                debate_round = DebateRound(
                    round_number=round_num,
                    model_id=adapter.model_id,
                    content=round_content,
                    token_count=round_tokens,
                    start_time=start_time,
                    end_time=time.time(),
                    metadata={"mode": "sequential"}
                )
                session.rounds.append(debate_round)

                # 更新上下文构建器
                self.context_builder.add_model_output(
                    session_id=session_id,
                    model_id=adapter.model_id,
                    content=round_content,
                    token_count=round_tokens,
                    timestamp=time.time()
                )

                # 保存轮次（用于中断恢复）
                if config.enable_interrupt:
                    self.interrupt_handler.save_round(session_id)

                # 发送模型完成事件
                yield {
                    "event": "debate:model:end",
                    "session_id": session_id,
                    "round": round_num,
                    "model_id": adapter.model_id,
                    "content": round_content,
                    "token_count": round_tokens,
                    "timestamp": time.time()
                }

            # 发送轮次结束事件
            yield {
                "event": "debate:round:end",
                "session_id": session_id,
                "round": round_num,
                "timestamp": time.time()
            }

    async def _run_concurrent_debate(
        self,
        session_id: str,
        original_question: str,
        adapters: List[IModelAdapter],
        config: DebateConfig
    ) -> AsyncIterator[Dict[str, Any]]:
        """
        运行并发流辩论

        Args:
            session_id: 会话 ID
            original_question: 原始问题
            adapters: 模型适配器列表
            config: 辩论配置

        Yields:
            Dict: 辩论事件
        """
        session = self.sessions[session_id]

        for round_num in range(1, config.max_rounds + 1):
            # 检查中断
            if config.enable_interrupt and self.interrupt_handler.is_interrupted(session_id):
                session.is_interrupted = True
                session.interrupt_reason = f"User interrupted at round {round_num}"
                logger.info(f"Debate interrupted at round {round_num}")
                break

            # 发送轮次开始事件
            yield {
                "event": "debate:round:start",
                "session_id": session_id,
                "round": round_num,
                "mode": config.mode.value,
                "timestamp": time.time()
            }

            # 收集其他模型的输出
            if round_num == 1:
                all_outputs = self.context_builder.get_session_outputs(session_id)
                other_models_outputs_map = {
                    output.model_id: output.content
                    for output in all_outputs
                }
            else:
                previous_round_rebuttals = [
                    {
                        "modelId": r.model_id,
                        "content": r.content,
                        "targetModelId": None
                    }
                    for r in session.rounds
                    if r.round_number == round_num - 1
                ]

            # 为每个模型构建上下文
            contexts = []
            for adapter in adapters:
                if round_num == 1:
                    other_outputs = {
                        mid: content
                        for mid, content in other_models_outputs_map.items()
                        if mid != adapter.model_id
                    }
                    context = self.context_builder.build_context(
                        session_id=session_id,
                        current_model_id=adapter.model_id,
                        round_number=round_num,
                        original_question=original_question,
                        other_models_outputs=other_outputs,
                        previous_rebuttals=None
                    )
                else:
                    context = self.context_builder.build_context(
                        session_id=session_id,
                        current_model_id=adapter.model_id,
                        round_number=round_num,
                        original_question=original_question,
                        other_models_outputs=None,
                        previous_rebuttals=previous_round_rebuttals
                    )
                contexts.append((adapter, context))

            # 并发执行所有模型
            round_contents: Dict[str, str] = {}
            round_tokens: Dict[str, int] = {}
            start_time = time.time()

            # 创建并发任务
            async def run_model(adapter: IModelAdapter, context: Dict[str, Any]):
                """运行单个模型"""
                messages = self._prepare_messages(context)
                content = ""
                tokens = 0

                try:
                    async for chunk in adapter.stream_generate(messages):
                        # 检查中断
                        if config.enable_interrupt and await self.interrupt_handler.check_interrupt_point(session_id):
                            break

                        content += chunk.chunk
                        tokens = chunk.token_count

                        # 发送流式数据块
                        await output_queue.put({
                            "event": "model:stream:chunk",
                            "session_id": session_id,
                            "round": round_num,
                            "model_id": adapter.model_id,
                            "data": {
                                "chunk": chunk.chunk,
                                "token_count": chunk.token_count,
                                "is_complete": chunk.is_complete
                            },
                            "metadata": chunk.metadata
                        })

                        if chunk.is_complete:
                            break

                except Exception as e:
                    logger.error(f"Error in concurrent debate for {adapter.model_id}: {e}")
                    await output_queue.put({
                        "event": "model:stream:error",
                        "session_id": session_id,
                        "round": round_num,
                        "model_id": adapter.model_id,
                        "error": str(e)
                    })

                round_contents[adapter.model_id] = content
                round_tokens[adapter.model_id] = tokens

            # 创建输出队列
            output_queue: asyncio.Queue = asyncio.Queue()

            # 启动所有任务
            tasks = [run_model(adapter, context) for adapter, context in contexts]
            all_tasks = asyncio.gather(*tasks, return_exceptions=True)

            # 异步输出结果
            completed_models = 0
            total_models = len(adapters)

            while completed_models < total_models:
                try:
                    event = await asyncio.wait_for(output_queue.get(), timeout=1.0)
                    yield event

                    if event.get("data", {}).get("is_complete"):
                        completed_models += 1

                except asyncio.TimeoutError:
                    if all_tasks.done():
                        break
                    continue

            # 等待所有任务完成
            await all_tasks

            # 发送每个模型的完成事件
            for adapter in adapters:
                if adapter.model_id in round_contents:
                    yield {
                        "event": "debate:model:end",
                        "session_id": session_id,
                        "round": round_num,
                        "model_id": adapter.model_id,
                        "content": round_contents[adapter.model_id],
                        "token_count": round_tokens.get(adapter.model_id, 0),
                        "timestamp": time.time()
                    }

            # 保存轮次记录
            for adapter in adapters:
                if adapter.model_id in round_contents:
                    debate_round = DebateRound(
                        round_number=round_num,
                        model_id=adapter.model_id,
                        content=round_contents[adapter.model_id],
                        token_count=round_tokens.get(adapter.model_id, 0),
                        start_time=start_time,
                        end_time=time.time(),
                        metadata={"mode": "concurrent"}
                    )
                    session.rounds.append(debate_round)

                    # 更新上下文构建器
                    self.context_builder.add_model_output(
                        session_id=session_id,
                        model_id=adapter.model_id,
                        content=round_contents[adapter.model_id],
                        token_count=round_tokens.get(adapter.model_id, 0),
                        timestamp=time.time()
                    )

            # 保存轮次
            if config.enable_interrupt:
                self.interrupt_handler.save_round(session_id)

            # 发送轮次结束事件
            yield {
                "event": "debate:round:end",
                "session_id": session_id,
                "round": round_num,
                "timestamp": time.time()
            }

    def _prepare_messages(self, context: Dict[str, Any]) -> List[Dict[str, str]]:
        """
        准备消息列表

        Args:
            context: 辩论上下文字典（包含 messages 键）

        Returns:
            消息列表
        """
        return context.get("messages", [])

    def get_session(self, session_id: str) -> Optional[DebateSession]:
        """
        获取辩论会话

        Args:
            session_id: 会话 ID

        Returns:
            辩论会话对象
        """
        return self.sessions.get(session_id)

    def get_session_statistics(self, session_id: str) -> Optional[Dict[str, Any]]:
        """
        获取会话统计信息

        Args:
            session_id: 会话 ID

        Returns:
            统计信息字典
        """
        session = self.get_session(session_id)
        if not session:
            return None

        total_tokens = sum(round.token_count for round in session.rounds)
        duration = (session.end_time or time.time()) - session.start_time

        return {
            "session_id": session_id,
            "total_rounds": len(session.rounds),
            "total_tokens": total_tokens,
            "duration": duration,
            "participating_models": session.participating_models,
            "is_interrupted": session.is_interrupted,
            "interrupt_reason": session.interrupt_reason,
            "mode": session.config.mode.value
        }
