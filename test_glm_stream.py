"""
完整验证 GLM-4-Flash 流式输出
"""
import asyncio
import os
import sys
import json

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dotenv import load_dotenv
load_dotenv()

from backend.adapters import GLMAdapter, ModelConfig, ModelProvider


async def test():
    adapter = GLMAdapter(ModelConfig(
        model_id="glm-4-flash",
        provider=ModelProvider.GLM,
        api_key=os.getenv("GLM_API_KEY"),
        api_endpoint="https://open.bigmodel.cn/api/paas/v4"
    ))

    messages = [{"role": "user", "content": "用一句话说你好"}]

    chunks = []
    full = ""
    got_complete = False

    async for chunk in adapter.stream_generate(messages):
        chunks.append(chunk)
        full += chunk.chunk
        if chunk.is_complete:
            got_complete = True
            print(f"[COMPLETE] tokens={chunk.token_count}, latency={chunk.metadata.get('latency')}ms")
            print(f"[METADATA] keys={list(chunk.metadata.keys())}")

    print(f"\n总 chunk 数: {len(chunks)}")
    print(f"总内容长度: {len(full)} 字符")
    print(f"收到完成信号: {got_complete}")
    print(f"内容: {repr(full)}")

    # 检查前几个 chunk
    print(f"\n前 5 个 chunk:")
    for i, c in enumerate(chunks[:5]):
        print(f"  {i}: chunk={repr(c.chunk)}, is_complete={c.is_complete}")


if __name__ == "__main__":
    asyncio.run(test())
