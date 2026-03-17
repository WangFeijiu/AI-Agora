"""
系统状态枚举
定义了整个系统的所有可能状态
"""
from enum import Enum
from dataclasses import dataclass
from typing import Any, Dict, List


class SystemState(str, Enum):
    """系统状态枚举"""
    IDLE = "idle"  # 初始状态，等待用户输入
    SINGLE_GENERATING = "single_gen"  # 单模型生成中
    MULTI_GENERATING = "multi_gen"  # 多模型并发生成中
    DEBATING = "debating"  # 辩论阶段
    SUMMARIZING = "summarizing"  # Meta-Model 汇总中
    COMPLETED = "completed"  # 流程结束
    ERROR = "error"  # 错误状态


@dataclass
class StateTransition:
    """状态转换事件"""
    from_state: SystemState
    to_state: SystemState
    timestamp: int
    trigger: str  # 触发原因
    session_id: str


@dataclass
class StateSnapshot:
    """状态快照（用于断点恢复）"""
    session_id: str
    current_state: SystemState
    state_history: List[StateTransition]
    timestamp: int
    context: Dict[str, Any]  # 状态上下文数据
