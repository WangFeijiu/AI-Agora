"""
人工干预处理器（InterruptHandler）

负责处理用户中断请求：
- 监听 USER_INTERRUPT 事件
- 立即终止当前流式输出
- 保存已完成的辩论轮次
"""

import asyncio
from typing import Dict, Optional, Callable, Any
from dataclasses import dataclass
from enum import Enum
import logging
import time

logger = logging.getLogger(__name__)


class InterruptSignal(str, Enum):
    """中断信号类型"""
    STOP_CURRENT = "stop_current"  # 停止当前流
    STOP_ALL = "stop_all"  # 停止所有流
    PAUSE = "pause"  # 暂停
    RESUME = "resume"  # 恢复


@dataclass
class InterruptEvent:
    """中断事件"""
    session_id: str
    signal: InterruptSignal
    timestamp: float
    reason: Optional[str] = None
    metadata: Optional[Dict[str, Any]] = None


@dataclass
class InterruptState:
    """中断状态"""
    session_id: str
    is_interrupted: bool
    signal: Optional[InterruptSignal]
    timestamp: Optional[float]
    saved_rounds: int  # 已保存的辩论轮次数


class InterruptHandler:
    """
    人工干预处理器

    功能：
    - 监听用户中断事件
    - 立即终止流式输出
    - 保存已完成的辩论轮次
    - 支持暂停/恢复
    """

    def __init__(self):
        """初始化中断处理器"""
        self._interrupt_flags: Dict[str, asyncio.Event] = {}
        self._interrupt_states: Dict[str, InterruptState] = {}
        self._callbacks: Dict[str, Callable] = {}
        self._lock = asyncio.Lock()

    def register_session(self, session_id: str):
        """
        注册会话

        Args:
            session_id: 会话 ID
        """
        if session_id not in self._interrupt_flags:
            self._interrupt_flags[session_id] = asyncio.Event()
            self._interrupt_states[session_id] = InterruptState(
                session_id=session_id,
                is_interrupted=False,
                signal=None,
                timestamp=None,
                saved_rounds=0
            )
            logger.info(f"Registered session {session_id}")

    def unregister_session(self, session_id: str):
        """
        注销会话

        Args:
            session_id: 会话 ID
        """
        if session_id in self._interrupt_flags:
            del self._interrupt_flags[session_id]
            del self._interrupt_states[session_id]
            if session_id in self._callbacks:
                del self._callbacks[session_id]
            logger.info(f"Unregistered session {session_id}")

    async def trigger_interrupt(
        self,
        session_id: str,
        signal: InterruptSignal = InterruptSignal.STOP_CURRENT,
        reason: Optional[str] = None
    ):
        """
        触发中断

        Args:
            session_id: 会话 ID
            signal: 中断信号类型
            reason: 中断原因（可选）
        """
        async with self._lock:
            if session_id not in self._interrupt_flags:
                logger.warning(f"Session {session_id} not registered")
                return

            # 设置中断标志
            self._interrupt_flags[session_id].set()

            # 更新中断状态
            state = self._interrupt_states[session_id]
            state.is_interrupted = True
            state.signal = signal
            state.timestamp = time.time()

            logger.info(
                f"Interrupt triggered for session {session_id}, "
                f"signal: {signal.value}, reason: {reason}"
            )

            # 调用回调函数
            if session_id in self._callbacks:
                callback = self._callbacks[session_id]
                try:
                    if asyncio.iscoroutinefunction(callback):
                        await callback(InterruptEvent(
                            session_id=session_id,
                            signal=signal,
                            timestamp=state.timestamp,
                            reason=reason
                        ))
                    else:
                        callback(InterruptEvent(
                            session_id=session_id,
                            signal=signal,
                            timestamp=state.timestamp,
                            reason=reason
                        ))
                except Exception as e:
                    logger.error(f"Error in interrupt callback: {e}")

    async def clear_interrupt(self, session_id: str):
        """
        清除中断标志

        Args:
            session_id: 会话 ID
        """
        async with self._lock:
            if session_id in self._interrupt_flags:
                self._interrupt_flags[session_id].clear()

                state = self._interrupt_states[session_id]
                state.is_interrupted = False
                state.signal = None

                logger.info(f"Interrupt cleared for session {session_id}")

    def is_interrupted(self, session_id: str) -> bool:
        """
        检查是否已中断

        Args:
            session_id: 会话 ID

        Returns:
            是否已中断
        """
        if session_id not in self._interrupt_states:
            return False

        return self._interrupt_states[session_id].is_interrupted

    async def wait_for_interrupt(self, session_id: str, timeout: Optional[float] = None):
        """
        等待中断信号

        Args:
            session_id: 会话 ID
            timeout: 超时时间（秒），None 表示无限等待

        Returns:
            是否收到中断信号
        """
        if session_id not in self._interrupt_flags:
            return False

        try:
            if timeout:
                await asyncio.wait_for(
                    self._interrupt_flags[session_id].wait(),
                    timeout=timeout
                )
            else:
                await self._interrupt_flags[session_id].wait()
            return True
        except asyncio.TimeoutError:
            return False

    def register_callback(
        self,
        session_id: str,
        callback: Callable[[InterruptEvent], Any]
    ):
        """
        注册中断回调函数

        Args:
            session_id: 会话 ID
            callback: 回调函数，接收 InterruptEvent 参数
        """
        self._callbacks[session_id] = callback
        logger.info(f"Registered callback for session {session_id}")

    def get_state(self, session_id: str) -> Optional[InterruptState]:
        """
        获取中断状态

        Args:
            session_id: 会话 ID

        Returns:
            中断状态对象
        """
        return self._interrupt_states.get(session_id)

    def save_round(self, session_id: str):
        """
        保存已完成的辩论轮次

        Args:
            session_id: 会话 ID
        """
        if session_id in self._interrupt_states:
            self._interrupt_states[session_id].saved_rounds += 1
            logger.info(
                f"Saved round for session {session_id}, "
                f"total: {self._interrupt_states[session_id].saved_rounds}"
            )

    async def check_interrupt_point(self, session_id: str) -> bool:
        """
        检查中断点（在流式输出循环中调用）

        Args:
            session_id: 会话 ID

        Returns:
            是否应该中断
        """
        if self.is_interrupted(session_id):
            logger.info(f"Interrupt detected at checkpoint for session {session_id}")
            return True
        return False


# 全局中断处理器实例
_global_interrupt_handler: Optional[InterruptHandler] = None


def get_interrupt_handler() -> InterruptHandler:
    """
    获取全局中断处理器实例

    Returns:
        InterruptHandler 实例
    """
    global _global_interrupt_handler
    if _global_interrupt_handler is None:
        _global_interrupt_handler = InterruptHandler()
    return _global_interrupt_handler
