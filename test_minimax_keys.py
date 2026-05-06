"""
测试两个 MiniMax API Key
"""
import asyncio
import httpx
import json

async def test_key(api_key, name):
    print(f"\n{'='*60}")
    print(f"[TEST] {name}")
    print(f"Key: {api_key[:20]}...")
    print(f"{'='*60}")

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

                line_count = 0
                content_received = ""
                got_content = False
                has_error = False

                async for line in response.aiter_lines():
                    line_count += 1
                    if not line.strip():
                        continue

                    if line.startswith("data: "):
                        try:
                            data = json.loads(line[6:])

                            # 检查余额错误
                            base_resp = data.get("base_resp")
                            if base_resp and base_resp.get("status_code") != 0:
                                print(f"  [ERROR] base_resp: {base_resp}")
                                has_error = True
                                break

                            choices = data.get("choices")
                            if choices and len(choices) > 0:
                                delta = choices[0].get("delta", {})
                                content = delta.get("content", "")
                                if content:
                                    content_received += content
                                    got_content = True
                                    print(f"  content: '{content}'")

                                finish = choices[0].get("finish_reason")
                                if finish:
                                    print(f"  finish_reason: {finish}")

                        except json.JSONDecodeError:
                            pass

                    if line_count > 30:
                        print("  ... (截断)")
                        break

                print(f"  总内容: '{content_received}'")
                if got_content and not has_error:
                    print(f"  [PASS] Key 有效，返回了内容")
                    return True
                elif has_error:
                    print(f"  [FAIL] API 返回错误")
                    return False
                else:
                    print(f"  [FAIL] 无内容返回")
                    return False

    except Exception as e:
        print(f"  [FAIL] {type(e).__name__}: {e}")
        return False


async def main():
    key1 = "sk-api-NEaO8ix-EthI7zZc750_n_tXiAuabf9se0E98AjWW33-ijNvSdT4nU4XsIZcOsIw2Ga_28tkzhcIU7LEtnUP_eI0KDdNgmV3rz03aVB6_FLJEJf5EW2uRPo"
    key2 = "sk-cp-AYD-Y2RBF3gAZ3YmTwPuLlAMYmZXvuLmL9GoIJcHJDwvAPh5N9TqhYciBiEdHo0bWyopRwbgYY4TaIjszM4W0WVPLj-3wv3FrugOPlC2NmhhoOpaCe0tAqA"

    result1 = await test_key(key1, "Key 1")
    result2 = await test_key(key2, "Key 2")

    print(f"\n{'='*60}")
    print("汇总")
    print(f"{'='*60}")
    print(f"  Key 1: {'PASS' if result1 else 'FAIL'}")
    print(f"  Key 2: {'PASS' if result2 else 'FAIL'}")

    if result1:
        print(f"\n  使用 Key 1")
    elif result2:
        print(f"\n  使用 Key 2")
    else:
        print(f"\n  两个 Key 都无效")


if __name__ == "__main__":
    asyncio.run(main())
