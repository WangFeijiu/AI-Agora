"""
辩论编排器使用示例

演示如何使用 DebateController、InterruptHandler 和 DebateContextBuilder
"""

import asyncio
import logging
import sys
from pathlib import Path
from typing import List

# 添加项目根目录到 Python 路径
project_root = Path(__file__).parent.parent.parent
sys.path.insert(0, str(project_root))

from backend.debate import (
    DebateController,
    DebateMode,
    DebateConfig,
    DebateContextBuilder,
    InterruptHandler,
    InterruptSignal
)
from backend.core.scheduler import ConcurrentScheduler
from backend.adapters.base import IModelAdapter, ModelConfig, ModelProvider

# 配置日志
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


async def example_sequential_debate():
    """示例：顺序流辩论"""
    logger.info("=== 顺序流辩论示例 ===")

    # 初始化组件
    scheduler = ConcurrentScheduler(timeout=30, max_concurrent=10)
    context_builder = DebateContextBuilder()
    interrupt_handler = InterruptHandler()

    # 创建辩论控制器
    controller = DebateController(
        scheduler=scheduler,
        context_builder=context_builder,
        interrupt_handler=interrupt_handler
    )

    # 模拟模型适配器（实际使用时需要真实的适配器）
    # 这里仅作演示，实际需要导入真实的适配器类
    # from backend.adapters.openai_adapter import OpenAIAdapter
    # from backend.adapters.anthropic_adapter import AnthropicAdapter

    # adapters = [
    #     OpenAIAdapter(config=openai_config),
    #     AnthropicAdapter(config=anthropic_config)
    # ]

    # 配置辩论
    config = DebateConfig(
        mode=DebateMode.SEQUENTIAL,
        max_rounds=2,
        min_models=2,
        timeout_per_round=60,
        enable_interrupt=True
    )

    # 启动辩论
    session_id = "demo-session-sequential"
    original_question = "人工智能是否会取代人类的工作？"

    logger.info(f"启动辩论会话: {session_id}")
    logger.info(f"问题: {original_question}")
    logger.info(f"模式: {config.mode.value}")
    logger.info(f"最大轮数: {config.max_rounds}")

    # 注意：这里需要真实的适配器才能运行
    # async for event in controller.start_debate(
    #     session_id=session_id,
    #     original_question=original_question,
    #     adapters=adapters,
    #     config=config
    # ):
    #     if event['event'] == 'debate:round:start':
    #         logger.info(f"轮次 {event['round']} 开始")
    #
    #     elif event['event'] == 'model:stream:chunk':
    #         logger.info(f"  [{event['model_id']}] {event['data']['chunk']}")
    #
    #     elif event['event'] == 'debate:round:end':
    #         logger.info(f"轮次 {event['round']} 结束")
    #
    #     elif event['event'] == 'model:stream:error':
    #         logger.error(f"模型错误: {event['error']}")

    # 获取统计信息
    # stats = controller.get_session_statistics(session_id)
    # logger.info(f"辩论统计: {stats}")


async def example_concurrent_debate():
    """示例：并发流辩论"""
    logger.info("=== 并发流辩论示例 ===")

    scheduler = ConcurrentScheduler(timeout=30, max_concurrent=10)
    context_builder = DebateContextBuilder()
    interrupt_handler = InterruptHandler()

    controller = DebateController(
        scheduler=scheduler,
        context_builder=context_builder,
        interrupt_handler=interrupt_handler
    )

    config = DebateConfig(
        mode=DebateMode.CONCURRENT,
        max_rounds=2,
        min_models=2,
        timeout_per_round=60,
        enable_interrupt=True
    )

    session_id = "demo-session-concurrent"
    original_question = "气候变化的主要原因是什么？"

    logger.info(f"启动辩论会话: {session_id}")
    logger.info(f"问题: {original_question}")
    logger.info(f"模式: {config.mode.value}")

    # 实际使用时需要真实的适配器
    # async for event in controller.start_debate(...):
    #     # 处理事件
    #     pass


