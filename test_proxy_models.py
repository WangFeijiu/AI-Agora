"""
测试代理模型接口连通性
https://cc.580ai.net
"""
import asyncio
import httpx


async def test_proxy_anthropic():
    """测试 Claude Opus 4.7 代理 (Anthropic 格式)"""
    print("=" * 60)
    print("[TEST] Claude Opus 4.7 (Anthropic 格式)")
    print("Endpoint: https://cc.580ai.net/v1/messages")
    print("=" * 60)

    url = "https://cc.580ai.net/v1/messages"
    # 无 Key 测试
    headers = {
        "x-api-key": "test-key",
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json"
    }
    payload = {
        "model": "claude-opus-4-7",
        "messages": [{"role": "user", "content": "hi"}],
        "max_tokens": 10,
        "stream": False
    }

    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.post(url, headers=headers, json=payload)
            print(f"  状态码: {response.status_code}")
            body = response.text[:500]
            print(f"  响应: {body}")

            if response.status_code == 401:
                print("  [INFO] 接口正常，需要有效 API Key")
            elif response.status_code == 200:
                print("  [PASS] 接口正常且有响应")
            else:
                print(f"  [WARN] 接口返回 {response.status_code}")

    except Exception as e:
        print(f"  [ERROR] {type(e).__name__}: {e}")


async def test_proxy_openai():
    """测试 GPT-5.4 代理 (OpenAI 格式)"""
    print("\n" + "=" * 60)
    print("[TEST] GPT-5.4 (OpenAI 格式)")
    print("Endpoint: https://cc.580ai.net/v1/chat/completions")
    print("=" * 60)

    url = "https://cc.580ai.net/v1/chat/completions"
    headers = {
        "Authorization": "Bearer test-key",
        "Content-Type": "application/json"
    }
    payload = {
        "model": "gpt-5.4",
        "messages": [{"role": "user", "content": "hi"}],
        "max_tokens": 10,
        "stream": False
    }

    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.post(url, headers=headers, json=payload)
            print(f"  状态码: {response.status_code}")
            body = response.text[:500]
            print(f"  响应: {body}")

            if response.status_code == 401:
                print("  [INFO] 接口正常，需要有效 API Key")
            elif response.status_code == 200:
                print("  [PASS] 接口正常且有响应")
            else:
                print(f"  [WARN] 接口返回 {response.status_code}")

    except Exception as e:
        print(f"  [ERROR] {type(e).__name__}: {e}")


async def test_proxy_models_list():
    """测试代理的模型列表接口"""
    print("\n" + "=" * 60)
    print("[TEST] 代理模型列表")
    print("=" * 60)

    url = "https://cc.580ai.net/v1/models"
    headers = {"Authorization": "Bearer test-key"}

    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.get(url, headers=headers)
            print(f"  状态码: {response.status_code}")
            if response.status_code == 200:
                data = response.json()
                models = data.get("data", [])
                print(f"  可用模型数: {len(models)}")
                for m in models[:5]:
                    print(f"    - {m.get('id')}")
            else:
                print(f"  响应: {response.text[:200]}")
    except Exception as e:
        print(f"  [ERROR] {type(e).__name__}: {e}")


async def main():
    await test_proxy_anthropic()
    await test_proxy_openai()
    await test_proxy_models_list()

    print("\n" + "=" * 60)
    print("汇总")
    print("=" * 60)
    print("两个代理接口已在后端注册（main.py）")
    print("请在 .env 填入 API Key 后生效")


if __name__ == "__main__":
    asyncio.run(main())
