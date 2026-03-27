#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
简化的辩论功能测试
"""
import requests
import json
import sys
import io
import time

# 设置输出编码为 UTF-8
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')

BACKEND_URL = "http://localhost:8000"

def test_debate_simple():
    """简化的辩论流程测试"""
    print("=" * 80)
    print("开始辩论功能测试（简化版）")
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

    result = response.json()
    session_id = result["sessionId"]
    print(f"✅ 会话创建成功: {session_id}")

    # Step 2: 连接到 SSE 流，等待首轮生成完成
    print("\n[Step 2] 等待首轮生成完成...")
    stream_url = f"{BACKEND_URL}/api/session/{session_id}/stream"
    stream_response = requests.get(stream_url, headers={"Accept": "text/event-stream"}, stream=True)

    first_round_complete = False
    current_event = None
    current_data = None

    print("  连接到首轮生成流...")
    for line in stream_response.iter_lines(decode_unicode=True):
        if not line or line.startswith(":"):
            continue

        if line.startswith("event:"):
            current_event = line.replace("event:", "").strip()
        elif line.startswith("data:"):
            current_data = line.replace("data:", "").strip()

            if current_event and current_data:
                try:
                    data = json.loads(current_data)

                    # 检查状态变化事件
                    if current_event == "state:change":
                        if data.get("to") == "completed":
                            print("  ✅ 首轮生成完成")
                            first_round_complete = True
                            break

                except json.JSONDecodeError:
                    pass

                current_event = None
                current_data = None

    stream_response.close()

    if not first_round_complete:
        print("  ⚠ 首轮生成未完成，但继续测试...")
    else:
        print("  ⏳ 等待 2 秒确保数据保存...")
        time.sleep(2)

    # Step 3: 触发辩论
    print("\n[Step 3] 触发辩论...")
    debate_url = f"{BACKEND_URL}/api/session/{session_id}/debate?mode=sequential"

    headers = {
        "Accept": "text/event-stream",
        "Cache-Control": "no-cache"
    }

    response = requests.get(debate_url, headers=headers, stream=True)
    print(f"辩论请求状态码: {response.status_code}")

    if response.status_code != 200:
        print(f"❌ 辩论请求失败: {response.text}")
        return

    print("✅ 辩论开始")

    # Step 4: 接收辩论事件
    print("\n[Step 4] 接收辩论事件...\n")

    event_count = 0
    chunk_count = 0
    model_end_count = 0
    round_end_count = 0
    max_events = 10000  # 移除限制，等待自然完成

    current_event = None
    current_data = None

    try:
        for line in response.iter_lines(decode_unicode=True):
            if not line or line.startswith(":"):
                continue

            # SSE 格式: event: xxx 然后 data: {...}
            if line.startswith("event:"):
                current_event = line.replace("event:", "").strip()
            elif line.startswith("data:"):
                current_data = line.replace("data:", "").strip()

                # 当我们有了 event 和 data，处理事件
                if current_event and current_data:
                    event_count += 1

                    try:
                        data = json.loads(current_data)

                        # 统计事件类型
                        if current_event == "debate:model:chunk":
                            chunk_count += 1
                            # 每 100 个 chunk 显示一次
                            if chunk_count % 100 == 0:
                                print(f"  📝 已接收 {chunk_count} 个文本块...")

                        elif current_event == "debate:model:end":
                            model_end_count += 1
                            print(f"\n  ✅ 模型结束事件 #{model_end_count}:")
                            print(f"    Model ID: {data.get('modelId')}")
                            print(f"    内容长度: {len(data.get('content', ''))}")

                        elif current_event == "debate:round:end":
                            round_end_count += 1
                            print(f"\n  🏁 轮次结束事件 #{round_end_count}:")
                            print(f"    Round Number: {data.get('roundNumber')}")

                        elif current_event == "debate:complete":
                            print(f"\n  🎉 辩论完成!")
                            print(f"    总轮次: {data.get('totalRounds')}")
                            break

                        elif current_event == "debate:round:start":
                            print(f"\n  🚀 轮次开始: Round {data.get('roundNumber')}")

                        elif current_event == "debate:model:start":
                            print(f"  ▶ 模型开始: {data.get('modelId')}")

                    except json.JSONDecodeError as e:
                        print(f"  ⚠ JSON 解析错误: {current_data[:50]}...")

                    # 重置
                    current_event = None
                    current_data = None

                    if event_count >= max_events:
                        print(f"\n⚠ 达到最大事件数量 ({max_events})，退出")
                        break

    except KeyboardInterrupt:
        print("\n\n⚠ 用户中断测试")
    except Exception as e:
        print(f"\n❌ 错误: {e}")
        import traceback
        traceback.print_exc()

    # 总结
    print("\n" + "=" * 80)
    print("测试总结:")
    print(f"  总事件数: {event_count}")
    print(f"  文本块事件: {chunk_count}")
    print(f"  模型结束事件: {model_end_count}")
    print(f"  轮次结束事件: {round_end_count}")
    print("=" * 80)

if __name__ == "__main__":
    test_debate_simple()
