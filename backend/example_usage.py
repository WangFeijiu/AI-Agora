"""
Epic 2.1 使用示例
演示模型调度器的核心功能
"""
import asyncio
from backend.adapters import (
    OpenAIAdapter,
    AnthropicAdapter,
    GoogleAdapter,
    ModelConfig,
    ModelProvider
)
from backend.core import ConcurrentScheduler, DynamicScaler


async def example_1_concurrent_streaming():
    """示例 1: 并发流式输出"""
    print("=" * 60)
    print("示例 1: 并发流式输出")
    print("=" * 60)

    # 配置模型
    configs = [
        ModelConfig(
            model_id="gpt-4",
            provider=ModelProvider.OPENAI,
            api_key="your-openai-key",
            api_endpoint="https://api.openai.com/v1"
        ),
        ModelConfig(
            model_id="claude-3-opus",
            provider=ModelProvider.ANTHROPIC,
            api_key="your-anthropic-key",
            api_endpoint="https://api.anthropic.com/v1"
        ),
        ModelConfig(
            model_id="gemini-pro",
            provider=ModelProvider.GOOGLE,
            api_key="your-google-key",
            api_endpoint="https://generativelanguage.googleapis.com/v1beta"
        )
    ]

    # 创建适配器
    adapters = [
        OpenAIAdapter(configs[0]),
        AnthropicAdapter(configs[1]),
        GoogleAdapter(configs[2])
    ]

    # 创建调度器
    scheduler = ConcurrentScheduler(timeout=30, max_concurrent=10)

    # 并发调用
    messages = [{"role": "user", "content": "What is artificial intelligence?"}]

    print("\n开始并发调用 3 个模型...\n")

    async for event in scheduler.schedule_stream(adapters, messages):
        model_id = event.get("model_id")
        chunk = event.get("chunk")
        is_complete = event.get("is_complete")

        if chunk:
            print(f"[{model_id}] {chunk}", end="", flush=True)

        if is_complete:
            print(f"\n\n[{model_id}] 完成输出")
            metadata = event.get("metadata", {})
            print(f"  - 延迟: {metadata.get('latency')}ms")
            print(f"  - 重试次数: {metadata.get('retry_count')}")


async def example_2_dynamic_scaling():
    """示例 2: 动态扩容"""
    print("\n" + "=" * 60)
    print("示例 2: 动态扩容")
    print("=" * 60)

    # 创建扩容控制器
    scaler = DynamicScaler()

    # 配置并注册适配器
    gpt4_config = ModelConfig(
        model_id="gpt-4",
        provider=ModelProvider.OPENAI,
        api_key="your-openai-key",
        api_endpoint="https://api.openai.com/v1"
    )

    claude_config = ModelConfig(
        model_id="claude-3-opus",
        provider=ModelProvider.ANTHROPIC,
        api_key="your-anthropic-key",
        api_endpoint="https://api.anthropic.com/v1"
    )

    scaler.register_adapter("gpt-4", OpenAIAdapter(gpt4_config))
    scaler.register_adapter("claude-3-opus", AnthropicAdapter(claude_config))

    # 创建会话（单模型）
    print("\n步骤 1: 创建会话（单模型 gpt-4）")
    session = scaler.create_session(
        session_id="session-001",
        question="Explain quantum computing",
        initial_models=["gpt-4"]
    )
    print(f"会话创建成功: {session.session_id}")
    print(f"活跃模型: {session.active_models}")

    # 模拟 gpt-4 输出
    scaler.update_model_output("session-001", "gpt-4", "Quantum computing uses quantum bits...")

    # 动态扩容（添加 claude-3-opus）
    print("\n步骤 2: 动态扩容（添加 claude-3-opus）")
    async for event in scaler.expand_models("session-001", ["claude-3-opus"]):
        if event.get("event") == "expand:confirm":
            print(f"扩容确认: 添加模型 {event['added_models']}")
            print(f"总模型数: {event['total_models']}")
        elif event.get("chunk"):
            print(f"[{event['model_id']}] {event['chunk']}", end="", flush=True)
        elif event.get("is_complete"):
            print(f"\n[{event['model_id']}] 完成输出")

    # 查看最终状态
    final_models = scaler.get_active_models("session-001")
    print(f"\n最终活跃模型: {final_models}")


async def example_3_timeout_handling():
    """示例 3: 超时处理"""
    print("\n" + "=" * 60)
    print("示例 3: 超时处理")
    print("=" * 60)

    # 创建一个超时时间很短的调度器
    scheduler = ConcurrentScheduler(timeout=5, max_concurrent=10)

    config = ModelConfig(
        model_id="gpt-4",
        provider=ModelProvider.OPENAI,
        api_key="your-openai-key",
        api_endpoint="https://api.openai.com/v1"
    )

    adapter = OpenAIAdapter(config)
    messages = [{"role": "user", "content": "Write a very long essay"}]

    print("\n测试超时机制（5 秒超时）...\n")

    async for event in scheduler.schedule_stream([adapter], messages):
        if event.get("error"):
            print(f"❌ 检测到错误: {event['error']}")
            print(f"   模型: {event['model_id']}")
            print(f"   元数据: {event.get('metadata')}")
        elif event.get("chunk"):
            print(f"[{event['model_id']}] {event['chunk']}", end="", flush=True)


async def example_4_health_check():
    """示例 4: 健康检查"""
    print("\n" + "=" * 60)
    print("示例 4: 健康检查")
    print("=" * 60)

    configs = [
        ModelConfig(
            model_id="gpt-4",
            provider=ModelProvider.OPENAI,
            api_key="your-openai-key",
            api_endpoint="https://api.openai.com/v1"
        ),
        ModelConfig(
            model_id="claude-3-opus",
            provider=ModelProvider.ANTHROPIC,
            api_key="your-anthropic-key",
            api_endpoint="https://api.anthropic.com/v1"
        )
    ]

    adapters = [
        OpenAIAdapter(configs[0]),
        AnthropicAdapter(configs[1])
    ]

    print("\n检查模型健康状态...\n")

    for adapter in adapters:
        status = await adapter.health_check()
        print(f"模型: {adapter.model_id}")
        print(f"  状态: {status['status']}")
        print(f"  延迟: {status['latency']}ms")
        print(f"  检查时间: {status['last_check']}")
        if "error" in status:
            print(f"  错误: {status['error']}")
        print()


async def main():
    """主函数"""
    print("\n" + "=" * 60)
    print("Epic 2.1: 模型调度器 - 使用示例")
    print("=" * 60)

    # 运行示例（注意：需要替换真实的 API Key）
    # await example_1_concurrent_streaming()
    # await example_2_dynamic_scaling()
    # await example_3_timeout_handling()
    # await example_4_health_check()

    print("\n提示: 请替换示例中的 API Key 后运行")
    print("取消注释 main() 中的函数调用以运行示例")


if __name__ == "__main__":
    asyncio.run(main())
