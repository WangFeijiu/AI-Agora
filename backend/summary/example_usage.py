"""
Meta-Model 汇总引擎使用示例

演示完整的汇总流程：
1. 收集模型输出
2. 构建汇总 Prompt
3. 调用 Meta-Model
4. 解析结构化输出
"""

import asyncio
import sys
from pathlib import Path

# 添加父目录到路径
sys.path.insert(0, str(Path(__file__).parent.parent.parent))

from backend.summary import (
    SummaryAggregator,
    SummaryPromptInjector,
    StructuredParser
)
from backend.adapters import OpenAIAdapter, ModelConfig, ModelProvider


async def example_basic_usage():
    """基础使用示例"""
    print("=" * 60)
    print("示例 1: 基础使用")
    print("=" * 60)

    # 1. 创建聚合器
    aggregator = SummaryAggregator()

    # 2. 设置原始问题
    session_id = "demo-session-001"
    question = "什么是量子计算？它与经典计算有什么区别？"
    aggregator.set_question(session_id, question)

    # 3. 添加首轮输出（模拟多个模型的回答）
    aggregator.add_output(
        session_id=session_id,
        model_id="gpt-4",
        content="""量子计算是一种利用量子力学原理进行信息处理的计算方式。
与经典计算机使用比特（0或1）不同，量子计算机使用量子比特（qubit），
可以同时处于0和1的叠加态。这使得量子计算机在某些特定问题上
（如大数分解、数据库搜索）具有指数级的速度优势。""",
        token_count=120,
        round_number=0
    )

    aggregator.add_output(
        session_id=session_id,
        model_id="claude-3",
        content="""量子计算利用量子叠加和量子纠缠等量子力学现象来处理信息。
经典计算机按顺序处理信息，而量子计算机可以并行处理多个状态。
但需要注意的是，量子计算机并非在所有问题上都比经典计算机快，
它主要在特定类型的问题（如优化问题、密码破解）上有优势。""",
        token_count=110,
        round_number=0
    )

    aggregator.add_output(
        session_id=session_id,
        model_id="gemini-pro",
        content="""量子计算是基于量子力学的计算模型。关键区别在于：
1. 信息单位：经典计算用比特，量子计算用量子比特
2. 状态表示：经典比特只能是0或1，量子比特可以是叠加态
3. 计算方式：经典计算是确定性的，量子计算是概率性的
4. 应用场景：量子计算擅长某些特定问题，但不是通用的替代品""",
        token_count=130,
        round_number=0
    )

    # 4. 聚合输出
    aggregated = aggregator.aggregate(session_id)

    print(f"\n聚合完成：")
    print(f"  - 会话 ID: {aggregated.session_id}")
    print(f"  - 原始问题: {aggregated.original_question}")
    print(f"  - 参与模型: {aggregated.total_models}")
    print(f"  - 总轮次: {aggregated.total_rounds}")
    print(f"  - 总输出数: {aggregated.metadata['total_outputs']}")
    print(f"  - 总 Token 数: {aggregated.metadata['total_tokens']}")

    # 5. 构建汇总 Prompt
    injector = SummaryPromptInjector()
    summary_prompt = injector.inject(aggregated)

    print(f"\n汇总 Prompt 已构建：")
    print(f"  - 模型数量: {summary_prompt.model_count}")
    print(f"  - 轮次数量: {summary_prompt.round_count}")
    print(f"  - 包含辩论: {summary_prompt.metadata['has_debate']}")

    # 6. 创建消息格式
    messages = injector.create_messages(summary_prompt)
    print(f"\n消息格式已创建，长度: {len(messages[0]['content'])} 字符")

    return aggregated, summary_prompt, messages


