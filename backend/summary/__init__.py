"""
Meta-Model 汇总引擎

提供完整的汇总功能：
- SummaryAggregator: 收集所有模型输出
- SummaryPromptInjector: 构建汇总 Prompt
- StructuredParser: 解析结构化输出
"""

from .aggregator import (
    SummaryAggregator,
    ModelOutput,
    AggregatedInput
)

from .prompt_injector import (
    SummaryPromptInjector,
    SummaryPrompt
)

from .parser import (
    StructuredParser,
    StructuredSummary,
    ParsedSection,
    ConflictPoint,
    SectionType
)

__all__ = [
    # Aggregator
    "SummaryAggregator",
    "ModelOutput",
    "AggregatedInput",

    # Prompt Injector
    "SummaryPromptInjector",
    "SummaryPrompt",

    # Parser
    "StructuredParser",
    "StructuredSummary",
    "ParsedSection",
    "ConflictPoint",
    "SectionType"
]
