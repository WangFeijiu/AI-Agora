"""
辩论模块的类型定义
"""
from dataclasses import dataclass, field
from typing import List, Optional
import uuid
from datetime import datetime


@dataclass
class Rebuttal:
    """
    单个反驳/辩论发言的数据结构
    """
    id: str = field(default_factory=lambda: str(uuid.uuid4()))
    model_id: str = ""  # 当前发言的模型ID
    target_model_id: Optional[str] = None  # 反驳的目标模型ID（可为空）
    content: str = ""  # 反驳内容
    quoted_text: Optional[str] = None  # 引用的原文片段
    timestamp: str = field(default_factory=lambda: datetime.now().isoformat())
    is_complete: bool = False  # 是否完成生成

    def to_dict(self):
        """转换为字典格式"""
        return {
            "id": self.id,
            "modelId": self.model_id,
            "targetModelId": self.target_model_id,
            "content": self.content,
            "quotedText": self.quoted_text,
            "timestamp": self.timestamp,
            "isComplete": self.is_complete
        }


@dataclass
class DebateRound:
    """
    单轮辩论的数据结构
    """
    round_number: int  # 辩论轮次（从1开始）
    rebuttals: List[Rebuttal] = field(default_factory=list)  # 本轮所有反驳
    timestamp: str = field(default_factory=lambda: datetime.now().isoformat())

    def to_dict(self):
        """转换为字典格式"""
        return {
            "roundNumber": self.round_number,
            "rebuttals": [r.to_dict() for r in self.rebuttals],
            "timestamp": self.timestamp
        }


@dataclass
class DebateRequest:
    """
    辩论请求的数据结构
    """
    mode: str = "sequential"  # 辩论模式：sequential（顺序）或 concurrent（并发）或 round_table（圆桌）
    max_rounds: int = 1  # 最大辩论轮次
    round_table_config: Optional['RoundTableConfig'] = None  # 圆桌辩论配置

    def __post_init__(self):
        """验证参数"""
        if self.mode not in ["sequential", "concurrent", "round_table"]:
            raise ValueError(f"Invalid debate mode: {self.mode}")
        if self.max_rounds < 1:
            raise ValueError(f"max_rounds must be >= 1, got {self.max_rounds}")


@dataclass
class RoundTableConfig:
    """
    圆桌辩论配置
    """
    model_id: str  # 执行圆桌的模型ID
    supporter_prompt: str = ""  # 支持者角色提示
    opponent_prompt: str = ""  # 反对者角色提示
    moderator_prompt: str = ""  # 主持人角色提示
