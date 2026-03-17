"""
Meta-Model 汇总引擎测试

测试所有核心功能：
- SummaryAggregator
- SummaryPromptInjector
- StructuredParser
"""

import pytest
import asyncio
from datetime import datetime

from backend.summary import (
    SummaryAggregator,
    SummaryPromptInjector,
    StructuredParser,
    ModelOutput,
    AggregatedInput,
    SummaryPrompt,
    StructuredSummary,
    SectionType
)


class TestSummaryAggregator:
    """测试 SummaryAggregator"""

    def test_add_output(self):
        """测试添加输出"""
        aggregator = SummaryAggregator()
        session_id = "test-session-001"

        aggregator.add_output(
            session_id=session_id,
            model_id="gpt-4",
            content="Test content",
            token_count=10,
            round_number=0
        )

        assert aggregator.has_session(session_id)
        outputs = aggregator.get_round_outputs(session_id, 0)
        assert len(outputs) == 1
        assert outputs[0].model_id == "gpt-4"

    def test_set_and_get_question(self):
        """测试设置和获取问题"""
        aggregator = SummaryAggregator()
        session_id = "test-session-002"
        question = "What is AI?"

        aggregator.set_question(session_id, question)
        retrieved = aggregator.get_question(session_id)

        assert retrieved == question

    def test_aggregate_success(self):
        """测试成功聚合"""
        aggregator = SummaryAggregator()
        session_id = "test-session-003"
        question = "Test question"

        aggregator.set_question(session_id, question)

        # 添加首轮输出
        aggregator.add_output(
            session_id=session_id,
            model_id="gpt-4",
            content="Answer 1",
            token_count=20,
            round_number=0
        )

        aggregator.add_output(
            session_id=session_id,
            model_id="claude-3",
            content="Answer 2",
            token_count=25,
            round_number=0
        )

        # 添加辩论轮次
        aggregator.add_output(
            session_id=session_id,
            model_id="gpt-4",
            content="Rebuttal 1",
            token_count=15,
            round_number=1
        )

        # 聚合
        aggregated = aggregator.aggregate(session_id)

        assert aggregated.session_id == session_id
        assert aggregated.original_question == question
        assert len(aggregated.first_round_outputs) == 2
        assert len(aggregated.debate_rounds) == 1
        assert aggregated.total_models == 2
        assert aggregated.total_rounds == 2

    def test_aggregate_no_session(self):
        """测试聚合不存在的会话"""
        aggregator = SummaryAggregator()

        with pytest.raises(ValueError, match="not found"):
            aggregator.aggregate("non-existent-session")

    def test_aggregate_no_first_round(self):
        """测试没有首轮输出"""
        aggregator = SummaryAggregator()
        session_id = "test-session-004"

        # 只添加辩论轮次
        aggregator.add_output(
            session_id=session_id,
            model_id="gpt-4",
            content="Debate",
            token_count=10,
            round_number=1
        )

        with pytest.raises(ValueError, match="No first round outputs"):
            aggregator.aggregate(session_id)

    def test_get_model_outputs(self):
        """测试获取特定模型的输出"""
        aggregator = SummaryAggregator()
        session_id = "test-session-005"

        # 添加多轮输出
        for round_num in range(3):
            aggregator.add_output(
                session_id=session_id,
                model_id="gpt-4",
                content=f"Round {round_num}",
                token_count=10,
                round_number=round_num
            )

        outputs = aggregator.get_model_outputs(session_id, "gpt-4")
        assert len(outputs) == 3
        assert outputs[0].round_number == 0
        assert outputs[2].round_number == 2

    def test_get_statistics(self):
        """测试统计信息"""
        aggregator = SummaryAggregator()
        session_id = "test-session-006"

        # 添加输出
        for model_id in ["gpt-4", "claude-3"]:
            for round_num in range(2):
                aggregator.add_output(
                    session_id=session_id,
                    model_id=model_id,
                    content="Content",
                    token_count=50,
                    round_number=round_num
                )

        stats = aggregator.get_statistics(session_id)

        assert stats["total_rounds"] == 2
        assert stats["total_models"] == 2
        assert stats["total_outputs"] == 4
        assert stats["total_tokens"] == 200

    def test_clear_session(self):
        """测试清除会话"""
        aggregator = SummaryAggregator()
        session_id = "test-session-007"

        aggregator.add_output(
            session_id=session_id,
            model_id="gpt-4",
            content="Content",
            token_count=10,
            round_number=0
        )

        assert aggregator.has_session(session_id)

        aggregator.clear_session(session_id)

        assert not aggregator.has_session(session_id)