async def example_with_debate():
    """包含辩论轮次的示例"""
    print("\n" + "=" * 60)
    print("示例 2: 包含辩论轮次")
    print("=" * 60)

    aggregator = SummaryAggregator()
    session_id = "demo-session-002"
    question = "人工智能是否会取代人类的工作？"

    aggregator.set_question(session_id, question)

    # 首轮输出
    aggregator.add_output(
        session_id=session_id,
        model_id="gpt-4",
        content="AI 会取代部分重复性工作，但也会创造新的就业机会。",
        token_count=50,
        round_number=0
    )

    aggregator.add_output(
        session_id=session_id,
        model_id="claude-3",
        content="AI 的影响取决于具体行业，某些行业会受到较大冲击。",
        token_count=45,
        round_number=0
    )

    # 第一轮辩论
    aggregator.add_output(
        session_id=session_id,
        model_id="gpt-4",
        content="**[冲突]** Claude 的观点过于悲观，历史上每次技术革命都创造了更多工作。",
        token_count=60,
        round_number=1
    )

    aggregator.add_output(
        session_id=session_id,
        model_id="claude-3",
        content="**[冲突]** GPT-4 忽略了 AI 的速度和规模，这次可能不同于以往。",
        token_count=55,
        round_number=1
    )

    # 聚合
    aggregated = aggregator.aggregate(session_id)

    print(f"\n聚合完成（包含辩论）：")
    print(f"  - 首轮输出: {len(aggregated.first_round_outputs)}")
    print(f"  - 辩论轮次: {len(aggregated.debate_rounds)}")

    # 构建 Prompt
    injector = SummaryPromptInjector()
    summary_prompt = injector.inject(aggregated)

    print(f"\n汇总 Prompt 已构建：")
    print(f"  - 包含辩论: {summary_prompt.metadata['has_debate']}")

    return aggregated, summary_prompt


async def example_parsing():
    """解析示例"""
    print("\n" + "=" * 60)
    print("示例 3: 解析结构化输出")
    print("=" * 60)

    # 模拟 Meta-Model 的输出
    meta_output = """
## 1. 共识点（Consensus）

- 量子计算利用量子力学原理进行信息处理
- 量子比特可以处于叠加态，这是与经典比特的主要区别
- 量子计算在特定问题上有优势，但不是通用替代品

## 2. 冲突点（Conflicts）

**[冲突]** GPT-4 强调量子计算的指数级速度优势，而 Claude-3 和 Gemini-Pro
更谨慎地指出量子计算只在特定问题上有优势。这反映了对量子计算能力的不同评估。

**[冲突]** Gemini-Pro 明确指出量子计算是概率性的，而其他模型没有强调这一点。
这可能导致对量子计算可靠性的误解。

## 3. 风险提示（Risks）

- 量子计算目前仍处于早期阶段，实用化还需要时间
- 过度宣传量子计算的能力可能导致不切实际的期望
- 量子计算机的错误率和稳定性仍是重大挑战

## 4. 推荐方案（Recommendations）

- 对于学习者：建议先理解量子力学基础，再学习量子计算
- 对于企业：关注量子计算的发展，但不要急于投资
- 对于研究者：重点关注量子纠错和量子算法优化
"""

    # 解析
    parser = StructuredParser()
    structured_summary = parser.parse(
        session_id="demo-session-001",
        content=meta_output
    )

    print(f"\n解析完成：")
    print(f"  - 是否完整: {structured_summary.is_complete}")
    print(f"  - 缺失章节: {structured_summary.missing_sections}")

    print(f"\n共识点 ({len(structured_summary.consensus.items)} 项):")
    for i, item in enumerate(structured_summary.consensus.items, 1):
        print(f"  {i}. {item}")

    print(f"\n冲突点 ({len(structured_summary.conflicts.conflicts)} 个):")
    for i, conflict in enumerate(structured_summary.conflicts.conflicts, 1):
        print(f"  {i}. 涉及模型: {conflict.models_involved}")
        print(f"     描述: {conflict.description[:100]}...")

    print(f"\n风险提示 ({len(structured_summary.risks.items)} 项):")
    for i, item in enumerate(structured_summary.risks.items, 1):
        print(f"  {i}. {item}")

    print(f"\n推荐方案 ({len(structured_summary.recommendations.items)} 项):")
    for i, item in enumerate(structured_summary.recommendations.items, 1):
        print(f"  {i}. {item}")

    # 验证
    validation = parser.validate(structured_summary)
    print(f"\n验证结果：")
    print(f"  - 是否有效: {validation['is_valid']}")
    print(f"  - 质量分数: {validation['quality_score']}/10")
    if validation['warnings']:
        print(f"  - 警告: {validation['warnings']}")

    return structured_summary


