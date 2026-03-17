"""
动态扩容机制使用示例
演示如何使用 DynamicScaler 和 ExpansionEventHandler
"""
import asyncio
import logging
from typing import AsyncIterator, Dict, Any

from backend.core.scaler import DynamicScaler
from backend.core.expansion import ExpansionEventHandler, ExpansionRequest
from backend.adapters.base import IModelAdapter, StreamChunk, ModelConfig, ModelProvider

# 配置日志
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


# 模拟模型适配器（用于演示）
class MockAdapter(IModelAdapter):
    """模拟模型适配器"""

    def __init__(self, config: ModelConfig):
        super().__init__(config)

    async def stream_generate(
        self,
        messages: list[Dict[str, str]],
        context: Dict[str, Any] | None = None
    ) -> AsyncIterator[StreamChunk]:
        """模拟流式输出"""
        logger.info(f"[{self.model_id}] Starting stream generation")

        # 如果有上下文，打印出来
        if context and context.get("history"):
            logger.info(f"[{self.model_id}] Context injected: {len(context['history'])} messages")

        # 模拟流式输出
        response = f"这是 {self.model_id} 的回答。"
        for i, char in enumerate(response):
            await asyncio.sleep(0.05)  # 模拟网络延迟
            yield StreamChunk(
                model_id=self.model_id,
                chunk=char,
                token_count=i + 1,
                is_complete=i == len(response) - 1,
                metadata={}
            )

        logger.info(f"[{self.model_id}] Stream generation completed")

    async def generate(
        self,
        messages: list[Dict[str, str]],
        context: Dict[str, Any] | None = None
    ):
        """非流式生成（未实现）"""
        pass

    async def health_check(self) -> Dict[str, Any]:
        """健康检查"""
        return {
            "status": "healthy",
            "latency": 10,
            "last_check": "2026-03-16T10:00:00Z"
        }


async def example_1_basic_expansion():
    """示例 1：基础扩容"""
    print("\n" + "=" * 60)
    print("示例 1：基础扩容")
    print("=" * 60)

    # 初始化
    scaler = DynamicScaler()
    handler = ExpansionEventHandler(scaler)

    # 注册模型适配器
    models = ["gpt-3.5", "gpt-4", "claude-3", "gemini-pro"]
    for model_id in models:
        config = ModelConfig(
            model_id=model_id,
            provider=ModelProvider.OPENAI,
            api_key="mock-key",
            api_endpoint="https://api.example.com"
        )
        scaler.register_adapter(model_id, MockAdapter(config))

    # 创建会话（单模型）
    session = scaler.create_session(
        session_id="session-001",
        question="什么是量子计算？",
        initial_models=["gpt-3.5"]
    )
    print(f"✓ 创建会话：{session.session_id}")
    print(f"✓ 初始模型：{session.active_models}")

    # 模拟原模型的输出
    print("\n[原模型输出中...]")
    scaler.update_model_output(
        "session-001",
        "gpt-3.5",
        "量子计算是一种利用量子力学原理进行计算的新型计算方式..."
    )

    # 扩容请求
    print("\n[用户点击'添加模型'按钮]")
    request = ExpansionRequest(
        session_id="session-001",
        new_model_ids=["gpt-4", "claude-3"]
    )

    # 验证请求
    is_valid, error = handler.validate_expansion_request(request)
    if not is_valid:
        print(f"✗ 验证失败：{error}")
        return

    print("✓ 验证通过")

    # 处理扩容
    print("\n[开始扩容...]")
    async for event in handler.handle_expansion_request(request):
        event_type = event.get("event")

        if event_type == "expand:confirm":
            print(f"✓ 扩容确认：添加 {event['added_models']}")
            print(f"  总模型数：{event['total_models']}")

        elif event_type == "model:stream:chunk":
            # 打印流式输出（简化显示）
            if event.get("is_complete"):
                print(f"✓ [{event['model_id']}] 输出完成")

        elif event_type == "expand:complete":
            print(f"\n✓ 扩容完成")
            print(f"  添加模型：{event['added_models']}")
            print(f"  失败模型：{event['failed_models']}")
            print(f"  总耗时：{event['duration']:.2f}s")

        elif event_type == "expand:error":
            print(f"✗ 扩容失败：{event['error']['message']}")

    # 检查最终状态
    status = handler.get_expansion_status("session-001")
    print(f"\n最终状态：")
    print(f"  活跃模型：{status['active_models']}")
    print(f"  模型数量：{status['model_count']}")
    print(f"  可继续扩容：{status['can_expand']}")


async def example_2_expansion_limit():
    """示例 2：超过模型数量限制"""
    print("\n" + "=" * 60)
    print("示例 2：超过模型数量限制")
    print("=" * 60)

    scaler = DynamicScaler()
    handler = ExpansionEventHandler(scaler)

    # 注册 12 个模型
    for i in range(12):
        model_id = f"model-{i}"
        config = ModelConfig(
            model_id=model_id,
            provider=ModelProvider.OPENAI,
            api_key="mock-key",
            api_endpoint="https://api.example.com"
        )
        scaler.register_adapter(model_id, MockAdapter(config))

    # 创建会话（已有 9 个模型）
    initial_models = [f"model-{i}" for i in range(9)]
    session = scaler.create_session(
        session_id="session-002",
        question="测试问题",
        initial_models=initial_models
    )
    print(f"✓ 创建会话：{session.session_id}")
    print(f"✓ 初始模型数：{len(session.active_models)}")

    # 尝试添加 3 个模型（总共 12 个，超过限制）
    print("\n[尝试添加 3 个模型，总共将达到 12 个]")
    request = ExpansionRequest(
        session_id="session-002",
        new_model_ids=["model-9", "model-10", "model-11"]
    )

    # 验证请求
    is_valid, error = handler.validate_expansion_request(request)
    if not is_valid:
        print(f"✗ 验证失败：{error}")
        return

    # 处理扩容
    async for event in handler.handle_expansion_request(request):
        if event.get("event") == "expand:error":
            print(f"✗ 扩容失败：{event['error']['message']}")
            print(f"  错误码：{event['error']['code']}")


