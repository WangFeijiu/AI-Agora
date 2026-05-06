"""
测试更多 Claude 模型名
"""
import asyncio
import httpx

API_KEY = "sk-0RCnvYoioTromhDT7dB0PLyJ6vuiA7OzotMIGZuJ8gjb843g"


async def test_model(model_name, endpoint="/v1/chat/completions"):
    url = f"https://cc.580ai.net{endpoint}"
    headers = {
        "Authorization": f"Bearer {API_KEY}",
        "Content-Type": "application/json"
    }
    payload = {
        "model": model_name,
        "messages": [{"role": "user", "content": "hi"}],
        "max_tokens": 20,
        "stream": False
    }

    try:
        async with httpx.AsyncClient(timeout=15) as client:
            r = await client.post(url, headers=headers, json=payload)
            if r.status_code == 200:
                data = r.json()
                content = data.get("choices", [{}])[0].get("message", {}).get("content", "")
                print(f"  [{model_name}] PASS -> '{content}'")
                return True
            else:
                body = r.text[:150]
                print(f"  [{model_name}] {r.status_code} -> {body}")
                return False
    except Exception as e:
        print(f"  [{model_name}] ERROR: {e}")
        return False


async def main():
    models = [
        "claude-opus-4-6",
        "claude-opus-4-6-thinking",
        "claude-sonnet-4-6",
        "claude-4-6-opus",
        "claude-opus-4",
        "claude-4-opus",
        "claude-sonnet-4",
        "claude-3-7-sonnet",
        "claude-3-5-sonnet",
    ]

    print("=" * 60)
    print("测试 Claude 模型名 (OpenAI 格式)")
    print("=" * 60)

    for m in models:
        await test_model(m)


if __name__ == "__main__":
    asyncio.run(main())
