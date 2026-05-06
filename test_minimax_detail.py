"""
详细调试 MiniMax 流式响应每一行
"""
import asyncio
import os
import sys
import json
import httpx

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from dotenv import load_dotenv
load_dotenv()


async def test_minimax_detail():
    print("="*60)
    print("[DETAIL] MiniMax 流式响应逐行分析")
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

    async with httpx.AsyncClient(timeout=30) as client:
        async with client.stream("POST", url, headers=headers, json=payload) as response:
            print(f"状态码: {response.status_code}")

            line_count = 0
            content_found = False
            async for line in response.aiter_lines():
                line_count += 1
                if not line.strip():
                    continue

                print(f"\n行 {line_count}: {line[:300]}")

                if line.startswith("data: "):
                    try:
                        data = json.loads(line[6:])
                        print(f"  解析成功")

                        # 检查所有关键字段
                        for key in ["choices", "usage", "base_resp", "output", "data"]:
                            if key in data:
                                val = data[key]
                                print(f"  [{key}] type={type(val).__name__} value={str(val)[:200]}")

                        # 尝试各种可能的内容路径
                        choices = data.get("choices")
                        if choices and len(choices) > 0:
                            choice = choices[0]
                            print(f"  choice keys: {list(choice.keys())}")
                            if "delta" in choice:
                                print(f"  delta: {choice['delta']}")
                            if "message" in choice:
                                print(f"  message: {choice['message']}")
                            if "text" in choice:
                                print(f"  text: {choice['text']}")

                        # 检查 base_resp 错误
                        base_resp = data.get("base_resp")
                        if base_resp:
                            print(f"  base_resp: {base_resp}")

                        # 检查 output
                        output = data.get("output")
                        if output:
                            print(f"  output: {str(output)[:300]}")

                        if data.get("choices") is None and "usage" in data and not content_found:
                            print("  (此行无内容，跳过)")
                            continue

                        # 标记找到过内容
                        delta = data.get("choices", [{}])[0].get("delta", {}) if data.get("choices") else {}
                        if delta.get("content"):
                            content_found = True
                            print(f"  >>> CONTENT: '{delta['content']}'")

                    except json.JSONDecodeError as e:
                        print(f"  JSON 解析失败: {e}")

                if line_count > 30:
                    print("\n... (截断)")
                    break

            print(f"\n总共 {line_count} 行")


if __name__ == "__main__":
    asyncio.run(test_minimax_detail())
