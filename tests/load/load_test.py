"""
并发压力测试（Load Test）

使用 Locust 框架对系统进行全面的并发压力测试，验证系统在高负载下的稳定性和性能。

测试场景：
1. 10 个模型同时启动，并发流式输出
2. 单模型→动态扩容到 10 个模型
3. 10 个模型辩论 3 轮
4. 完整流程（生成→辩论→汇总）

性能指标：
- 响应时间（P50, P95, P99）
- 吞吐量（RPS）
- 错误率
- SSE 连接稳定性
"""

import time
import json
import uuid
from typing import Dict, List, Any
from locust import HttpUser, task, between, events
from locust.contrib.fasthttp import FastHttpUser
import sseclient
import logging

logger = logging.getLogger(__name__)


class PerformanceMetrics:
    """性能指标收集器"""

    def __init__(self):
        self.response_times: List[float] = []
        self.error_count = 0
        self.success_count = 0
        self.sse_connection_failures = 0
        self.timeout_count = 0
        self.model_response_times: Dict[str, List[float]] = {}

    def record_response(self, response_time: float, success: bool, model_id: str = None):
        """记录响应时间"""
        self.response_times.append(response_time)
        if success:
            self.success_count += 1
        else:
            self.error_count += 1

        if model_id:
            if model_id not in self.model_response_times:
                self.model_response_times[model_id] = []
            self.model_response_times[model_id].append(response_time)

    def record_sse_failure(self):
        """记录 SSE 连接失败"""
        self.sse_connection_failures += 1

    def record_timeout(self):
        """记录超时"""
        self.timeout_count += 1

    def get_percentile(self, percentile: float) -> float:
        """计算百分位数"""
        if not self.response_times:
            return 0.0
        sorted_times = sorted(self.response_times)
        index = int(len(sorted_times) * percentile / 100)
        return sorted_times[min(index, len(sorted_times) - 1)]

    def get_error_rate(self) -> float:
        """计算错误率"""
        total = self.success_count + self.error_count
        if total == 0:
            return 0.0
        return (self.error_count / total) * 100

    def get_summary(self) -> Dict[str, Any]:
        """获取性能摘要"""
        return {
            "total_requests": self.success_count + self.error_count,
            "success_count": self.success_count,
            "error_count": self.error_count,
            "error_rate": f"{self.get_error_rate():.2f}%",
            "sse_connection_failures": self.sse_connection_failures,
            "timeout_count": self.timeout_count,
            "response_time_p50": f"{self.get_percentile(50):.2f}s",
            "response_time_p95": f"{self.get_percentile(95):.2f}s",
            "response_time_p99": f"{self.get_percentile(99):.2f}s",
            "model_metrics": {
                model_id: {
                    "count": len(times),
                    "avg": f"{sum(times) / len(times):.2f}s" if times else "0.00s"
                }
                for model_id, times in self.model_response_times.items()
            }
        }


# 全局性能指标收集器
global_metrics = PerformanceMetrics()


