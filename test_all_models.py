"""
测试所有 5 个模型并发流式输出
"""
import requests
import json

API_BASE = "http://localhost:8000"

print("=" * 60)
print("测试所有模型并发")
print("=" * 60)

session_resp = requests.post(f"{API_BASE}/api/session", json={
    "question": "用一句话说你好",
    "modelIds": ["glm-4-flash", "MiniMax-M2.5-highspeed", "kimi-k2-thinking", "gpt-5.4", "claude-opus-4-7"],
    "mode": "multi"
})

print(f"创建会话: {session_resp.status_code}")
if session_resp.status_code != 200:
    print(f"失败: {session_resp.text}")
    exit(1)

session_id = session_resp.json()["sessionId"]
print(f"会话 ID: {session_id}")

stream_resp = requests.get(f"{API_BASE}/api/session/{session_id}/stream", stream=True)

results = {}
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
            model_id = data.get("modelId")
            chunk = data.get("chunk", "")
            if chunk:
                if model_id not in results:
                    results[model_id] = {"chunks": 0, "content": "", "error": None}
                results[model_id]["chunks"] += 1
                results[model_id]["content"] += chunk
        elif event_type == "model:stream:error":
            model_id = data.get("modelId")
            error = data.get("error", "")
            if model_id not in results:
                results[model_id] = {"chunks": 0, "content": "", "error": None}
            results[model_id]["error"] = error
        elif event_type == "state:change":
            print(f"[STATE] {data.get('from')} -> {data.get('to')}")

print(f"\n{'='*60}")
print("结果汇总")
print(f"{'='*60}")
for model_id, result in sorted(results.items(), key=lambda x: x[0] or ""):
    status = "PASS" if result["content"] else ("ERROR" if result["error"] else "EMPTY")
    print(f"  {model_id}:")
    print(f"    status: {status}")
    print(f"    chunks: {result['chunks']}")
    print(f"    content_len: {len(result['content'])}")
    if result['error']:
        print(f"    error: {result['error'][:100]}")
