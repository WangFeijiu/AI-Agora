"""
动态扩容控制器（DynamicScaler）
支持单模型→多模型热切换和上下文注入
"""
import asyncio
from typing import List, Dict, Any, Optional, AsyncIterator
from dataclasses import dataclass, field
import logging

from ..adapters.base import IModelAdapter, StreamChunk

logger = logging.getLogger(__name__)


@dataclass
class SessionContext:
    """会话上下文"""
    session_id: str
    question: str
    active_models: List[str] = field(default_factory=list)
    history: List[Dict[str, str]] = field(default_factory=list)
    model_outputs: Dict[str, str] = field(default_factory=dict)
    metadata: Dict[str, Any] = field(default_factory=dict)


class DynamicScaler:
    """
    动态扩容控制器
    支持运行时动态添加模型，并自动注入历史上下文
    """

    def __init__(self):
        self.sessions: Dict[str, SessionContext] = {}
        self.adapters: Dict[str, IModelAdapter] = {}

    def register_adapter(self, model_id: str, adapter: IModelAdapter):
        """
        注册模型适配器

        Args:
            model_id: 模型 ID
            adapter: 模型适配器
        """
        self.adapters[model_id] = adapter
        logger.info(f"Registered adapter for model: {model_id}")

    def create_session(
        self,
        session_id: str,
        question: str,
        initial_models: List[str]
    ) -> SessionContext:
        """
        创建会话

        Args:
            session_id: 会话 ID
            question: 用户问题
            initial_models: 初始模型列表

        Returns:
            SessionContext: 会话上下文
        """
        context = SessionContext(
            session_id=session_id,
            question=question,
            active_models=initial_models.copy()
        )
        self.sessions[session_id] = context
        logger.info(f"Created session {session_id} with models: {initial_models}")
        return context

    async def expand_models(
        self,
        session_id: str,
        new_model_ids: List[str],
        timeout: int = 5
    ) -> AsyncIterator[Dict[str, Any]]:
        """
        动态扩容模型（热切换）

        Args:
            session_id: 会话 ID
            new_model_ids: 新增模型 ID 列表
            timeout: 新模型启动超时时间（秒），默认 5 秒

        Yields:
            Dict: 扩容事件和新模型的流式输出
        """
        context = self.sessions.get(session_id)
        if not context:
            raise ValueError(f"Session {session_id} not found")

        # 验证模型数量限制（最多 10 个）
        total_models = len(context.active_models) + len(new_model_ids)
        if total_models > 10:
            yield {
                "event": "expand:error",
                "session_id": session_id,
                "error": {
                    "code": "EXPANSION_LIMIT_EXCEEDED",
                    "message": f"Cannot expand: total models would be {total_models}, max is 10"
                }
            }
            return

        # 过滤已存在的模型
        models_to_add = [mid for mid in new_model_ids if mid not in context.active_models]

        if not models_to_add:
            logger.warning(f"No new models to add for session {session_id}")
            yield {
                "event": "expand:warning",
                "session_id": session_id,
                "message": "All requested models are already active"
            }
            return

        # 验证新增模型可用性
        unavailable_models = []
        available_adapters = []

        for model_id in models_to_add:
            if model_id not in self.adapters:
                logger.error(f"Adapter for model {model_id} not registered")
                unavailable_models.append(model_id)
            else:
                adapter = self.adapters[model_id]
                # 执行健康检查
                try:
                    health = await asyncio.wait_for(adapter.health_check(), timeout=2.0)
                    if health.get("status") != "healthy":
                        unavailable_models.append(model_id)
                        logger.warning(f"Model {model_id} is not healthy: {health}")
                    else:
                        available_adapters.append((model_id, adapter))
                except Exception as e:
                    logger.error(f"Health check failed for {model_id}: {e}")
                    unavailable_models.append(model_id)

        # 如果有不可用的模型，发送警告
        if unavailable_models:
            yield {
                "event": "expand:warning",
                "session_id": session_id,
                "unavailable_models": unavailable_models,
                "message": f"Models {unavailable_models} are not available"
            }

        # 如果没有可用的模型，返回错误
        if not available_adapters:
            yield {
                "event": "expand:error",
                "session_id": session_id,
                "error": {
                    "code": "NO_AVAILABLE_MODELS",
                    "message": "None of the requested models are available"
                }
            }
            return

        # 发送扩容确认事件
        added_model_ids = [model_id for model_id, _ in available_adapters]
        yield {
            "event": "expand:confirm",
            "session_id": session_id,
            "added_models": added_model_ids,
            "total_models": len(context.active_models) + len(added_model_ids),
            "timestamp": asyncio.get_event_loop().time()
        }

        # 构建上下文注入数据（智能截取）
        injected_context = self._build_context(context, max_tokens=4000)

        # 更新活跃模型列表
        for model_id, _ in available_adapters:
            context.active_models.append(model_id)
            # 初始化输出缓冲区
            context.model_outputs[model_id] = ""

        # 使用调度器并发调用新模型
        from .scheduler import ConcurrentScheduler

        scheduler = ConcurrentScheduler(timeout=30)
        messages = [{"role": "user", "content": context.question}]

        # 提取适配器列表
        new_adapters = [adapter for _, adapter in available_adapters]

        # 记录扩容开始时间
        expansion_start = asyncio.get_event_loop().time()
        first_output_received = False

        async for event in scheduler.schedule_stream(new_adapters, messages, injected_context):
            # 检查首次输出时间（必须在 5 秒内）
            if not first_output_received and event.get("chunk"):
                elapsed = asyncio.get_event_loop().time() - expansion_start
                if elapsed > timeout:
                    logger.warning(
                        f"First output from expanded models took {elapsed:.2f}s (> {timeout}s)"
                    )
                first_output_received = True

            # 累积模型输出
            if event.get("chunk") and event.get("model_id"):
                model_id = event["model_id"]
                if model_id in context.model_outputs:
                    context.model_outputs[model_id] += event["chunk"]

            yield event

        logger.info(f"Expanded session {session_id} with models: {added_model_ids}")

    def _build_context(self, context: SessionContext, max_tokens: int = 4000) -> Dict[str, Any]:
        """
        构建上下文注入数据（智能截取，避免超过 Token 限制）

        Args:
            context: 会话上下文
            max_tokens: 最大 Token 数（默认 4000，为模型上下文窗口预留空间）

        Returns:
            Dict: 注入数据
        """
        # 将已有模型的输出转换为历史对话
        history = []

        # 添加原始问题（优先级最高，必须保留）
        question_content = context.question
        history.append({"role": "user", "content": question_content})

        # 添加已有模型的输出作为参考
        if context.model_outputs:
            # 智能截取：优先保留最近的输出
            reference_parts = []
            total_length = 0

            # 估算 Token 数（粗略估计：1 Token ≈ 1.5 字符）
            question_tokens = len(question_content) // 1.5
            available_tokens = max_tokens - question_tokens - 200  # 预留 200 Token 给系统提示

            # 按模型 ID 排序（保证一致性）
            sorted_outputs = sorted(context.model_outputs.items())

            for model_id, output in sorted_outputs:
                # 截取输出（保留前 N 个字符）
                truncated_output = self._truncate_text(output, int(available_tokens * 1.5))
                part = f"【{model_id}】：\n{truncated_output}\n\n"

                estimated_tokens = len(part) // 1.5
                if total_length + estimated_tokens > available_tokens:
                    # 超过限制，停止添加
                    logger.warning(
                        f"Context truncated: {len(context.model_outputs)} models, "
                        f"only {len(reference_parts)} included"
                    )
                    break

                reference_parts.append(part)
                total_length += estimated_tokens

            if reference_parts:
                reference_text = "以下是其他模型的回答，供参考：\n\n" + "".join(reference_parts)
                history.append({"role": "assistant", "content": reference_text})

        return {
            "history": history,
            "session_id": context.session_id,
            "metadata": context.metadata,
            "truncated": len(context.model_outputs) > len(history) - 1 if context.model_outputs else False
        }

    def _truncate_text(self, text: str, max_chars: int) -> str:
        """
        智能截取文本（保留关键信息）

        Args:
            text: 原始文本
            max_chars: 最大字符数

        Returns:
            str: 截取后的文本
        """
        if len(text) <= max_chars:
            return text

        # 截取前 80% 的内容，保留结尾部分
        front_chars = int(max_chars * 0.8)
        back_chars = max_chars - front_chars - 10  # 预留 "..." 和空格

        truncated = text[:front_chars] + "\n...\n" + text[-back_chars:]
        return truncated

    def update_model_output(self, session_id: str, model_id: str, output: str):
        """
        更新模型输出

        Args:
            session_id: 会话 ID
            model_id: 模型 ID
            output: 输出内容
        """
        context = self.sessions.get(session_id)
        if context:
            context.model_outputs[model_id] = output

    def get_session(self, session_id: str) -> Optional[SessionContext]:
        """
        获取会话上下文

        Args:
            session_id: 会话 ID

        Returns:
            SessionContext: 会话上下文
        """
        return self.sessions.get(session_id)

    def delete_session(self, session_id: str):
        """
        删除会话

        Args:
            session_id: 会话 ID
        """
        if session_id in self.sessions:
            del self.sessions[session_id]
            logger.info(f"Deleted session {session_id}")

    def get_active_models(self, session_id: str) -> List[str]:
        """
        获取会话的活跃模型列表

        Args:
            session_id: 会话 ID

        Returns:
            List[str]: 模型 ID 列表
        """
        context = self.sessions.get(session_id)
        return context.active_models if context else []