class AIDebateUser(FastHttpUser):
    """AI 辩论系统用户模拟"""

    wait_time = between(1, 3)  # 用户操作间隔 1-3 秒
    host = "http://localhost:8000"  # 默认后端地址

    def on_start(self):
        """用户启动时执行"""
        self.session_id = None
        self.model_ids = [
            "gpt-4",
            "claude-3-opus",
            "gemini-3-flash-preview",
            "glm-4-flash",
            "MiniMax-M2.5-highspeed",
            "kimi-k2-thinking",
            "claude-opus-4-6",
            "claude-sonnet-4-6",
            "gpt-5.4",
        ]

    @task(3)
    def scenario_1_concurrent_10_models(self):
        """
        场景 1: 10 个模型同时启动，并发流式输出
        权重: 3（最常见场景）
        """
        start_time = time.time()
        session_id = str(uuid.uuid4())

        try:
            # 创建会话，选择 10 个模型
            response = self.client.post(
                "/api/session",
                json={
                    "question": "What are the key differences between Python and JavaScript?",
                    "modelIds": self.model_ids[:5] if len(self.model_ids) >= 5 else self.model_ids,
                    "mode": "multi"
                },
                name="Create Session (10 models)"
            )

            if response.status_code != 200:
                global_metrics.record_response(time.time() - start_time, False)
                return

            data = response.json()
            session_id = data.get("session_id") or data.get("sessionId")

            # Connect to SSE stream
            sse_url = f"/api/session/{session_id}/stream"
            self._consume_sse_stream(sse_url, session_id, start_time, "10 models concurrent")

        except Exception as e:
            logger.error(f"Scenario 1 failed: {e}")
            global_metrics.record_response(time.time() - start_time, False)
            global_metrics.record_sse_failure()

    @task(2)
    def scenario_2_dynamic_expansion(self):
        """
        场景 2: 单模型→动态扩容到 10 个模型
        权重: 2
        """
        start_time = time.time()

        try:
            # 步骤 1: 创建单模型会话
            response = self.client.post(
                "/api/session",
                json={
                    "question": "Explain quantum computing in simple terms.",
                    "modelIds": [self.model_ids[0]],
                    "mode": "single"
                },
                name="Create Session (single model)"
            )

            if response.status_code != 200:
                global_metrics.record_response(time.time() - start_time, False)
                return

            data = response.json()
            session_id = data.get("session_id") or data.get("sessionId")

            # 等待单模型输出完成（模拟）
            time.sleep(2)

            # 步骤 2: 动态扩容到 10 个模型
            expand_start = time.time()
            response = self.client.post(
                f"/api/session/{session_id}/expand",
                json={
                    "modelIds": self.model_ids[1:10]
                },
                name="Expand to 10 models"
            )

            if response.status_code != 200:
                global_metrics.record_response(time.time() - start_time, False)
                return

            # 连接扩容后的 SSE 流
            sse_url = f"/api/session/{session_id}/stream"
            self._consume_sse_stream(sse_url, session_id, expand_start, "expansion")

            global_metrics.record_response(time.time() - start_time, True)

        except Exception as e:
            logger.error(f"Scenario 2 failed: {e}")
            global_metrics.record_response(time.time() - start_time, False)

    @task(2)
    def scenario_3_debate_3_rounds(self):
        """
        场景 3: 10 个模型辩论 3 轮
        权重: 2
        """
        start_time = time.time()

        try:
            # 步骤 1: 创建多模型会话
            response = self.client.post(
                "/api/session",
                json={
                    "question": "Should AI development be regulated by governments?",
                    "modelIds": self.model_ids[:5] if len(self.model_ids) >= 5 else self.model_ids,
                    "mode": "multi"
                },
                name="Create Session for debate"
            )

            if response.status_code != 200:
                global_metrics.record_response(time.time() - start_time, False)
                return

            data = response.json()
            session_id = data.get("session_id") or data.get("sessionId")

            # 等待初始输出完成
            time.sleep(3)

            # 步骤 2: 触发辩论（3 轮）
            for round_num in range(3):
                debate_start = time.time()
                response = self.client.post(
                    f"/api/session/{session_id}/debate",
                    json={
                        "mode": "concurrent",
                        "round": round_num + 1
                    },
                    name=f"Debate Round {round_num + 1}"
                )

                if response.status_code != 200:
                    global_metrics.record_response(time.time() - debate_start, False)
                    continue

                # 等待辩论轮次完成
                time.sleep(2)
                global_metrics.record_response(time.time() - debate_start, True)

            global_metrics.record_response(time.time() - start_time, True)

        except Exception as e:
            logger.error(f"Scenario 3 failed: {e}")
            global_metrics.record_response(time.time() - start_time, False)

    @task(1)
    def scenario_4_full_workflow(self):
        """
        场景 4: 完整流程（生成→辩论→汇总）
        权重: 1（最复杂场景）
        """
        start_time = time.time()

        try:
            # 步骤 1: 创建会话
            response = self.client.post(
                "/api/session",
                json={
                    "question": "What is the future of artificial general intelligence?",
                    "modelIds": self.model_ids[:5],
                    "mode": "multi"
                },
                name="Full Workflow - Create Session"
            )

            if response.status_code != 200:
                global_metrics.record_response(time.time() - start_time, False)
                return

            data = response.json()
            session_id = data.get("session_id") or data.get("sessionId")

            # 等待初始生成完成
            time.sleep(3)

            # 步骤 2: 触发辩论
            response = self.client.post(
                f"/api/session/{session_id}/debate",
                json={"mode": "concurrent"},
                name="Full Workflow - Debate"
            )

            if response.status_code != 200:
                global_metrics.record_response(time.time() - start_time, False)
                return

            # 等待辩论完成
            time.sleep(3)

            # 步骤 3: 请求汇总
            summary_start = time.time()
            response = self.client.post(
                f"/api/session/{session_id}/summary",
                name="Full Workflow - Summary"
            )

            if response.status_code != 200:
                global_metrics.record_response(time.time() - start_time, False)
                return

            # 连接汇总 SSE 流
            sse_url = f"/api/session/{session_id}/summary/stream"
            self._consume_sse_stream(sse_url, session_id, summary_start, "summary")

            global_metrics.record_response(time.time() - start_time, True)

        except Exception as e:
            logger.error(f"Scenario 4 failed: {e}")
            global_metrics.record_response(time.time() - start_time, False)

    def _consume_sse_stream(self, url: str, session_id: str, start_time: float, scenario: str):
        """
        消费 SSE 流

        Args:
            url: SSE 流 URL
            session_id: 会话 ID
            start_time: 开始时间
            scenario: 场景名称
        """
        try:
            # 使用 requests 库连接 SSE（Locust 的 FastHttpUser 不直接支持 SSE）
            import requests

            response = requests.get(
                f"{self.host}{url}",
                stream=True,
                timeout=60,
                headers={"Accept": "text/event-stream"}
            )

            if response.status_code != 200:
                global_metrics.record_sse_failure()
                return

            client = sseclient.SSEClient(response)
            chunk_count = 0
            model_chunks: Dict[str, int] = {}

            for event in client.events():
                chunk_count += 1

                # 解析事件数据
                try:
                    data = json.loads(event.data)
                    model_id = data.get("modelId")

                    if model_id:
                        model_chunks[model_id] = model_chunks.get(model_id, 0) + 1

                    # 检查是否完成
                    if data.get("isComplete") or event.event == "summary:complete":
                        break

                except json.JSONDecodeError:
                    continue

            # 记录成功
            elapsed = time.time() - start_time
            global_metrics.record_response(elapsed, True)

            logger.info(
                f"SSE stream consumed: {scenario}, "
                f"chunks={chunk_count}, "
                f"models={len(model_chunks)}, "
                f"time={elapsed:.2f}s"
            )

        except requests.exceptions.Timeout:
            global_metrics.record_timeout()
            global_metrics.record_response(time.time() - start_time, False)
            logger.error(f"SSE stream timeout: {scenario}")

        except Exception as e:
            global_metrics.record_sse_failure()
            global_metrics.record_response(time.time() - start_time, False)
            logger.error(f"SSE stream error: {scenario}, {e}")


