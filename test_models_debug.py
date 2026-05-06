"""
调试脚本：精确定位 MiniMax 和 GLM 的问题
"""
import asyncio
import os
import sys
import json
import httpx

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from dotenv import load_dotenv
load_dotenv()


async def test_minimax_raw():
    """直接测试 MiniMax API 原始响应"""
    print("\n" + "="*60)
    print("[DEBUG] MiniMax 原始 API 测试")
    print("="*60)

    api_key = os.getenv("MINIMAX_API_KEY")
    url = "https://api.minimax.chat/v1/text/chatcompletion_v2"
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json"
    }
    payload = {
        "model": "MiniMax-M2.5-highspeed",
        "messages": [{"role": "user", "content": "用一句话说你好"}],
        "max_tokens": 50,
        "stream": True
    }

    try:
        async with httpx.AsyncClient(timeout=30) as client:
            async with client.stream("POST", url, headers=headers, json=payload) as response:
                print(f"  状态码: {response.status_code}")
                print(f"  Headers: {dict(response.headers)}")

                line_count = 0
                async for line in response.aiter_lines():
                    line_count += 1
                    if line.strip():
                        print(f"  行 {line_count}: {line[:200]}")

                        if line.startswith("data: "):
                            try:
                                data = json.loads(line[6:])
                                print(f"    -> 解析: {json.dumps(data, ensure_ascii=False)[:300]}")

                                # 检查 choices 结构
                                choices = data.get("choices")
                                print(f"    -> choices type: {type(choices)}, value: {choices}")

                                if choices:
                                    choice = choices[0]
                                    delta = choice.get("delta", {})
                                    content = delta.get("content", "")
                                    print(f"    -> content: '{content}'")

                            except json.JSONDecodeError as e:
                                print(f"    -> JSON 解析失败: {e}")

                        if line_count >= 10:
                            print("  ... (截断)")
                            break
    except Exception as e:
        print(f"  [ERROR] {type(e).__name__}: {e}")
        import traceback
        traceback.print_exc()


async def test_glm_raw():
    """直接测试 GLM API 原始响应"""
    print("\n" + "="*60)
    print("[DEBUG] GLM 原始 API 测试")
    print("="*60)

    api_key = os.getenv("GLM_API_KEY")
    url = "https://open.bigmodel.cn/api/paas/v4/chat/completions"
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json"
    }
    payload = {
        "model": "glm-5.1",
        "messages": [{"role": "user", "content": "用一句话说你好"}],
        "max_tokens": 50,
        "stream": True
    }

    try:
        async with httpx.AsyncClient(timeout=30) as client:
            async with client.stream("POST", url, headers=headers, json=payload) as response:
                print(f"  状态码: {response.status_code}")
                print(f"  Headers: {dict(response.headers)}")

                if response.status_code != 200:
                    body = await response.aread()
                    print(f"  响应体: {body.decode()[:500]}")
                    return

                line_count = 0
                async for line in response.aiter_lines():
                    line_count += 1
                    if line.strip():
                        print(f"  行 {line_count}: {line[:200]}")

                        if line.startswith("data: "):
                            try:
                                data = json.loads(line[6:])
                                print(f"    -> 解析: {json.dumps(data, ensure_ascii=False)[:300]}")

                                choices = data.get("choices")
                                print(f"    -> choices type: {type(choices)}, value: {choices}")

                            except json.JSONDecodeError as e:
                                print(f"    -> JSON 解析失败: {e}")

                        if line_count >= 10:
                            print("  ... (截断)")
                            break
    except Exception as e:
        print(f"  [ERROR] {type(e).__name__}: {e}")
        import traceback
        traceback.print_exc()


async def main():
    await test_minimax_raw()
    await test_glm_raw()


if __name__ == "__main__":
    asyncio.run(main())