async def example_full_workflow():
    """完整工作流程示例（需要真实 API Key）"""
    print("\n" + "=" * 60)
    print("示例 4: 完整工作流程（模拟）")
    print("=" * 60)

    # 1. 收集输出
    aggregator = SummaryAggregator()
    session_id = "demo-session-003"
    question = "如何学习编程？"

    aggregator.set_question(session_id, question)

    aggregator.add_output(
        session_id=session_id,
        model_id="gpt-4",
        content="从基础语法开始，多做练习项目。",
        token_count=30,
        round_number=0
    )

    aggregator.add_output(
        session_id=session_id,
        model_id="claude-3",
        content="选择一门语言，系统学习，参与开源项目。",
        token_count=35,
        round_number=0
    )

    # 2. 聚合
    aggregated = aggregator.aggregate(session_id)
    print(f"\n[OK] 聚合完成：{aggregated.total_models} 个模型")

    # 3. 构建 Prompt
    injector = SummaryPromptInjector()
    summary_prompt = injector.inject(aggregated)
    messages = injector.create_messages(summary_prompt)
    print(f"[OK] Prompt 已构建：{len(messages[0]['content'])} 字符")

    # 4. 调用 Meta-Model（这里模拟输出）
    print(f"[OK] 调用 Meta-Model（模拟）...")

    simulated_output = """
## 1. 共识点（Consensus）
- 需要从基础开始学习
- 实践非常重要

## 2. 冲突点（Conflicts）
**[冲突]** GPT-4 强调练习项目，Claude-3 强调开源项目，侧重点不同。

## 3. 风险提示（Risks）
- 避免频繁切换语言
- 不要只看教程不动手

## 4. 推荐方案（Recommendations）
- 选择 Python 或 JavaScript 作为第一门语言
- 每天至少编码 1 小时
"""

    # 5. 解析输出
    parser = StructuredParser()
    structured_summary = parser.parse(session_id, simulated_output)
    print(f"[OK] 解析完成：质量分数 {parser.validate(structured_summary)['quality_score']}/10")

    # 6. 输出结果
    summary_dict = parser.to_dict(structured_summary)
    print(f"[OK] 转换为字典：{len(summary_dict)} 个字段")

    print("\n完整工作流程演示完成！")


async def example_statistics():
    """统计信息示例"""
    print("\n" + "=" * 60)
    print("示例 5: 统计信息")
    print("=" * 60)

    aggregator = SummaryAggregator()
    session_id = "demo-session-004"

    # 添加多轮输出
    for round_num in range(3):
        for model_id in ["gpt-4", "claude-3", "gemini-pro"]:
            aggregator.add_output(
                session_id=session_id,
                model_id=model_id,
                content=f"Round {round_num} output from {model_id}",
                token_count=50 + round_num * 10,
                round_number=round_num
            )

    # 获取统计信息
    stats = aggregator.get_statistics(session_id)

    print(f"\n统计信息：")
    print(f"  - 总轮次: {stats['total_rounds']}")
    print(f"  - 总模型: {stats['total_models']}")
    print(f"  - 总输出: {stats['total_outputs']}")
    print(f"  - 总 Token: {stats['total_tokens']}")
    print(f"  - 参与模型: {', '.join(stats['models'])}")
    print(f"  - 各轮输出数: {stats['rounds']}")

    # 获取特定模型的输出
    gpt4_outputs = aggregator.get_model_outputs(session_id, "gpt-4")
    print(f"\n  - GPT-4 的输出: {len(gpt4_outputs)} 条")

    # 获取特定轮次的输出
    round_0_outputs = aggregator.get_round_outputs(session_id, 0)
    print(f"  - 第 0 轮输出: {len(round_0_outputs)} 条")


async def main():
    """运行所有示例"""
    print("\n" + "=" * 60)
    print("Meta-Model 汇总引擎使用示例")
    print("=" * 60)

    try:
        # 示例 1: 基础使用
        await example_basic_usage()

        # 示例 2: 包含辩论
        await example_with_debate()

        # 示例 3: 解析输出
        await example_parsing()

        # 示例 4: 完整工作流程
        await example_full_workflow()

        # 示例 5: 统计信息
        await example_statistics()

        print("\n" + "=" * 60)
        print("所有示例运行完成！")
        print("=" * 60)

    except Exception as e:
        print(f"\n错误: {e}")
        import traceback
        traceback.print_exc()


if __name__ == "__main__":
    asyncio.run(main())