class TestSummaryPromptInjector:
    """测试 SummaryPromptInjector"""

    def test_inject_basic(self):
        """测试基础注入"""
        injector = SummaryPromptInjector()

        aggregated = AggregatedInput(
            session_id="test-session",
            original_question="What is AI?",
            first_round_outputs=[
                ModelOutput(
                    model_id="gpt-4",
                    content="AI is...",
                    token_count=20,
                    timestamp=datetime.now().timestamp(),
                    round_number=0
                )
            ],
            debate_rounds=[],
            total_models=1,
            total_rounds=1,
            aggregated_at=datetime.now().timestamp(),
            metadata={"total_outputs": 1, "total_tokens": 20}
        )

        summary_prompt = injector.inject(aggregated)

        assert summary_prompt.session_id == "test-session"
        assert summary_prompt.original_question == "What is AI?"
        assert summary_prompt.model_count == 1
        assert summary_prompt.round_count == 1
        assert "What is AI?" in summary_prompt.prompt
        assert "gpt-4" in summary_prompt.prompt

    def test_inject_with_debate(self):
        """测试包含辩论的注入"""
        injector = SummaryPromptInjector()

        aggregated = AggregatedInput(
            session_id="test-session",
            original_question="Test question",
            first_round_outputs=[
                ModelOutput(
                    model_id="gpt-4",
                    content="Answer 1",
                    token_count=20,
                    timestamp=datetime.now().timestamp(),
                    round_number=0
                )
            ],
            debate_rounds=[
                [
                    ModelOutput(
                        model_id="gpt-4",
                        content="Rebuttal",
                        token_count=15,
                        timestamp=datetime.now().timestamp(),
                        round_number=1
                    )
                ]
            ],
            total_models=1,
            total_rounds=2,
            aggregated_at=datetime.now().timestamp(),
            metadata={"total_outputs": 2, "total_tokens": 35}
        )

        summary_prompt = injector.inject(aggregated)

        assert summary_prompt.metadata["has_debate"] is True
        assert "辩论轮次" in summary_prompt.prompt or "Debate" in summary_prompt.prompt

    def test_inject_no_outputs(self):
        """测试没有输出的注入"""
        injector = SummaryPromptInjector()

        aggregated = AggregatedInput(
            session_id="test-session",
            original_question="Test",
            first_round_outputs=[],
            debate_rounds=[],
            total_models=0,
            total_rounds=0,
            aggregated_at=datetime.now().timestamp(),
            metadata={}
        )

        with pytest.raises(ValueError, match="No first round outputs"):
            injector.inject(aggregated)

    def test_create_messages(self):
        """测试创建消息格式"""
        injector = SummaryPromptInjector()

        summary_prompt = SummaryPrompt(
            session_id="test-session",
            prompt="Test prompt",
            original_question="Test",
            model_count=1,
            round_count=1,
            metadata={}
        )

        messages = injector.create_messages(summary_prompt)

        assert len(messages) == 1
        assert messages[0]["role"] == "user"
        assert messages[0]["content"] == "Test prompt"

    def test_custom_template(self):
        """测试自定义模板"""
        custom_template = "Custom: {original_question}"
        injector = SummaryPromptInjector(custom_template=custom_template)

        assert injector.get_template() == custom_template


