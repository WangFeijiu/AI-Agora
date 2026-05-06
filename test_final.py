"""
最终验证：测试修复后的适配器行为
"""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from dotenv import load_dotenv
load_dotenv()

from backend.adapters import (
    GLMAdapter, MiniMaxAdapter, KimiAdapter,
    ModelConfig, ModelProvider
)


async def test_stream(name, adapter):
    print(f"\n[STREAM] {name}")
    messages = [{"role": "user", "content": "hi"}]
    full = ""
    chunk_count = 0
    got_complete = False
    error = None

    try:
        async for chunk in adapter.stream_generate(messages):
            chunk_count += 1
            full += chunk.chunk
            if chunk.is_complete:
                got_complete = True
    except Exception as e:
        error = f"{type(e).__name__}: {e}"

    print(f"  chunks={chunk_count}, complete={got_complete}, content_len={len(full)}, error={error}")
    return got_complete, error


async def main():
    print("="*60)
    print("最终验证：修复后的适配器行为")
    print("="*60)

    # GLM
    glm = GLMAdapter(ModelConfig(
        model_id="glm-4-plus",
        provider=ModelProvider.GLM,
        api_key=os.getenv("GLM_API_KEY"),
        api_endpoint="https://open.bigmodel.cn/api/paas/v4"
    ))

    # MiniMax
    minimax = MiniMaxAdapter(ModelConfig(
        model_id="MiniMax-M2.5-highspeed",
        provider=ModelProvider.MINIMAX,
        api_key=os.getenv("MINIMAX_API_KEY"),
        api_endpoint="https://api.minimax.chat/v1"
    ))

    # Kimi
    kimi = KimiAdapter(ModelConfig(
        model_id="kimi-k2-thinking",
        provider=ModelProvider.KIMI,
        api_key=os.getenv("KIMI_API_KEY"),
        api_endpoint="https://api.kimi.com/coding"
    ))

    results = {}
    results["GLM"] = await test_stream("GLM-4-plus", glm)
    results["MiniMax"] = await test_stream("MiniMax-M2.5", minimax)
    results["Kimi"] = await test_stream("Kimi-K2-Thinking", kimi)

    print("\n" + "="*60)
    print("最终结论")
    print("="*60)
    for name, (complete, error) in results.items():
        if error:
            print(f"  {name}: FAILED - {error}")
        elif complete:
            print(f"  {name}: PASS - 流正常结束")
        else:
            print(f"  {name}: PARTIAL - 流结束但未收到完成信号")


if __name__ == "__main__":
    asyncio.run(main())
