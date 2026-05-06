"""
测试两个 GLM API Key
"""
import asyncio
import httpx
import json

async def test_key(api_key, name):
    print(f"\n{'='*60}")
    print(f"[TEST] {name}")
    print(f"Key: {api_key[:30]}...")
    print(f"{'='*60}")

    # 测试几个可能的模型名
    models = ["glm-4-plus", "glm-4", "glm-4-flash", "glm-4v", "chatglm_pro"]

    for model_name in models:
        url = "https://open.bigmodel.cn/api/paas/v4/chat/completions"
        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json"
        }
        payload = {
            "model": model_name,
            "messages": [{"role": "user", "content": "用一句话说你好"}],
            "max_tokens": 20,
            "stream": False
        }

        try:
            async with httpx.AsyncClient(timeout=15) as client:
                response = await client.post(url, headers=headers, json=payload)

                if response.status_code == 200:
                    data = response.json()
                    content = data.get("choices", [{}])[0].get("message", {}).get("content", "")
                    print(f"  [{model_name}] PASS -> '{content}'")
                    return model_name, True
                else:
                    body = response.text
                    # 尝试解码
                    for enc in ['utf-8', 'gbk', 'latin-1']:
                        try:
                            decoded = body.encode('latin-1').decode(enc)
                            if decoded:
                                print(f"  [{model_name}] FAIL {response.status_code}: {decoded[:100]}")
                                break
                        except:
                            pass
                    else:
                        print(f"  [{model_name}] FAIL {response.status_code}: {body[:100]}")

        except Exception as e:
            print(f"  [{model_name}] ERROR: {type(e).__name__}: {e}")

    return None, False


async def main():
    key1 = "d65551d6738b4268855eea3287682732.EvH6vvXLaf6bW0iH"
    key2 = "bcb4f2867d6c4979ab79d241cae803d8.fWAm0ORvtmpU9YDV"

    model1, ok1 = await test_key(key1, "Key 1 (旧)")
    model2, ok2 = await test_key(key2, "Key 2 (新)")

    print(f"\n{'='*60}")
    print("汇总")
    print(f"{'='*60}")
    print(f"  Key 1: {'PASS' if ok1 else 'FAIL'} (模型: {model1})")
    print(f"  Key 2: {'PASS' if ok2 else 'FAIL'} (模型: {model2})")

    if ok2:
        print(f"\n  使用 Key 2，模型名: {model2}")
    elif ok1:
        print(f"\n  使用 Key 1，模型名: {model1}")
    else:
        print(f"\n  两个 Key 都无效")


if __name__ == "__main__":
    asyncio.run(main())
