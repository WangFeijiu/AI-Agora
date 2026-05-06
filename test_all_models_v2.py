"""
测试所有模型并发流式输出 - 写到文件避免编码问题
"""
import requests
import json

API_BASE = "http://localhost:8000"

session_resp = requests.post(f"{API_BASE}/api/session", json={
    "question": "用一句话说你好",
    "modelIds": ["glm-4-flash", "MiniMax-M2.5-highspeed", "kimi-k2-thinking", "gpt-5.4", "claude-opus-4-7"],
    "mode": "multi"
})

session_id = session_resp.json()["sessionId"]

stream_resp = requests.get(f"{API_BASE}/api/session/{session_id}/stream", stream=True)

results = {}
state_changes = []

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
            if model_id:
                chunk = data.get("chunk", "")
                if model_id not in results:
                    results[model_id] = {"chunks": 0, "content": "", "error": None}
                results[model_id]["chunks"] += 1
                results[model_id]["content"] += chunk
        elif event_type == "model:stream:error":
            model_id = data.get("modelId")
            error = data.get("error", "")
            if model_id:
                if model_id not in results:
                    results[model_id] = {"chunks": 0, "content": "", "error": None}
                results[model_id]["error"] = error
        elif event_type == "state:change":
            state_changes.append(f"{data.get('from')} -> {data.get('to')}")

# 写入文件
with open("test_results.json", "w", encoding="utf-8") as f:
    json.dump({"results": results, "states": state_changes}, f, ensure_ascii=False, indent=2)

# 简单输出
print("Results saved to test_results.json")
for model_id, result in results.items():
    if result["content"]:
        print(f"  {model_id}: PASS ({result['chunks']} chunks, {len(result['content'])} chars)")
    elif result["error"]:
        print(f"  {model_id}: ERROR - {result['error'][:80]}")
    else:
        print(f"  {model_id}: EMPTY")
