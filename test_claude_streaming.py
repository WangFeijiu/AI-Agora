"""
测试 3 个 Claude 模型流式输出
"""
import requests
import json

API_BASE = "http://localhost:8000"


def test_model(model_id, model_name):
    session_resp = requests.post(f"{API_BASE}/api/session", json={
        "question": "用一句话说你好",
        "modelIds": [model_id],
        "mode": "single"
    })

    if session_resp.status_code != 200:
        return False, f"创建会话失败: {session_resp.status_code}"

    session_id = session_resp.json()["sessionId"]
    stream_resp = requests.get(f"{API_BASE}/api/session/{session_id}/stream", stream=True)

    chunks = 0
    content = ""
    error = None

    for line in stream_resp.iter_lines():
        if not line:
            continue
        line = line.decode('utf-8')

        if line.startswith("event: "):
            event_type = line[7:]
        elif line.startswith("data: "):
            try:
                data = json.loads(line[6:])
            except:
                continue

            if event_type == "model:stream:chunk":
                chunk = data.get("chunk", "")
                if chunk:
                    chunks += 1
                    content += chunk
            elif event_type == "model:stream:error":
                error = data.get("error", "")

    return len(content) > 0, {"chunks": chunks, "content": content, "error": error}


if __name__ == "__main__":
    models = [
        ("claude-opus-4-6", "Claude Opus 4.6"),
        ("claude-opus-4-6-thinking", "Claude Opus 4.6 Thinking"),
        ("claude-sonnet-4-6", "Claude Sonnet 4.6"),
    ]

    print("=" * 60)
    print("Claude 模型流式输出测试")
    print("=" * 60)

    for model_id, name in models:
        ok, result = test_model(model_id, name)
        print(f"\n{name}:")
        if ok:
            print(f"  PASS - {result['chunks']} chunks, {len(result['content'])} chars")
            print(f"  Content: {result['content'][:80]}")
        elif result.get("error"):
            print(f"  FAIL - {result['error'][:100]}")
        else:
            print(f"  FAIL - no content")
