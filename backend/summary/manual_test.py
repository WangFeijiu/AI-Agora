"""
简单的手动测试脚本（不需要 pytest）

验证 Meta-Model 汇总引擎的核心功能
"""

import sys
from pathlib import Path

# 添加父目录到路径
sys.path.insert(0, str(Path(__file__).parent.parent.parent))

from backend.summary import (
    SummaryAggregator,
    SummaryPromptInjector,
    StructuredParser
)


def test_aggregator():
    """测试聚合器"""
    print("\n[测试] SummaryAggregator")
    print("-" * 50)

    aggregator = SummaryAggregator()
    session_id = "test-001"
    question = "测试问题"

    # 设置问题
    aggregator.set_question(session_id, question)
    assert aggregator.get_question(session_id) == question
    print("[OK] 设置和获取问题")

    # 添加首轮输出
    aggregator.add_output(
        session_id=session_id,
        model_id="gpt-4",
        content="回答1",
        token_count=20,
        round_number=0
    )

    aggregator.add_output(
        session_id=session_id,
        model_id="claude-3",
        content="回答2",
        token_count=25,
        round_number=0
    )

    print("[OK] 添加首轮输出")

    # 添加辩论轮次
    aggregator.add_output(
        session_id=session_id,
        model_id="gpt-4",
        content="反驳1",
        token_count=15,
        round_number=1
    )

    print("[OK] 添加辩论轮次")

    # 聚合
    aggregated = aggregator.aggregate(session_id)
    assert aggregated.session_id == session_id
    assert len(aggregated.first_round_outputs) == 2
    assert len(aggregated.debate_rounds) == 1
    assert aggregated.total_models == 2
    print("[OK] 聚合成功")

    # 统计信息
    stats = aggregator.get_statistics(session_id)
    assert stats["total_rounds"] == 2
    assert stats["total_models"] == 2
    assert stats["total_outputs"] == 3
    print("[OK] 统计信息正确")

    print("[通过] SummaryAggregator 所有测试")
    return aggregated


def test_prompt_injector(aggregated):
    """测试 Prompt 注入器"""
    print("\n[测试] SummaryPromptInjector")
    print("-" * 50)

    injector = SummaryPromptInjector()

    # 注入 Prompt
    summary_prompt = injector.inject(aggregated)
    assert summary_prompt.session_id == aggregated.session_id
    assert summary_prompt.model_count == aggregated.total_models
    assert summary_prompt.round_count == aggregated.total_rounds
    print("[OK] 注入 Prompt 成功")

    # 检查 Prompt 内容
    assert aggregated.original_question in summary_prompt.prompt
    assert "gpt-4" in summary_prompt.prompt
    assert "claude-3" in summary_prompt.prompt
    print("[OK] Prompt 内容正确")

    # 创建消息格式
    messages = injector.create_messages(summary_prompt)
    assert len(messages) == 1
    assert messages[0]["role"] == "user"
    assert messages[0]["content"] == summary_prompt.prompt
    print("[OK] 消息格式正确")

    print("[通过] SummaryPromptInjector 所有测试")
    return summary_prompt


def test_parser():
    """测试解析器"""
    print("\n[测试] StructuredParser")
    print("-" * 50)

    parser = StructuredParser()

    # 完整输出
    complete_content = """
## 1. 共识点（Consensus）
- 共识点1
- 共识点2

## 2. 冲突点（Conflicts）
**[冲突]** gpt-4 和 claude-3 在某个问题上存在分歧。

## 3. 风险提示（Risks）
- 风险1
- 风险2

## 4. 推荐方案（Recommendations）
- 推荐1
- 推荐2
"""

    structured = parser.parse("test-001", complete_content)
    assert structured.is_complete
    assert len(structured.missing_sections) == 0
    print("[OK] 解析完整输出")

    # 检查各部分
    assert len(structured.consensus.items) == 2
    assert len(structured.conflicts.conflicts) >= 1
    assert len(structured.risks.items) == 2
    assert len(structured.recommendations.items) == 2
    print("[OK] 各部分内容正确")

    # 验证
    validation = parser.validate(structured)
    assert validation["is_valid"]
    assert validation["is_complete"]
    assert validation["quality_score"] >= 8.0
    print("[OK] 验证通过")

    # 转换为字典
    result_dict = parser.to_dict(structured)
    assert "session_id" in result_dict
    assert "consensus" in result_dict
    assert "conflicts" in result_dict
    print("[OK] 转换为字典")

    # 不完整输出
    incomplete_content = """
## 1. 共识点
- 共识点1
"""

    incomplete = parser.parse("test-002", incomplete_content)
    assert not incomplete.is_complete
    assert len(incomplete.missing_sections) > 0
    print("[OK] 检测不完整输出")

    print("[通过] StructuredParser 所有测试")


def test_integration():
    """集成测试"""
    print("\n[测试] 完整集成流程")
    print("-" * 50)

    # 1. 聚合
    aggregator = SummaryAggregator()
    session_id = "integration-test"
    question = "集成测试问题"

    aggregator.set_question(session_id, question)
    aggregator.add_output(
        session_id=session_id,
        model_id="gpt-4",
        content="GPT-4 的回答",
        token_count=30,
        round_number=0
    )
    aggregator.add_output(
        session_id=session_id,
        model_id="claude-3",
        content="Claude 的回答",
        token_count=35,
        round_number=0
    )

    aggregated = aggregator.aggregate(session_id)
    print("[OK] 步骤1: 聚合完成")

    # 2. 注入 Prompt
    injector = SummaryPromptInjector()
    summary_prompt = injector.inject(aggregated)
    print("[OK] 步骤2: Prompt 注入完成")

    # 3. 模拟 Meta-Model 输出并解析
    simulated_output = """
## 1. 共识点
- 两个模型都同意 X

## 2. 冲突点
**[冲突]** gpt-4 和 claude-3 在 Y 问题上存在分歧

## 3. 风险提示
- 风险 A

## 4. 推荐方案
- 推荐 B
"""

    parser = StructuredParser()
    structured = parser.parse(session_id, simulated_output)
    print("[OK] 步骤3: 解析完成")

    # 4. 验证
    validation = parser.validate(structured)
    assert validation["is_valid"]
    print("[OK] 步骤4: 验证通过")

    print("[通过] 完整集成流程测试")


def main():
    """运行所有测试"""
    print("=" * 60)
    print("Meta-Model 汇总引擎 - 手动测试")
    print("=" * 60)

    try:
        # 测试聚合器
        aggregated = test_aggregator()

        # 测试 Prompt 注入器
        summary_prompt = test_prompt_injector(aggregated)

        # 测试解析器
        test_parser()

        # 集成测试
        test_integration()

        print("\n" + "=" * 60)
        print("[成功] 所有测试通过！")
        print("=" * 60)

    except AssertionError as e:
        print(f"\n[失败] 测试失败: {e}")
        import traceback
        traceback.print_exc()
        return 1

    except Exception as e:
        print(f"\n[错误] 发生错误: {e}")
        import traceback
        traceback.print_exc()
        return 1

    return 0


if __name__ == "__main__":
    exit(main())
