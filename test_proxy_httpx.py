"""
用 httpx 直接测试代理，排查 429 原因
"""
import asyncio
import httpx
import json

API_KEY = "sk-0RCnvYoioTromhDT7dB0PLyJ6vuiA7OzotMIGZuJ8gjb843g"

async def test_gpt_with_httpx():
    print("=" * 60)
    print("[TEST] GPT-5.4 via httpx (same as adapter)")
    print("=" * 60)

    url = "https://cc.580ai.net/v1/chat/completions"
    headers = {
        "Authorization": f"Bearer {API_KEY}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": "gpt-5.4",
        "messages": [
            {"role": "system", "content": "你是一个助手"},
            {"role": "user", "content": "hi"}
        ],
        "temperature": 0.7,
        "max_tokens": 4096,
        "stream": True
    }

    try:
        async with httpx.AsyncClient(timeout=30) as client:
            async with client.stream("POST", url, headers=headers, json=payload) as response:
                print(f"  status: {response.status_code}")
                print(f"  headers: {dict(response.headers)}")

                if response.status_code >= 400:
                    await response.aread()
                    print(f"  body: '{response.text}'")
                    return False

                chunks = 0
                async for line in response.aiter_lines():
                    if line.strip():
                        chunks += 1
                        if chunks <= 3:
                            print(f"  line: {line[:150]}")

                print(f"  total chunks: {chunks}")
                return chunks > 0

    except Exception as e:
        print(f"  ERROR: {type(e).__name__}: {e}")
        return False


async def test_gpt_with_curl_ua():
    print("\n" + "=" * 60)
    print("[TEST] GPT-5.4 with curl User-Agent")
    print("=" * 60)

    url = "https://cc.580ai.net/v1/chat/completions"
    headers = {
        "Authorization": f"Bearer {API_KEY}",
        "Content-Type": "application/json",
        "User-Agent": "curl/7.68.0",
    }
    payload = {
        "model": "gpt-5.4",
        "messages": [
            {"role": "system", "content": "你是一个助手"},
            {"role": "user", "content": "hi"}
        ],
        "temperature": 0.7,
        "max_tokens": 4096,
        "stream": True
    }

    try:
        async with httpx.AsyncClient(timeout=30) as client:
            async with client.stream("POST", url, headers=headers, json=payload) as response:
                print(f"  status: {response.status_code}")
                if response.status_code >= 400:
                    await response.aread()
                    print(f"  body: '{response.text}'")
                    return False

                chunks = 0
                async for line in response.aiter_lines():
                    if line.strip():
                        chunks += 1
                print(f"  total chunks: {chunks}")
                return chunks > 0
    except Exception as e:
        print(f"  ERROR: {e}")
        return False


async def test_gpt_without_stream():
    print("\n" + "=" * 60)
    print("[TEST] GPT-5.4 non-stream via httpx")
    print("=" * 60)

    url = "https://cc.580ai.net/v1/chat/completions"
    headers = {
        "Authorization": f"Bearer {API_KEY}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": "gpt-5.4",
        "messages": [
            {"role": "system", "content": "你是一个助手"},
            {"role": "user", "content": "hi"}
        ],
        "temperature": 0.7,
        "max_tokens": 4096,
        "stream": False
    }

    try:
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.post(url, headers=headers, json=payload)
            print(f"  status: {response.status_code}")
            print(f"  body: {response.text[:300]}")
            return response.status_code == 200
    except Exception as e:
        print(f"  ERROR: {e}")
        return False


async def main():
    r1 = await test_gpt_with_httpx()
    r2 = await test_gpt_with_curl_ua()
    r3 = await test_gpt_without_stream()

    print(f"\n{'='*60}")
    print("Summary")
    print(f"{'='*60}")
    print(f"  httpx default UA: {'PASS' if r1 else 'FAIL'}")
    print(f"  curl UA: {'PASS' if r2 else 'FAIL'}")
    print(f"  non-stream: {'PASS' if r3 else 'FAIL'}")


if __name__ == "__main__":
    asyncio.run(main())