class TestStructuredParser:
    """测试 StructuredParser"""

    def test_parse_complete_output(self):
        """测试解析完整输出"""
        parser = StructuredParser()

        content = """
## 1. 共识点（Consensus）
- Point 1
- Point 2

## 2. 冲突点（Conflicts）
**[冲突]** Conflict between gpt-4 and claude-3

## 3. 风险提示（Risks）
- Risk 1
- Risk 2

## 4. 推荐方案（Recommendations）
- Recommendation 1
"""

        structured = parser.parse("test-session", content)

        assert structured.is_complete
        assert len(structured.missing_sections) == 0
        assert len(structured.consensus.items) == 2
        assert len(structured.conflicts.conflicts) >= 1
        assert len(structured.risks.items) == 2
        assert len(structured.recommendations.items) == 1

    def test_parse_incomplete_output(self):
        """测试解析不完整输出"""
        parser = StructuredParser()

        content = """
## 1. 共识点（Consensus）
- Point 1

## 2. 冲突点（Conflicts）
- Conflict 1
"""

        structured = parser.parse("test-session", content)

        assert not structured.is_complete
        assert SectionType.RISKS.value in structured.missing_sections
        assert SectionType.RECOMMENDATIONS.value in structured.missing_sections

    def test_parse_empty_content(self):
        """测试解析空内容"""
        parser = StructuredParser()

        with pytest.raises(ValueError, match="Content is empty"):
            parser.parse("test-session", "")

    def test_extract_conflicts(self):
        """测试提取冲突点"""
        parser = StructuredParser()

        content = """
## 2. 冲突点（Conflicts）

**[冲突]** gpt-4 认为 A，而 claude-3 认为 B。

**[冲突]** gemini-pro 的观点与其他模型不同。
"""

        structured = parser.parse("test-session", content)

        assert len(structured.conflicts.conflicts) >= 2
        assert structured.conflicts.conflicts[0].is_highlighted

    def test_validate_complete(self):
        """测试验证完整输出"""
        parser = StructuredParser()

        content = """
## 1. 共识点
- Item 1

## 2. 冲突点
**[冲突]** Conflict

## 3. 风险提示
- Risk 1

## 4. 推荐方案
- Rec 1
"""

        structured = parser.parse("test-session", content)
        validation = parser.validate(structured)

        assert validation["is_valid"]
        assert validation["is_complete"]
        assert validation["quality_score"] >= 8.0

    def test_validate_incomplete(self):
        """测试验证不完整输出"""
        parser = StructuredParser()

        content = """
## 1. 共识点
- Item 1
"""

        structured = parser.parse("test-session", content)
        validation = parser.validate(structured)

        assert not validation["is_valid"]
        assert len(validation["issues"]) > 0
        assert validation["quality_score"] < 5.0

    def test_to_dict(self):
        """测试转换为字典"""
        parser = StructuredParser()

        content = """
## 1. 共识点
- Item 1

## 2. 冲突点
**[冲突]** Conflict

## 3. 风险提示
- Risk 1

## 4. 推荐方案
- Rec 1
"""

        structured = parser.parse("test-session", content)
        result_dict = parser.to_dict(structured)

        assert "session_id" in result_dict
        assert "consensus" in result_dict
        assert "conflicts" in result_dict
        assert "risks" in result_dict
        assert "recommendations" in result_dict
        assert "metadata" in result_dict


def test_integration():
    """集成测试：完整流程"""
    # 1. 聚合
    aggregator = SummaryAggregator()
    session_id = "integration-test"
    question = "Integration test question"

    aggregator.set_question(session_id, question)

    aggregator.add_output(
        session_id=session_id,
        model_id="gpt-4",
        content="Answer from GPT-4",
        token_count=30,
        round_number=0
    )

    aggregator.add_output(
        session_id=session_id,
        model_id="claude-3",
        content="Answer from Claude",
        token_count=35,
        round_number=0
    )

    aggregated = aggregator.aggregate(session_id)

    # 2. 注入 Prompt
    injector = SummaryPromptInjector()
    summary_prompt = injector.inject(aggregated)

    assert summary_prompt.model_count == 2

    # 3. 模拟 Meta-Model 输出并解析
    simulated_output = """
## 1. 共识点
- Both models agree on X

## 2. 冲突点
**[冲突]** gpt-4 and claude-3 disagree on Y

## 3. 风险提示
- Risk A

## 4. 推荐方案
- Recommendation B
"""

    parser = StructuredParser()
    structured = parser.parse(session_id, simulated_output)

    assert structured.is_complete
    assert len(structured.conflicts.conflicts) >= 1

    # 4. 验证
    validation = parser.validate(structured)
    assert validation["is_valid"]


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
