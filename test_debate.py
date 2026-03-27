"""
测试辩论功能的完整流程
"""
import requests
import time
import json
import re

BACKEND_URL = "http://localhost:8000"

def parse_sse_event(lines):
    """解析 SSE 事件"""
    event_type = "message"
    data = ""

    for line in lines:
        if line.startswith("event:"):
            event_type = line[6:].strip()
        elif line.startswith("data:"):
            data = line[5:].strip()

    return event_type, data

def test_debate_flow():
    print("=" * 80)
    print("开始测试辩论功能")
    print("=" * 80)

    # Step 1: 创建会话
    print("\n[Step 1] 创建会话...")
    response = requests.post(
        f"{BACKEND_URL}/api/session",
        json={
            "question": "What is the best programming language for beginners?",
            "modelIds": ["glm-4", "kimi-k2-thinking"]
        }
    )
    print(f"状态码: {response.status_code}")
    session_data = response.json()
    session_id = session_data["sessionId"]
    print(f"会话 ID: {session_id}")

    # Step 2: 连接 SSE 流接收第一轮回答
    print("\n[Step 2] 等待第一轮回答生成...")
    sse_url = f"{BACKEND_URL}/api/session/{session_id}/stream"
    print(f"SSE URL: {sse_url}")

    headers = {'Accept': 'text/event-stream'}
    response = requests.get(sse_url, headers=headers, stream=True)

    model_completed = set()
    buffer = []

    for line in response.iter_lines(decode_unicode=True):
        if not line:
            # 空行表示事件结束
            if buffer:
                event_type, data = parse_sse_event(buffer)
                if event_type == "model:stream:end":
                    try:
                        parsed_data = json.loads(data)
                        model_id = parsed_data.get("modelId")
                        print(f"  ✓ {model_id} 完成")
                        model_completed.add(model_id)

                        if len(model_completed) >= 2:
                            print(f"  所有模型完成，共 {len(model_completed)} 个")
                            break
                    except:
                        pass
                buffer = []
        else:
            buffer.append(line)

    # 等待一下确保数据保存
    time.sleep(1)

    # Step 3: 触发辩论
    print("\n[Step 3] 触发辩论...")
    debate_url = f"{BACKEND_URL}/api/session/{session_id}/debate?mode=sequential"
    print(f"辩论 URL: {debate_url}")

    headers = {'Accept': 'text/event-stream'}
    response = requests.get(debate_url, headers=headers, stream=True)
    print(f"辩论响应状态码: {response.status_code}")
    print(f"响应头: {dict(response.headers)}")

    if response.status_code != 200:
        print(f"错误: {response.text}")
        return

    # 读取 SSE 流
    print("\n[Step 4] 接收辩论事件...")
    event_count = 0
    buffer = []

    try:
        for line in response.iter_lines(decode_unicode=True):
            if not line:
                # 空行表示事件结束
                if buffer:
                    event_type, data = parse_sse_event(buffer)
                    event_count += 1
                    print(f"  事件 #{event_count}: {event_type}")

                    if data:
                        try:
                            parsed_data = json.loads(data)
                            print(f"    数据: {json.dumps(parsed_data, ensure_ascii=False)[:100]}...")
                        except:
                            print(f"    数据: {data[:100]}...")

                    if event_type == "debate:complete":
                        print("\n✓ 辩论完成！")
                        break

                    buffer = []

                    # 安全退出：最多接收 100 个事件
                    if event_count >= 100:
                        print("\n⚠ 达到最大事件数，退出")
                        break
            else:
                buffer.append(line)

    except Exception as e:
        print(f"\n✗ 错误: {e}")

    print(f"\n总共接收到 {event_count} 个事件")
    print("=" * 80)

if __name__ == "__main__":
    try:
        test_debate_flow()
    except KeyboardInterrupt:
        print("\n用户中断")
    except Exception as e:
        print(f"\n测试失败: {e}")
        import traceback
        traceback.print_exc()
