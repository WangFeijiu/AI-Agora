"""
汇总输入聚合器（SummaryAggregator）

负责收集所有模型的输出并构建完整的汇总输入上下文：
- 收集所有模型的首轮输出
- 收集所有辩论轮次的输出
- 构建完整的输入上下文供 Meta-Model 分析
"""

from typing import List, Dict, Any, Optional
from dataclasses import dataclass, field
from datetime import datetime
import logging

logger = logging.getLogger(__name__)


@dataclass
class ModelOutput:
    """模型输出记录"""
    model_id: str
    content: str
    token_count: int
    timestamp: float
    round_number: int  # 0 表示首轮，1+ 表示辩论轮次
    metadata: Dict[str, Any] = field(default_factory=dict)


@dataclass
class AggregatedInput:
    """聚合后的输入数据"""
    session_id: str
    original_question: str
    first_round_outputs: List[ModelOutput]
    debate_rounds: List[List[ModelOutput]]  # 每轮辩论的所有模型输出
    total_models: int
    total_rounds: int
    aggregated_at: float
    metadata: Dict[str, Any] = field(default_factory=dict)


class SummaryAggregator:
    """
    汇总输入聚合器

    收集并组织所有模型的输出，为 Meta-Model 汇总准备完整的输入上下文。
    支持多轮辩论的输出收集。
    """

    def __init__(self):
        """初始化聚合器"""
        # 存储结构: {session_id: {round_number: [ModelOutput, ...]}}
        self.outputs: Dict[str, Dict[int, List[ModelOutput]]] = {}
        # 存储原始问题
        self.questions: Dict[str, str] = {}

    def add_output(
        self,
        session_id: str,
        model_id: str,
        content: str,
        token_count: int,
        round_number: int = 0,
        timestamp: Optional[float] = None,
        metadata: Optional[Dict[str, Any]] = None
    ):
        """
        添加模型输出

        Args:
            session_id: 会话 ID
            model_id: 模型 ID
            content: 输出内容
            token_count: Token 数量
            round_number: 轮次编号（0=首轮，1+=辩论轮次）
            timestamp: 时间戳（可选，默认当前时间）
            metadata: 元数据（可选）
        """
        if session_id not in self.outputs:
            self.outputs[session_id] = {}

        if round_number not in self.outputs[session_id]:
            self.outputs[session_id][round_number] = []

        output = ModelOutput(
            model_id=model_id,
            content=content,
            token_count=token_count,
            timestamp=timestamp or datetime.now().timestamp(),
            round_number=round_number,
            metadata=metadata or {}
        )

        self.outputs[session_id][round_number].append(output)

        logger.info(
            f"Added output for model {model_id} in session {session_id}, "
            f"round {round_number}, {token_count} tokens"
        )

    def set_question(self, session_id: str, question: str):
        """
        设置会话的原始问题

        Args:
            session_id: 会话 ID
            question: 原始问题
        """
        self.questions[session_id] = question
        logger.info(f"Set question for session {session_id}")

    def get_question(self, session_id: str) -> Optional[str]:
        """
        获取会话的原始问题

        Args:
            session_id: 会话 ID

        Returns:
            原始问题，如果不存在返回 None
        """
        return self.questions.get(session_id)

    def aggregate(self, session_id: str) -> AggregatedInput:
        """
        聚合会话的所有输出

        Args:
            session_id: 会话 ID

        Returns:
            AggregatedInput: 聚合后的输入数据

        Raises:
            ValueError: 如果会话不存在或没有输出
        """
        if session_id not in self.outputs:
            raise ValueError(f"Session {session_id} not found")

        session_outputs = self.outputs[session_id]

        if not session_outputs:
            raise ValueError(f"No outputs found for session {session_id}")

        # 提取首轮输出（round_number = 0）
        first_round = session_outputs.get(0, [])

        if not first_round:
            raise ValueError(f"No first round outputs found for session {session_id}")

        # 提取辩论轮次（round_number >= 1）
        debate_rounds = []
        round_numbers = sorted([r for r in session_outputs.keys() if r > 0])

        for round_num in round_numbers:
            debate_rounds.append(session_outputs[round_num])

        # 统计信息
        total_models = len(set(
            output.model_id
            for round_outputs in session_outputs.values()
            for output in round_outputs
        ))

        total_rounds = len(session_outputs)

        # 获取原始问题
        original_question = self.questions.get(session_id, "")

        aggregated = AggregatedInput(
            session_id=session_id,
            original_question=original_question,
            first_round_outputs=first_round,
            debate_rounds=debate_rounds,
            total_models=total_models,
            total_rounds=total_rounds,
            aggregated_at=datetime.now().timestamp(),
            metadata={
                "total_outputs": sum(len(outputs) for outputs in session_outputs.values()),
                "total_tokens": sum(
                    output.token_count
                    for outputs in session_outputs.values()
                    for output in outputs
                )
            }
        )

        logger.info(
            f"Aggregated session {session_id}: "
            f"{total_models} models, {total_rounds} rounds, "
            f"{aggregated.metadata['total_outputs']} outputs"
        )

        return aggregated

    def get_round_outputs(
        self,
        session_id: str,
        round_number: int
    ) -> List[ModelOutput]:
        """
        获取指定轮次的所有输出

        Args:
            session_id: 会话 ID
            round_number: 轮次编号

        Returns:
            该轮次的所有模型输出
        """
        if session_id not in self.outputs:
            return []

        return self.outputs[session_id].get(round_number, [])

    def get_model_outputs(
        self,
        session_id: str,
        model_id: str
    ) -> List[ModelOutput]:
        """
        获取指定模型的所有输出（跨所有轮次）

        Args:
            session_id: 会话 ID
            model_id: 模型 ID

        Returns:
            该模型的所有输出
        """
        if session_id not in self.outputs:
            return []

        all_outputs = []
        for round_outputs in self.outputs[session_id].values():
            all_outputs.extend([
                output for output in round_outputs
                if output.model_id == model_id
            ])

        return sorted(all_outputs, key=lambda x: x.round_number)

    def get_statistics(self, session_id: str) -> Dict[str, Any]:
        """
        获取会话统计信息

        Args:
            session_id: 会话 ID

        Returns:
            统计信息字典
        """
        if session_id not in self.outputs:
            return {
                "total_rounds": 0,
                "total_models": 0,
                "total_outputs": 0,
                "total_tokens": 0,
                "models": []
            }

        session_outputs = self.outputs[session_id]

        all_model_ids = set(
            output.model_id
            for round_outputs in session_outputs.values()
            for output in round_outputs
        )

        total_outputs = sum(len(outputs) for outputs in session_outputs.values())
        total_tokens = sum(
            output.token_count
            for outputs in session_outputs.values()
            for output in outputs
        )

        return {
            "total_rounds": len(session_outputs),
            "total_models": len(all_model_ids),
            "total_outputs": total_outputs,
            "total_tokens": total_tokens,
            "models": list(all_model_ids),
            "rounds": {
                round_num: len(outputs)
                for round_num, outputs in session_outputs.items()
            }
        }

    def clear_session(self, session_id: str):
        """
        清除会话数据

        Args:
            session_id: 会话 ID
        """
        if session_id in self.outputs:
            del self.outputs[session_id]

        if session_id in self.questions:
            del self.questions[session_id]

        logger.info(f"Cleared session {session_id}")

    def has_session(self, session_id: str) -> bool:
        """
        检查会话是否存在

        Args:
            session_id: 会话 ID

        Returns:
            是否存在
        """
        return session_id in self.outputs
