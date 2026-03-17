"""
测试脚本

验证流式传输层的核心功能。
"""

import asyncio
import sys
import io
from pathlib import Path

# 设置 UTF-8 编码（Windows 兼容）
if sys.platform == 'win32':
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8')

# 添加项目根目录到 Python 路径
project_root = Path(__file__).parent.parent.parent
sys.path.insert(0, str(project_root))

from backend.streaming import SSEStream, SSEMessage, StreamMux, StreamResume


async def test_sse_message():
    """测试 SSE 消息格式化"""
    print("\n=== 测试 1: SSE 消息格式化 ===")

    message = SSEMessage(
        event="model:stream:chunk",
        id="msg-001",
        data={
            "modelId": "gpt-4",
            "chunk": "Hello",
            "tokenCount": 1,
            "isComplete": False
        },
        retry=3000
    )

    formatted = message.format()
    print(formatted)

    assert "event: model:stream:chunk" in formatted
    assert "id: msg-001" in formatted
    assert "data:" in formatted
    assert "retry: 3000" in formatted

    print("✅ SSE 消息格式化测试通过")


async def test_stream_mux():
    """测试多路复用器"""
    print("\n=== 测试 2: 多路复用器 ===")

    mux = StreamMux(session_id="test-session")

    # 模拟 GPT-4 流
    async def gpt4_generator():
        for i in range(3):
            yield {
                "modelId": "gpt-4",
                "chunk": f"GPT-4 token {i}",
                "tokenCount": i + 1,
                "isComplete": i == 2
            }
            await asyncio.sleep(0.05)

    # 模拟 Claude 流
    async def claude_generator():
        for i in range(3):
            yield {
                "modelId": "claude-3",
                "chunk": f"Claude token {i}",
                "tokenCount": i + 1,
                "isComplete": i == 2
            }
            await asyncio.sleep(0.07)

    # 添加流源
    mux.add_source("gpt-4", gpt4_generator())
    mux.add_source("claude-3", claude_generator())

    # 消费合并后的流
    message_count = 0
    async for message in mux.multiplex():
        print(f"  [{message.id}] {message.event}: {message.data['modelId']} - {message.data['chunk']}")
        message_count += 1

    assert message_count == 6, f"Expected 6 messages, got {message_count}"
    assert mux.get_message_count() == 6

    print(f"✅ 多路复用器测试通过（共 {message_count} 条消息）")


async def test_stream_resume():
    """测试断点恢复"""
    print("\n=== 测试 3: 断点恢复 ===")

    resume_service = StreamResume()
    session_id = "test-session"

    # 记录消息
    for i in range(10):
        message = SSEMessage(
            event="model:stream:chunk",
            id=f"msg-{i:03d}",
            data={
                "modelId": "gpt-4",
                "chunk": f"Token {i}",
                "tokenCount": i + 1,
                "isComplete": i == 9
            }
        )
        resume_service.record_message(session_id, message)

    print(f"  已记录 10 条消息")

    # 测试断点续传（从 msg-005 继续）
    print(f"  从 msg-005 恢复...")
    messages = []
    async for message in resume_service.resume_stream(
        session_id=session_id,
        last_event_id="msg-005"
    ):
        messages.append(message)
        print(f"  [{message.id}] {message.data['chunk']}")

    assert len(messages) == 4, f"Expected 4 messages, got {len(messages)}"
    assert messages[0].id == "msg-006"
    assert messages[-1].id == "msg-009"

    print(f"✅ 断点恢复测试通过（恢复了 {len(messages)} 条消息）")


async def test_message_cache():
    """测试消息缓存"""
    print("\n=== 测试 4: 消息缓存 ===")

    from backend.streaming.resume import MessageCache

    cache = MessageCache(max_size=5)
    session_id = "test-session"

    # 添加 10 条消息（超过缓存容量）
    for i in range(10):
        message = SSEMessage(
            event="model:stream:chunk",
            id=f"msg-{i:03d}",
            data={"chunk": f"Token {i}"}
        )
        cache.add(session_id, message)

    # 验证只保留最后 5 条
    assert cache.size() == 5, f"Expected cache size 5, got {cache.size()}"

    messages = cache.get_all(session_id)
    assert len(messages) == 5
    assert messages[0].id == "msg-005"
    assert messages[-1].id == "msg-009"

    print(f"  缓存大小: {cache.size()}")
    print(f"  最早消息: {messages[0].id}")
    print(f"  最新消息: {messages[-1].id}")

    print("✅ 消息缓存测试通过")


async def test_integration():
    """集成测试"""
    print("\n=== 测试 5: 集成测试 ===")

    # 创建服务实例
    resume_service = StreamResume()
    mux = StreamMux(session_id="integration-test")

    # 模拟多个模型流
    async def model_generator(model_id: str, count: int):
        for i in range(count):
            yield {
                "modelId": model_id,
                "chunk": f"{model_id} token {i}",
                "tokenCount": i + 1,
                "isComplete": i == count - 1
            }
            await asyncio.sleep(0.02)

    # 添加流源
    mux.add_source("gpt-4", model_generator("gpt-4", 3))

    # 等待第一个流源启动
    await asyncio.sleep(0.1)

    mux.add_source("claude-3", model_generator("claude-3", 3))

    # 消费流并缓存
    message_count = 0
    messages = []
    async for message in mux.multiplex():
        resume_service.record_message("integration-test", message)
        messages.append(message)
        message_count += 1
        # 防止无限等待
        if message_count >= 10:
            break

    print(f"  处理了 {message_count} 条消息")
    print(f"  缓存大小: {resume_service.cache.size()}")
    if messages:
        print(f"  最后消息 ID: {messages[-1].id}")

    # 验证至少收到了一些消息
    assert message_count > 0, f"Expected at least 1 message, got {message_count}"
    assert resume_service.cache.size() > 0

    print("✅ 集成测试通过")


async def main():
    """运行所有测试"""
    print("=" * 60)
    print("流式传输层测试套件")
    print("=" * 60)

    try:
        await test_sse_message()
        await test_stream_mux()
        await test_stream_resume()
        await test_message_cache()
        await test_integration()

        print("\n" + "=" * 60)
        print("✅ 所有测试通过！")
        print("=" * 60)

    except AssertionError as e:
        print(f"\n❌ 测试失败: {e}")
        return 1

    except Exception as e:
        print(f"\n❌ 测试错误: {e}")
        import traceback
        traceback.print_exc()
        return 1

    return 0


if __name__ == "__main__":
    exit_code = asyncio.run(main())
    sys.exit(exit_code)
