"""
尝试不同的 Claude 模型名
"""
import asyncio
import httpx
import json

API_KEY = "sk-0RCnvYoioTromhDT7dB0PLyJ6vuiA7OzotMIGZuJ8gjb843g"

# 尝试 Anthropic 格式
async def test_anthropic(model_name):
    print(f"\n[Anthropic] model={model_name}")
    url = "https://cc.580ai.net/v1/messages"
    headers = {
        "x-api-key": API_KEY,
        "anthropic-version": "2023-06-01",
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
            print(f"  status={r.status_code}")
            if r.status_code == 200:
                data = r.json()
                content = data.get("content", [{}])[0].get("text", "")
                print(f"  [PASS] content='{content}'")
                return True
            else:
                print(f"  body={r.text[:200]}")
                return False
    except Exception as e:
        print(f"  [ERROR] {e}")
        return False


# 尝试 OpenAI 格式
async def test_openai(model_name):
    print(f"\n[OpenAI] model={model_name}")
    url = "https://cc.580ai.net/v1/chat/completions"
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
            print(f"  status={r.status_code}")
            if r.status_code == 200:
                data = r.json()
                content = data.get("choices", [{}])[0].get("message", {}).get("content", "")
                print(f"  [PASS] content='{content}'")
                return True
            else:
                print(f"  body={r.text[:200]}")
                return False
    except Exception as e:
        print(f"  [ERROR] {e}")
        return False


async def main():
    models = [
        "claude-opus-4-7",
        "claude-opus-4",
        "claude-3-opus-20240229",
        "claude-3-opus",
        "claude-3-5-sonnet-20241022",
        "claude-3-5-sonnet",
    ]

    print("=" * 60)
    print("尝试不同的 Claude 模型名")
    print("=" * 60)

    for m in models:
        ok_a = await test_anthropic(m)
        if ok_a:
            print(f"  >> Anthropic 格式可用: {m}")
            continue
        ok_o = await test_openai(m)
        if ok_o:
            print(f"  >> OpenAI 格式可用: {m}")


if __name__ == "__main__":
    asyncio.run(main())