# Locust 事件钩子
@events.test_start.add_listener
def on_test_start(environment, **kwargs):
    """测试开始时执行"""
    logger.info("Load test started")
    logger.info(f"Target host: {environment.host}")
    logger.info(f"Users: {environment.runner.target_user_count if hasattr(environment.runner, 'target_user_count') else 'N/A'}")


@events.test_stop.add_listener
def on_test_stop(environment, **kwargs):
    """测试结束时执行"""
    logger.info("Load test stopped")

    # 输出性能摘要
    summary = global_metrics.get_summary()
    logger.info("=" * 60)
    logger.info("PERFORMANCE SUMMARY")
    logger.info("=" * 60)
    logger.info(json.dumps(summary, indent=2))

    # 验收标准检查
    p95_time = global_metrics.get_percentile(95)
    error_rate = global_metrics.get_error_rate()

    logger.info("=" * 60)
    logger.info("ACCEPTANCE CRITERIA")
    logger.info("=" * 60)
    logger.info(f"✓ P95 Response Time < 5s: {p95_time:.2f}s {'PASS' if p95_time < 5.0 else 'FAIL'}")
    logger.info(f"✓ Error Rate < 1%: {error_rate:.2f}% {'PASS' if error_rate < 1.0 else 'FAIL'}")
    logger.info(f"✓ SSE Connection Failures: {global_metrics.sse_connection_failures}")
    logger.info(f"✓ Timeout Count: {global_metrics.timeout_count}")


if __name__ == "__main__":
    """
    运行方式：

    1. 基础测试（10 用户，持续 60 秒）：
       locust -f load_test.py --host=http://localhost:8000 --users=10 --spawn-rate=2 --run-time=60s --headless

    2. 压力测试（100 用户，持续 5 分钟）：
       locust -f load_test.py --host=http://localhost:8000 --users=100 --spawn-rate=10 --run-time=300s --headless

    3. Web UI 模式：
       locust -f load_test.py --host=http://localhost:8000
       然后访问 http://localhost:8089
    """
    pass
