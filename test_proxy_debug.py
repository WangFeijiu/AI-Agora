"""
直接调试两个代理的原始响应
"""
import asyncio
import httpx
import json

API_KEY = "sk-0RCnvYoioTromhDT7dB0PLyJ6vuiA7OzotMIGZuJ8gjb843g"


async def test_claude_stream():
    print("=" * 60)
    print("[DEBUG] Claude Opus 4.7 原始流式响应")
    print("=" * 60)

    url = "https://cc.580ai.net/v1/messages"
    headers = {
        "x-api-key": API_KEY,
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json"
    }
    payload = {
        "model": "claude-opus-4-7",
        "messages": [{"role": "user", "content": "hi"}],
        "max_tokens": 50,
        "temperature": 0.7,
        "stream": True
    }

    try:
        async with httpx.AsyncClient(timeout=30) as client:
            async with client.stream("POST", url, headers=headers, json=payload) as response:
                print(f"  状态码: {response.status_code}")

                # 先读取错误响应体
                if response.status_code != 200:
                    await response.aread()
                    print(f"  错误体: {response.text[:500]}")
                    return

                line_count = 0
                async for line in response.aiter_lines():
                    line_count += 1
                    if line.strip():
                        print(f"  行 {line_count}: {line[:200]}")
                        if line_count >= 10:
                            print("  ...")
                            break

    except Exception as e:
        print(f"  [ERROR] {type(e).__name__}: {e}")


async def test_gpt_stream():
    print("\n" + "=" * 60)
    print("[DEBUG] GPT-5.4 原始流式响应")
    print("=" * 60)

    url = "https://cc.580ai.net/v1/chat/completions"
    headers = {
        "Authorization": f"Bearer {API_KEY}",
        "Content-Type": "application/json"
    }
    payload = {
        "model": "gpt-5.4",
        "messages": [{"role": "user", "content": "hi"}],
        "max_tokens": 50,
        "temperature": 0.7,
        "stream": True
    }

    try:
        async with httpx.AsyncClient(timeout=30) as client:
            async with client.stream("POST", url, headers=headers, json=payload) as response:
                print(f"  状态码: {response.status_code}")

                if response.status_code != 200:
                    await response.aread()
                    print(f"  错误体: {response.text[:500]}")
                    return

                line_count = 0
                async for line in response.aiter_lines():
                    line_count += 1
                    if line.strip():
                        print(f"  行 {line_count}: {line[:200]}")
                        if line_count >= 10:
                            print("  ...")
                            break

    except Exception as e:
        print(f"  [ERROR] {type(e).__name__}: {e}")


async def test_claude_non_stream():
    """非流式测试"""
    print("\n" + "=" * 60)
    print("[DEBUG] Claude Opus 4.7 非流式")
    print("=" * 60)

    url = "https://cc.580ai.net/v1/messages"
    headers = {
        "x-api-key": API_KEY,
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json"
    }
    payload = {
        "model": "claude-opus-4-7",
        "messages": [{"role": "user", "content": "hi"}],
        "max_tokens": 50,
        "stream": False
    }

    try:
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.post(url, headers=headers, json=payload)
            print(f"  状态码: {response.status_code}")
            print(f"  响应: {response.text[:500]}")
    except Exception as e:
        print(f"  [ERROR] {type(e).__name__}: {e}")


async def test_gpt_non_stream():
    """非流式测试"""
    print("\n" + "=" * 60)
    print("[DEBUG] GPT-5.4 非流式")
    print("=" * 60)

    url = "https://cc.580ai.net/v1/chat/completions"
    headers = {
        "Authorization": f"Bearer {API_KEY}",
        "Content-Type": "application/json"
    }
    payload = {
        "model": "gpt-5.4",
        "messages": [{"role": "user", "content": "hi"}],
        "max_tokens": 50,
        "stream": False
    }

    try:
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.post(url, headers=headers, json=payload)
            print(f"  状态码: {response.status_code}")
            print(f"  响应: {response.text[:500]}")
    except Exception as e:
        print(f"  [ERROR] {type(e).__name__}: {e}")


async def main():
    await test_claude_stream()
    await test_gpt_stream()
    await test_claude_non_stream()
    await test_gpt_non_stream()


if __name__ == "__main__":
    asyncio.run(main())