async def example_interrupt_handling():
    """示例：人工干预处理"""
    logger.info("=== 人工干预示例 ===")

    interrupt_handler = InterruptHandler()
    session_id = "demo-session-interrupt"

    # 注册会话
    interrupt_handler.register_session(session_id)
    logger.info(f"注册会话: {session_id}")

    # 注册回调函数
    async def on_interrupt(event):
        logger.info(f"收到中断信号: {event.signal.value}")
        logger.info(f"中断原因: {event.reason}")

    interrupt_handler.register_callback(session_id, on_interrupt)

    # 模拟辩论过程
    logger.info("开始模拟辩论...")

    # 模拟用户在 2 秒后触发中断
    async def simulate_user_interrupt():
        await asyncio.sleep(2)
        logger.info("用户触发中断")
        await interrupt_handler.trigger_interrupt(
            session_id=session_id,
            signal=InterruptSignal.STOP_CURRENT,
            reason="用户手动停止"
        )

    # 启动中断模拟
    interrupt_task = asyncio.create_task(simulate_user_interrupt())

    # 模拟辩论循环
    for i in range(10):
        # 检查中断点
        if await interrupt_handler.check_interrupt_point(session_id):
            logger.info("检测到中断，停止辩论")
            break

        logger.info(f"辩论进行中... {i+1}/10")
        await asyncio.sleep(0.5)

    await interrupt_task

    # 获取中断状态
    state = interrupt_handler.get_state(session_id)
    if state:
        logger.info(f"中断状态: {state.is_interrupted}")
        logger.info(f"已保存轮次: {state.saved_rounds}")

    # 清除中断
    await interrupt_handler.clear_interrupt(session_id)
    logger.info("中断已清除")

    # 注销会话
    interrupt_handler.unregister_session(session_id)
    logger.info("会话已注销")


async def example_context_builder():
    """示例：上下文构建器"""
    logger.info("=== 上下文构建器示例 ===")

    context_builder = DebateContextBuilder()
    session_id = "demo-session-context"

    # 添加模型输出
    context_builder.add_model_output(
        session_id=session_id,
        model_id="gpt-4",
        content="我认为人工智能会在某些领域取代人类工作，但也会创造新的就业机会。",
        token_count=50,
        timestamp=1710584320.0
    )

    context_builder.add_model_output(
        session_id=session_id,
        model_id="claude-3",
        content="人工智能的发展确实会改变就业市场，但人类的创造力和情感智能是无法被取代的。",
        token_count=45,
        timestamp=1710584325.0
    )

    # 获取统计信息
    stats = context_builder.get_statistics(session_id)
    logger.info(f"统计信息: {stats}")

    # 构建辩论上下文
    try:
        context = context_builder.build_context(
            session_id=session_id,
            current_model_id="gpt-4",
            round_number=1,
            original_question="人工智能是否会取代人类的工作？"
        )

        logger.info(f"辩论上下文已构建:")
        logger.info(f"  当前模型: {context.current_model_id}")
        logger.info(f"  轮次: {context.round_number}")
        logger.info(f"  对手数量: {len(context.opponent_outputs)}")
        logger.info(f"  Prompt 长度: {len(context.debate_prompt)} 字符")

    except ValueError as e:
        logger.error(f"构建上下文失败: {e}")

    # 清除会话
    context_builder.clear_session(session_id)
    logger.info("会话已清除")


async def example_custom_prompt():
    """示例：自定义辩论 Prompt"""
    logger.info("=== 自定义 Prompt 示例 ===")

    custom_prompt = """
你是一位专业的辩论者。请仔细分析以下观点并给出你的看法。

**讨论主题：**
{original_question}

**其他参与者的观点：**
{opponent_views}

**请从以下角度进行分析：**
1. 逻辑严密性
2. 事实准确性
3. 论据充分性
4. 可能的反驳点

**你的分析：**
"""

    context_builder = DebateContextBuilder(custom_prompt=custom_prompt)
    logger.info("已设置自定义 Prompt 模板")

    # 后续使用与默认 Prompt 相同
    # ...


async def main():
    """主函数"""
    logger.info("开始运行辩论编排器示例")

    # 运行各个示例
    await example_sequential_debate()
    print("\n" + "="*50 + "\n")

    await example_concurrent_debate()
    print("\n" + "="*50 + "\n")

    await example_interrupt_handling()
    print("\n" + "="*50 + "\n")

    await example_context_builder()
    print("\n" + "="*50 + "\n")

    await example_custom_prompt()

    logger.info("所有示例运行完成")


if __name__ == "__main__":
    asyncio.run(main())
