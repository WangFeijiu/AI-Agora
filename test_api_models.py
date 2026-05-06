"""
通过后端的 /api/session 端点测试 MiniMax 流式输出
"""
import requests
import json
import time

# 1. 创建会话
print("=" * 60)
print("测试后端 MiniMax 流式输出")
print("=" * 60)

session_resp = requests.post("http://localhost:8000/api/session", json={
    "question": "用一句话说你好",
    "modelIds": ["glm-4-flash", "MiniMax-M2.5-highspeed", "kimi-k2-thinking"],
    "mode": "single"
})

if session_resp.status_code != 200:
    print(f"创建会话失败: {session_resp.status_code} {session_resp.text}")
    exit(1)

session = session_resp.json()
session_id = session["sessionId"]
print(f"会话 ID: {session_id}")

# 2. 连接 SSE 流
print("\n开始接收 SSE 流...\n")
stream_resp = requests.get(f"http://localhost:8000/api/session/{session_id}/stream", stream=True)

chunk_count = 0
content_received = ""
for line in stream_resp.iter_lines():
    if not line:
        continue
    line = line.decode('utf-8')

    if line.startswith("event: "):
        event_type = line[7:]
    elif line.startswith("data: "):
        data_str = line[6:]
        try:
            data = json.loads(data_str)
        except json.JSONDecodeError:
            continue

        if event_type == "model:stream:chunk":
            chunk = data.get("chunk", "")
            if chunk:
                chunk_count += 1
                content_received += chunk
                try:
                    print(chunk, end="", flush=True)
                except UnicodeEncodeError:
                    print("[emoji]", end="", flush=True)
        elif event_type == "model:stream:error":
            print(f"\n\n[ERROR] {data}")
            break
        elif event_type == "state:change":
            print(f"\n\n[STATE] {data.get('from')} -> {data.get('to')}")

print(f"\n\n{'='*60}")
print(f"总计: {chunk_count} 个 chunk, {len(content_received)} 字符")
if content_received:
    print(f"内容: '{content_received}'")
    print("[PASS] MiniMax 流式输出正常")
else:
    print("[FAIL] 无内容返回")
