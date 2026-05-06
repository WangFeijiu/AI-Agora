"""
测试已配置模型的 API 连通性
测试 GLM-5.1、MiniMax M2.5、Kimi K2 Thinking
"""
import asyncio
import os
import sys

# 确保项目根目录在 Python 路径中
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from dotenv import load_dotenv
load_dotenv()

from backend.adapters import (
    GLMAdapter, MiniMaxAdapter, KimiAdapter,
    ModelConfig, ModelProvider
)


async def test_model_health(name, adapter):
    """测试模型健康检查"""
    print(f"\n{'='*60}")
    print(f"[HEALTH] 测试 {name}")
    try:
        result = await adapter.health_check()
        print(f"  状态: {result.get('status')}")
        print(f"  延迟: {result.get('latency', 'N/A')}ms")
        if result.get('error'):
            print(f"  错误: {result.get('error')}")
        return result.get('status') == 'healthy'
    except Exception as e:
        print(f"  [ERROR] {type(e).__name__}: {e}")
        return False


async def test_model_stream(name, adapter):
    """测试模型流式输出"""
    print(f"\n[STREAM] 测试 {name}")
    messages = [{"role": "user", "content": "用一句话说你好"}]

    try:
        full_content = ""
        chunk_count = 0
        is_complete = False

        async for chunk in adapter.stream_generate(messages):
            chunk_count += 1
            full_content += chunk.chunk
            if chunk.is_complete:
                is_complete = True
                print(f"  收到完成信号，共 {chunk_count} 个 chunk")
                print(f"  总内容长度: {len(full_content)} 字符")
                print(f"  内容预览: {full_content[:100]}...")

        if not is_complete:
            print(f"  [WARN] 未收到完成信号，但流已结束")
            print(f"  总内容长度: {len(full_content)} 字符")
            print(f"  内容预览: {full_content[:100]}...")

        return len(full_content) > 0
    except Exception as e:
        print(f"  [ERROR] {type(e).__name__}: {e}")
        return False


async def main():
    print("=" * 60)
    print("模型 API 连通性测试")
    print("=" * 60)

    # 获取 API Keys
    glm_key = os.getenv("GLM_API_KEY")
    minimax_key = os.getenv("MINIMAX_API_KEY")
    kimi_key = os.getenv("KIMI_API_KEY")

    print(f"\nGLM_API_KEY: {'已设置' if glm_key else '未设置'}")
    print(f"MINIMAX_API_KEY: {'已设置' if minimax_key else '未设置'}")
    print(f"KIMI_API_KEY: {'已设置' if kimi_key else '未设置'}")

    adapters = []

    if glm_key:
        adapters.append(("GLM-5.1", GLMAdapter(ModelConfig(
            model_id="glm-5.1",
            provider=ModelProvider.GLM,
            api_key=glm_key,
            api_endpoint="https://open.bigmodel.cn/api/paas/v4"
        ))))

    if minimax_key:
        adapters.append(("MiniMax-M2.5-highspeed", MiniMaxAdapter(ModelConfig(
            model_id="MiniMax-M2.5-highspeed",
            provider=ModelProvider.MINIMAX,
            api_key=minimax_key,
            api_endpoint="https://api.minimax.chat/v1"
        ))))

    if kimi_key:
        adapters.append(("Kimi-K2-Thinking", KimiAdapter(ModelConfig(
            model_id="kimi-k2-thinking",
            provider=ModelProvider.KIMI,
            api_key=kimi_key,
            api_endpoint="https://api.kimi.com/coding"
        ))))

    if not adapters:
        print("\n[ERROR] 没有配置任何 API Key，无法进行测试")
        return

    # 测试健康检查
    print("\n" + "=" * 60)
    print("阶段 1: 健康检查")
    print("=" * 60)
    health_results = {}
    for name, adapter in adapters:
        health_results[name] = await test_model_health(name, adapter)

    # 测试流式输出
    print("\n" + "=" * 60)
    print("阶段 2: 流式输出测试")
    print("=" * 60)
    stream_results = {}
    for name, adapter in adapters:
        stream_results[name] = await test_model_stream(name, adapter)

    # 汇总
    print("\n" + "=" * 60)
    print("测试结果汇总")
    print("=" * 60)
    all_pass = True
    for name, adapter in adapters:
        health = "PASS" if health_results[name] else "FAIL"
        stream = "PASS" if stream_results[name] else "FAIL"
        status = "OK" if health_results[name] and stream_results[name] else "FAILED"
        if status == "FAILED":
            all_pass = False
        print(f"  {name}: 健康={health}, 流式={stream} => {status}")

    print(f"\n{'='*60}")
    if all_pass:
        print("所有模型测试通过")
    else:
        print("部分模型测试失败，需要修复")
    print(f"{'='*60}")


if __name__ == "__main__":
    asyncio.run(main())
