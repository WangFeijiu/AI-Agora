"""
汇总 Prompt 注入器（SummaryPromptInjector）

负责构建 Meta-Model 的汇总 Prompt：
- 注入汇总 Prompt 模板
- 要求模型输出结构化内容（共识点、冲突点、风险提示、推荐方案）
- 支持自定义 Prompt 模板
"""

from typing import List, Dict, Any, Optional
from dataclasses import dataclass
import logging

from .aggregator import AggregatedInput, ModelOutput

logger = logging.getLogger(__name__)


@dataclass
class SummaryPrompt:
    """汇总 Prompt 数据"""
    session_id: str
    prompt: str
    original_question: str
    model_count: int
    round_count: int
    metadata: Dict[str, Any]


class SummaryPromptInjector:
    """
    汇总 Prompt 注入器

    构建 Meta-Model 的汇总 Prompt，要求输出结构化的分析报告。
    """

    # 默认汇总 Prompt 模板
    DEFAULT_SUMMARY_PROMPT = """
你是一个客观、理性的 Meta-Analyst，负责分析多个 AI 模型对同一问题的回答。

**原始问题：**
{original_question}

**参与模型：**
{model_list}

**首轮回答：**
{first_round_outputs}

{debate_section}

**你的任务：**
请对以上所有模型的回答进行客观、全面的分析，并按照以下结构输出：

## 1. 共识点（Consensus）
列出所有模型都认同的观点、事实或结论。这些是经过多方验证的可靠信息。

## 2. 冲突点（Conflicts）
列出模型之间存在明显分歧的观点。对于每个冲突点：
- 说明哪些模型持什么观点
- 分析分歧的根本原因（事实理解不同？逻辑推理不同？价值判断不同？）
- 评估各方观点的合理性

## 3. 风险提示（Risks）
指出在这个问题上可能存在的风险、陷阱或需要注意的事项：
- 信息不完整或不确定的地方
- 可能的误导性结论
- 需要进一步验证的假设

## 4. 推荐方案（Recommendations）
基于以上分析，给出你的综合建议：
- 如果存在明确共识，推荐采纳共识方案
- 如果存在冲突，说明如何权衡或进一步调查
- 提供具体的行动建议

**输出要求：**
1. 必须严格按照上述四个部分输出
2. 使用 Markdown 格式
3. 保持客观中立，不偏袒任何模型
4. 对于冲突点，必须用 `**[冲突]**` 标记
5. 引用模型观点时，使用模型 ID 标识
"""

    # 辩论轮次模板
    DEBATE_SECTION_TEMPLATE = """
**辩论轮次：**
{debate_rounds}
"""

    def __init__(self, custom_template: Optional[str] = None):
        """
        初始化 Prompt 注入器

        Args:
            custom_template: 自定义 Prompt 模板（可选）
        """
        self.template = custom_template or self.DEFAULT_SUMMARY_PROMPT

    def inject(self, aggregated_input: AggregatedInput) -> SummaryPrompt:
        """
        注入汇总 Prompt

        Args:
            aggregated_input: 聚合后的输入数据

        Returns:
            SummaryPrompt: 构建好的汇总 Prompt

        Raises:
            ValueError: 如果输入数据不完整
        """
        if not aggregated_input.first_round_outputs:
            raise ValueError("No first round outputs to summarize")

        # 构建模型列表
        model_list = self._format_model_list(aggregated_input)

        # 格式化首轮输出
        first_round_text = self._format_first_round(
            aggregated_input.first_round_outputs
        )

        # 格式化辩论轮次（如果有）
        debate_section = ""
        if aggregated_input.debate_rounds:
            debate_text = self._format_debate_rounds(
                aggregated_input.debate_rounds
            )
            debate_section = self.DEBATE_SECTION_TEMPLATE.format(
                debate_rounds=debate_text
            )

        # 生成完整 Prompt
        prompt = self.template.format(
            original_question=aggregated_input.original_question,
            model_list=model_list,
            first_round_outputs=first_round_text,
            debate_section=debate_section
        )

        summary_prompt = SummaryPrompt(
            session_id=aggregated_input.session_id,
            prompt=prompt,
            original_question=aggregated_input.original_question,
            model_count=aggregated_input.total_models,
            round_count=aggregated_input.total_rounds,
            metadata={
                "total_outputs": aggregated_input.metadata.get("total_outputs", 0),
                "total_tokens": aggregated_input.metadata.get("total_tokens", 0),
                "has_debate": len(aggregated_input.debate_rounds) > 0
            }
        )

        logger.info(
            f"Injected summary prompt for session {aggregated_input.session_id}, "
            f"{aggregated_input.total_models} models, "
            f"{aggregated_input.total_rounds} rounds"
        )

        return summary_prompt

    def _format_model_list(self, aggregated_input: AggregatedInput) -> str:
        """
        格式化模型列表

        Args:
            aggregated_input: 聚合输入

        Returns:
            格式化后的模型列表文本
        """
        model_ids = set(
            output.model_id
            for output in aggregated_input.first_round_outputs
        )

        model_list = "\n".join([f"- {model_id}" for model_id in sorted(model_ids)])
        return model_list

    def _format_first_round(self, outputs: List[ModelOutput]) -> str:
        """
        格式化首轮输出

        Args:
            outputs: 首轮输出列表

        Returns:
            格式化后的文本
        """
        formatted_outputs = []

        for i, output in enumerate(outputs, 1):
            text = f"""
### 模型 {i}: {output.model_id}
**Token 数量**: {output.token_count}

{output.content}

---
"""
            formatted_outputs.append(text)

        return "\n".join(formatted_outputs)

    def _format_debate_rounds(
        self,
        debate_rounds: List[List[ModelOutput]]
    ) -> str:
        """
        格式化辩论轮次

        Args:
            debate_rounds: 辩论轮次列表

        Returns:
            格式化后的文本
        """
        formatted_rounds = []

        for round_num, round_outputs in enumerate(debate_rounds, 1):
            round_text = f"\n#### 第 {round_num} 轮辩论\n"

            for output in round_outputs:
                output_text = f"""
**{output.model_id}** 的反驳：
{output.content}

---
"""
                round_text += output_text

            formatted_rounds.append(round_text)

        return "\n".join(formatted_rounds)

    def create_messages(
        self,
        summary_prompt: SummaryPrompt
    ) -> List[Dict[str, str]]:
        """
        创建适配器所需的消息格式

        Args:
            summary_prompt: 汇总 Prompt

        Returns:
            消息列表，格式为 [{"role": "user", "content": "..."}]
        """
        return [
            {
                "role": "user",
                "content": summary_prompt.prompt
            }
        ]

    def set_template(self, template: str):
        """
        设置自定义模板

        Args:
            template: 自定义 Prompt 模板
        """
        self.template = template
        logger.info("Updated summary prompt template")

    def get_template(self) -> str:
        """
        获取当前模板

        Returns:
            当前使用的 Prompt 模板
        """
        return self.template
