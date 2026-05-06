"""
测试两个代理模型的流式输出
"""
import requests
import json

API_BASE = "http://localhost:8000"


def test_model(model_id, model_name):
    print(f"\n{'='*60}")
    print(f"[TEST] {model_name}")
    print(f"{'='*60}")

    # 创建会话
    session_resp = requests.post(f"{API_BASE}/api/session", json={
        "question": "用一句话说你好",
        "modelIds": [model_id],
        "mode": "single"
    })

    if session_resp.status_code != 200:
        print(f"  创建会话失败: {session_resp.status_code} {session_resp.text}")
        return False

    session_id = session_resp.json()["sessionId"]

    # 连接 SSE 流
    stream_resp = requests.get(f"{API_BASE}/api/session/{session_id}/stream", stream=True)

    chunks = 0
    content = ""
    errors = []
    states = []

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
                errors.append(data)
            elif event_type == "state:change":
                states.append(f"{data.get('from')} -> {data.get('to')}")

    print(f"  chunks: {chunks}")
    print(f"  content_len: {len(content)}")
    print(f"  content: {content[:100]}")
    print(f"  errors: {len(errors)}")
    for e in errors:
        print(f"    - {e}")
    print(f"  states: {states}")

    return len(content) > 0 and len(errors) == 0


if __name__ == "__main__":
    print("=" * 60)
    print("代理模型流式输出测试")
    print("=" * 60)

    r1 = test_model("claude-opus-4-7", "Claude Opus 4.7")
    r2 = test_model("gpt-5.4", "GPT-5.4")

    print(f"\n{'='*60}")
    print("汇总")
    print(f"{'='*60}")
    print(f"  Claude Opus 4.7: {'PASS' if r1 else 'FAIL'}")
    print(f"  GPT-5.4: {'PASS' if r2 else 'FAIL'}")
