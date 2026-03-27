"""
上下文构建器（DebateContextBuilder）

负责为辩论阶段构建上下文：
- 提取所有模型的首轮输出
- 注入辩论 Prompt（引导模型寻找对方漏洞）
- 构建辩论上下文（包含其他模型的观点）
"""

from typing import List, Dict, Any, Optional
from dataclasses import dataclass
import logging

logger = logging.getLogger(__name__)


@dataclass
class ModelOutput:
    """模型输出记录"""
    model_id: str
    content: str
    token_count: int
    timestamp: float
    metadata: Dict[str, Any]


@dataclass
class DebateContext:
    """辩论上下文"""
    session_id: str
    round_number: int
    current_model_id: str
    opponent_outputs: List[ModelOutput]
    debate_prompt: str
    original_question: str
    history: List[Dict[str, Any]]


class DebateContextBuilder:
    """
    上下文构建器

    为辩论阶段准备上下文，包括：
    - 提取首轮输出
    - 注入辩论 Prompt
    - 构建对手观点列表
    """

    # 默认辩论 Prompt 模板
    DEFAULT_DEBATE_PROMPT = """
你现在进入辩论阶段。请仔细阅读其他模型对同一问题的回答，并进行客观、理性的分析。

**你的任务：**
1. 识别其他模型回答中的逻辑漏洞、事实错误或不完整之处
2. 提出有建设性的反驳或补充观点
3. 如果你认为某个观点是正确的，也请明确指出并说明理由
4. 保持客观和专业，避免人身攻击

**原始问题：**
{original_question}

**其他模型的观点：**
{opponent_views}

**请基于以上信息，给出你的分析和反驳：**
"""

    def __init__(self, custom_prompt: Optional[str] = None):
        """
        初始化上下文构建器

        Args:
            custom_prompt: 自定义辩论 Prompt 模板（可选）
        """
        self.debate_prompt_template = custom_prompt or self.DEFAULT_DEBATE_PROMPT
        self.model_outputs: Dict[str, List[ModelOutput]] = {}

    def add_model_output(
        self,
        session_id: str,
        model_id: str,
        content: str,
        token_count: int,
        timestamp: float,
        metadata: Optional[Dict[str, Any]] = None
    ):
        """
        添加模型输出

        Args:
            session_id: 会话 ID
            model_id: 模型 ID
            content: 输出内容
            token_count: Token 数量
            timestamp: 时间戳
            metadata: 元数据
        """
        if session_id not in self.model_outputs:
            self.model_outputs[session_id] = []

        output = ModelOutput(
            model_id=model_id,
            content=content,
            token_count=token_count,
            timestamp=timestamp,
            metadata=metadata or {}
        )

        self.model_outputs[session_id].append(output)
        logger.info(f"Added output for model {model_id} in session {session_id}")

    def get_session_outputs(self, session_id: str) -> List[ModelOutput]:
        """
        获取会话的所有模型输出

        Args:
            session_id: 会话 ID

        Returns:
            模型输出列表
        """
        return self.model_outputs.get(session_id, [])

    def build_context(
        self,
        session_id: str,
        current_model_id: str,
        round_number: int,
        original_question: str,
        other_models_outputs: Optional[Dict[str, str]] = None,
        previous_rebuttals: Optional[List[Dict[str, Any]]] = None
    ) -> Dict[str, Any]:
        """
        构建辩论上下文，返回适合直接传给模型 API 的格式

        Args:
            session_id: 会话 ID
            current_model_id: 当前模型 ID
            round_number: 辩论轮次（从 1 开始）
            original_question: 原始问题
            other_models_outputs: 其他模型的输出（第 1 轮使用）Dict[model_id, content]
            previous_rebuttals: 上一轮的反驳列表（后续轮使用）

        Returns:
            Dict: 包含 messages 的字典，可直接传给模型适配器
                  {"messages": [{"role": "user", "content": "..."}]}

        Raises:
            ValueError: 如果参数不足或不合法
        """
        # 验证至少有其他模型的输出
        if round_number == 1:
            if not other_models_outputs or len(other_models_outputs) < 1:
                raise ValueError(
                    f"第 1 轮辩论至少需要 1 个其他模型的输出，当前有 {len(other_models_outputs or {})} 个"
                )
            # 第 1 轮：基于首轮输出
            opponent_views = self._format_first_round_views(other_models_outputs)
        else:
            if not previous_rebuttals or len(previous_rebuttals) < 1:
                raise ValueError(
                    f"第 {round_number} 轮辩论需要上一轮的反驳记录"
                )
            # 后续轮：基于上一轮的反驳
            opponent_views = self._format_rebuttal_views(previous_rebuttals, current_model_id)

        # 生成辩论 Prompt
        debate_prompt = self.debate_prompt_template.format(
            original_question=original_question,
            opponent_views=opponent_views
        )

        logger.info(
            f"Built debate context for model {current_model_id}, "
            f"round {round_number}"
        )

        # 返回适合模型 API 的格式
        return {
            "messages": [
                {
                    "role": "user",
                    "content": debate_prompt
                }
            ]
        }

    def _format_first_round_views(self, outputs: Dict[str, str]) -> str:
        """
        格式化第一轮辩论的其他模型观点

        Args:
            outputs: 其他模型的输出 Dict[model_id, content]

        Returns:
            格式化后的文本
        """
        print(f"\n[CONTEXT] Formatting first round views for {len(outputs)} models")
        for model_id, content in outputs.items():
            print(f"[CONTEXT]   Model: {model_id}")
            print(f"[CONTEXT]   Content length: {len(content)} chars")
            print(f"[CONTEXT]   Preview: {content[:100]}...")

        formatted_views = []

        for i, (model_id, content) in enumerate(outputs.items(), 1):
            view = f"""
### 模型 {i}: {model_id}
{content}

---
"""
            formatted_views.append(view)

        result = "\n".join(formatted_views)
        print(f"[CONTEXT] Formatted views total length: {len(result)} chars\n")
        return result

    def _format_rebuttal_views(
        self,
        rebuttals: List[Dict[str, Any]],
        current_model_id: str
    ) -> str:
        """
        格式化后续轮次的反驳观点

        Args:
            rebuttals: 上一轮的反驳列表
            current_model_id: 当前模型 ID（排除自己的反驳）

        Returns:
            格式化后的文本
        """
        formatted_views = []

        # 过滤掉当前模型自己的反驳
        other_rebuttals = [
            r for r in rebuttals
            if r.get("modelId") != current_model_id
        ]

        for i, rebuttal in enumerate(other_rebuttals, 1):
            model_id = rebuttal.get("modelId", "未知模型")
            content = rebuttal.get("content", "")
            target = rebuttal.get("targetModelId", "")

            target_info = f"（针对 {target}）" if target else ""

            view = f"""
### 反驳 {i}: {model_id} {target_info}
{content}

---
"""
            formatted_views.append(view)

        return "\n".join(formatted_views)

    def _format_opponent_views(self, outputs: List[ModelOutput]) -> str:
        """
        格式化对手观点

        Args:
            outputs: 对手输出列表

        Returns:
            格式化后的文本
        """
        formatted_views = []

        for i, output in enumerate(outputs, 1):
            view = f"""
### 模型 {i}: {output.model_id}
{output.content}

---
"""
            formatted_views.append(view)

        return "\n".join(formatted_views)

    def clear_session(self, session_id: str):
        """
        清除会话数据

        Args:
            session_id: 会话 ID
        """
        if session_id in self.model_outputs:
            del self.model_outputs[session_id]
            logger.info(f"Cleared session {session_id}")

    def get_statistics(self, session_id: str) -> Dict[str, Any]:
        """
        获取会话统计信息

        Args:
            session_id: 会话 ID

        Returns:
            统计信息字典
        """
        outputs = self.get_session_outputs(session_id)

        if not outputs:
            return {
                "total_models": 0,
                "total_tokens": 0,
                "average_tokens": 0,
                "models": []
            }

        total_tokens = sum(output.token_count for output in outputs)
        model_ids = [output.model_id for output in outputs]

        return {
            "total_models": len(outputs),
            "total_tokens": total_tokens,
            "average_tokens": total_tokens // len(outputs),
            "models": model_ids
        }