async def example_3_context_injection():
    """示例 3：上下文注入"""
    print("\n" + "=" * 60)
    print("示例 3：上下文注入")
    print("=" * 60)

    scaler = DynamicScaler()
    handler = ExpansionEventHandler(scaler)

    # 注册模型
    for model_id in ["gpt-3.5", "gpt-4", "claude-3"]:
        config = ModelConfig(
            model_id=model_id,
            provider=ModelProvider.OPENAI,
            api_key="mock-key",
            api_endpoint="https://api.example.com"
        )
        scaler.register_adapter(model_id, MockAdapter(config))

    # 创建会话
    session = scaler.create_session(
        session_id="session-003",
        question="解释相对论的基本原理",
        initial_models=["gpt-3.5"]
    )
    print(f"✓ 创建会话：{session.session_id}")

    # 模拟已有输出（较长的文本）
    long_output = """
    相对论是爱因斯坦提出的物理学理论，包括狭义相对论和广义相对论。

    狭义相对论的核心观点：
    1. 光速不变原理：真空中的光速对所有观察者都是恒定的
    2. 相对性原理：物理定律在所有惯性参考系中都相同

    广义相对论的核心观点：
    1. 引力不是力，而是时空的弯曲
    2. 质量和能量会使时空发生弯曲
    3. 物体沿着弯曲时空中的测地线运动

    相对论的重要预言：
    - 时间膨胀效应
    - 长度收缩效应
    - 质能等价（E=mc²）
    - 引力红移
    - 引力波

    这些预言都已经被实验证实。
    """ * 10  # 重复 10 次，模拟超长输出

    scaler.update_model_output("session-003", "gpt-3.5", long_output)
    print(f"✓ 模拟已有输出：{len(long_output)} 字符")

    # 扩容
    print("\n[扩容并注入上下文...]")
    request = ExpansionRequest(
        session_id="session-003",
        new_model_ids=["gpt-4", "claude-3"]
    )

    # 构建上下文（测试智能截取）
    context = scaler._build_context(session, max_tokens=4000)
    print(f"✓ 上下文构建完成")
    print(f"  历史消息数：{len(context['history'])}")
    print(f"  是否截断：{context.get('truncated', False)}")

    # 打印上下文内容（简化）
    for i, msg in enumerate(context["history"]):
        content_preview = msg["content"][:100] + "..." if len(msg["content"]) > 100 else msg["content"]
        print(f"  消息 {i + 1} ({msg['role']}): {content_preview}")


async def example_4_partial_failure():
    """示例 4：部分模型不可用"""
    print("\n" + "=" * 60)
    print("示例 4：部分模型不可用")
    print("=" * 60)

    scaler = DynamicScaler()
    handler = ExpansionEventHandler(scaler)

    # 只注册部分模型（模拟部分不可用）
    for model_id in ["gpt-3.5", "gpt-4"]:
        config = ModelConfig(
            model_id=model_id,
            provider=ModelProvider.OPENAI,
            api_key="mock-key",
            api_endpoint="https://api.example.com"
        )
        scaler.register_adapter(model_id, MockAdapter(config))

    # 创建会话
    session = scaler.create_session(
        session_id="session-004",
        question="测试问题",
        initial_models=["gpt-3.5"]
    )
    print(f"✓ 创建会话：{session.session_id}")

    # 尝试添加 3 个模型（其中 2 个不可用）
    print("\n[尝试添加 3 个模型，其中 2 个不可用]")
    request = ExpansionRequest(
        session_id="session-004",
        new_model_ids=["gpt-4", "claude-3", "gemini-pro"]  # 后两个未注册
    )

    # 处理扩容
    async for event in handler.handle_expansion_request(request):
        event_type = event.get("event")

        if event_type == "expand:warning":
            print(f"⚠ 警告：{event.get('message')}")
            if event.get("unavailable_models"):
                print(f"  不可用模型：{event['unavailable_models']}")

        elif event_type == "expand:confirm":
            print(f"✓ 部分扩容成功：{event['added_models']}")

        elif event_type == "expand:complete":
            print(f"\n✓ 扩容完成")
            print(f"  成功添加：{event['added_models']}")
            print(f"  失败模型：{event['failed_models']}")


async def main():
    """运行所有示例"""
    print("\n" + "=" * 60)
    print("动态扩容机制使用示例")
    print("=" * 60)

    # 运行示例
    await example_1_basic_expansion()
    await asyncio.sleep(1)

    await example_2_expansion_limit()
    await asyncio.sleep(1)

    await example_3_context_injection()
    await asyncio.sleep(1)

    await example_4_partial_failure()

    print("\n" + "=" * 60)
    print("所有示例运行完成")
    print("=" * 60)


if __name__ == "__main__":
    asyncio.run(main())
