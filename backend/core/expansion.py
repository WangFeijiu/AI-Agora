"""
扩容事件处理器（ExpansionEventHandler）
负责监听和处理动态扩容请求事件
"""
import asyncio
from typing import Dict, Any, Optional, Callable, AsyncIterator
from dataclasses import dataclass, field
from enum import Enum
import logging
from datetime import datetime

from .scaler import DynamicScaler

logger = logging.getLogger(__name__)


class ExpansionEventType(str, Enum):
    """扩容事件类型"""
    EXPAND_REQUEST = "expand:request"
    EXPAND_CONFIRM = "expand:confirm"
    EXPAND_ERROR = "expand:error"
    EXPAND_WARNING = "expand:warning"
    EXPAND_COMPLETE = "expand:complete"


@dataclass
class ExpansionRequest:
    """扩容请求"""
    session_id: str
    new_model_ids: list[str]
    timestamp: float = field(default_factory=lambda: datetime.now().timestamp())
    metadata: Dict[str, Any] = field(default_factory=dict)


@dataclass
class ExpansionResult:
    """扩容结果"""
    session_id: str
    success: bool
    added_models: list[str]
    failed_models: list[str]
    total_models: int
    duration: float  # 扩容耗时（秒）
    error: Optional[str] = None


class ExpansionEventHandler:
    """
    扩容事件处理器

    功能：
    - 监听 EXPAND_REQUEST 事件
    - 验证新增模型可用性
    - 调用 DynamicScaler 执行扩容
    - 发送 EXPAND_CONFIRM 事件
    - 处理扩容失败和超时
    """

    def __init__(self, scaler: DynamicScaler):
        """
        初始化扩容事件处理器

        Args:
            scaler: 动态扩容控制器实例
        """
        self.scaler = scaler
        self._event_queue: asyncio.Queue = asyncio.Queue()
        self._handlers: Dict[str, list[Callable]] = {}
        self._running = False
        self._expansion_timeout = 5  # 新模型必须在 5 秒内开始输出

    def register_handler(self, event_type: ExpansionEventType, handler: Callable):
        """
        注册事件处理器

        Args:
            event_type: 事件类型
            handler: 处理函数（可以是同步或异步函数）
        """
        if event_type not in self._handlers:
            self._handlers[event_type] = []
        self._handlers[event_type].append(handler)
        logger.info(f"Registered handler for event: {event_type}")

    async def emit_event(self, event_type: ExpansionEventType, data: Dict[str, Any]):
        """
        发送事件

        Args:
            event_type: 事件类型
            data: 事件数据
        """
        event = {
            "type": event_type,
            "timestamp": datetime.now().timestamp(),
            "data": data
        }
        await self._event_queue.put(event)
        logger.debug(f"Emitted event: {event_type}")

    async def handle_expansion_request(
        self,
        request: ExpansionRequest
    ) -> AsyncIterator[Dict[str, Any]]:
        """
        处理扩容请求

        Args:
            request: 扩容请求

        Yields:
            Dict: 扩容事件流
        """
        start_time = asyncio.get_event_loop().time()
        added_models = []
        failed_models = []

        try:
            # 验证会话存在
            session = self.scaler.get_session(request.session_id)
            if not session:
                error_msg = f"Session {request.session_id} not found"
                logger.error(error_msg)
                yield {
                    "event": ExpansionEventType.EXPAND_ERROR,
                    "session_id": request.session_id,
                    "error": {
                        "code": "SESSION_NOT_FOUND",
                        "message": error_msg
                    }
                }
                return

            # 验证模型数量限制
            current_count = len(session.active_models)
            new_count = len(request.new_model_ids)
            total_count = current_count + new_count

            if total_count > 10:
                error_msg = f"Expansion would exceed limit: {total_count} > 10"
                logger.warning(error_msg)
                yield {
                    "event": ExpansionEventType.EXPAND_ERROR,
                    "session_id": request.session_id,
                    "error": {
                        "code": "EXPANSION_LIMIT_EXCEEDED",
                        "message": error_msg,
                        "current_models": current_count,
                        "requested_models": new_count,
                        "max_models": 10
                    }
                }
                return

            # 调用 DynamicScaler 执行扩容
            logger.info(
                f"Processing expansion request for session {request.session_id}: "
                f"adding {request.new_model_ids}"
            )

            async for event in self.scaler.expand_models(
                session_id=request.session_id,
                new_model_ids=request.new_model_ids,
                timeout=self._expansion_timeout
            ):
                # 转发扩容事件
                yield event

                # 记录成功和失败的模型
                if event.get("event") == "expand:confirm":
                    added_models = event.get("added_models", [])
                elif event.get("event") == "expand:warning":
                    failed_models.extend(event.get("unavailable_models", []))

            # 发送扩容完成事件
            duration = asyncio.get_event_loop().time() - start_time
            yield {
                "event": ExpansionEventType.EXPAND_COMPLETE,
                "session_id": request.session_id,
                "added_models": added_models,
                "failed_models": failed_models,
                "total_models": len(session.active_models),
                "duration": duration,
                "success": len(added_models) > 0
            }

            logger.info(
                f"Expansion completed for session {request.session_id}: "
                f"added {len(added_models)} models in {duration:.2f}s"
            )

        except Exception as e:
            duration = asyncio.get_event_loop().time() - start_time
            error_msg = f"Expansion failed: {str(e)}"
            logger.error(error_msg, exc_info=True)

            yield {
                "event": ExpansionEventType.EXPAND_ERROR,
                "session_id": request.session_id,
                "error": {
                    "code": "EXPANSION_FAILED",
                    "message": error_msg,
                    "details": str(e)
                },
                "duration": duration
            }

    async def start(self):
        """启动事件处理循环"""
        self._running = True
        logger.info("ExpansionEventHandler started")

        while self._running:
            try:
                # 等待事件
                event = await asyncio.wait_for(self._event_queue.get(), timeout=1.0)

                # 调用注册的处理器
                event_type = event.get("type")
                if event_type in self._handlers:
                    for handler in self._handlers[event_type]:
                        try:
                            if asyncio.iscoroutinefunction(handler):
                                await handler(event)
                            else:
                                handler(event)
                        except Exception as e:
                            logger.error(f"Handler error for {event_type}: {e}", exc_info=True)

            except asyncio.TimeoutError:
                continue
            except Exception as e:
                logger.error(f"Event loop error: {e}", exc_info=True)

    async def stop(self):
        """停止事件处理循环"""
        self._running = False
        logger.info("ExpansionEventHandler stopped")

    def validate_expansion_request(self, request: ExpansionRequest) -> tuple[bool, Optional[str]]:
        """
        验证扩容请求

        Args:
            request: 扩容请求

        Returns:
            tuple: (是否有效, 错误信息)
        """
        # 验证会话 ID
        if not request.session_id:
            return False, "Session ID is required"

        # 验证模型列表
        if not request.new_model_ids:
            return False, "At least one model ID is required"

        # 验证模型 ID 格式
        for model_id in request.new_model_ids:
            if not isinstance(model_id, str) or not model_id.strip():
                return False, f"Invalid model ID: {model_id}"

        # 验证会话存在
        session = self.scaler.get_session(request.session_id)
        if not session:
            return False, f"Session {request.session_id} not found"

        # 验证模型数量限制
        total_models = len(session.active_models) + len(request.new_model_ids)
        if total_models > 10:
            return False, f"Total models would be {total_models}, max is 10"

        return True, None

    def get_expansion_status(self, session_id: str) -> Dict[str, Any]:
        """
        获取扩容状态

        Args:
            session_id: 会话 ID

        Returns:
            Dict: 扩容状态信息
        """
        session = self.scaler.get_session(session_id)
        if not session:
            return {
                "session_id": session_id,
                "exists": False
            }

        return {
            "session_id": session_id,
            "exists": True,
            "active_models": session.active_models,
            "model_count": len(session.active_models),
            "can_expand": len(session.active_models) < 10,
            "max_additional_models": 10 - len(session.active_models)
        }
