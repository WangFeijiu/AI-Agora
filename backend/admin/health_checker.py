"""
模型可用性健康检查器
定期检测模型 API 的健康状态和响应延迟
"""
from typing import Dict, Optional, List, Protocol, AsyncIterator
from datetime import datetime, timedelta
import asyncio
import time
from enum import Enum


# 定义简单的适配器协议（避免循环依赖）
class IModelAdapter(Protocol):
    """模型适配器协议"""
    async def generate_stream(self, prompt: str) -> AsyncIterator[str]:
        """生成流式响应"""
        ...


class HealthStatus(str, Enum):
    """健康状态枚举"""
    HEALTHY = "healthy"          # 健康（延迟 < 2s）
    DEGRADED = "degraded"        # 降级（延迟 2-5s）
    UNAVAILABLE = "unavailable"  # 不可用（超时或错误）
    UNKNOWN = "unknown"          # 未知（未检查）


class HealthCheckResult:
    """健康检查结果"""

    def __init__(
        self,
        model_id: str,
        status: HealthStatus,
        latency_ms: Optional[float] = None,
        error: Optional[str] = None,
        checked_at: Optional[datetime] = None
    ):
        self.model_id = model_id
        self.status = status
        self.latency_ms = latency_ms
        self.error = error
        self.checked_at = checked_at or datetime.now()

    def to_dict(self) -> Dict:
        """转换为字典"""
        return {
            "model_id": self.model_id,
            "status": self.status.value,
            "latency_ms": self.latency_ms,
            "error": self.error,
            "checked_at": self.checked_at.isoformat(),
        }


class HealthChecker:
    """模型健康检查器"""

    def __init__(self, check_interval: int = 300):
        """
        初始化健康检查器

        Args:
            check_interval: 检查间隔（秒），默认 5 分钟
        """
        self.check_interval = check_interval
        self.results: Dict[str, HealthCheckResult] = {}
        self.adapters: Dict[str, IModelAdapter] = {}
        self._running = False
        self._task: Optional[asyncio.Task] = None

    def register_adapter(self, model_id: str, adapter: IModelAdapter):
        """
        注册模型适配器

        Args:
            model_id: 模型标识符
            adapter: 模型适配器实例
        """
        self.adapters[model_id] = adapter
        self.results[model_id] = HealthCheckResult(
            model_id=model_id,
            status=HealthStatus.UNKNOWN
        )

    async def check_model(self, model_id: str) -> HealthCheckResult:
        """
        检查单个模型的健康状态

        Args:
            model_id: 模型标识符

        Returns:
            健康检查结果
        """
        if model_id not in self.adapters:
            return HealthCheckResult(
                model_id=model_id,
                status=HealthStatus.UNKNOWN,
                error="Adapter not registered"
            )

        adapter = self.adapters[model_id]
        start_time = time.time()

        try:
            # 发送简单的测试请求
            test_prompt = "Hello"
            response_chunks = []

            async for chunk in adapter.generate_stream(test_prompt):
                response_chunks.append(chunk)
                # 只需要第一个响应即可判断健康
                if len(response_chunks) >= 1:
                    break

            latency_ms = (time.time() - start_time) * 1000

            # 根据延迟判断健康状态
            if latency_ms < 2000:
                status = HealthStatus.HEALTHY
            elif latency_ms < 5000:
                status = HealthStatus.DEGRADED
            else:
                status = HealthStatus.UNAVAILABLE

            return HealthCheckResult(
                model_id=model_id,
                status=status,
                latency_ms=latency_ms
            )

        except asyncio.TimeoutError:
            return HealthCheckResult(
                model_id=model_id,
                status=HealthStatus.UNAVAILABLE,
                latency_ms=(time.time() - start_time) * 1000,
                error="Timeout"
            )
        except Exception as e:
            return HealthCheckResult(
                model_id=model_id,
                status=HealthStatus.UNAVAILABLE,
                latency_ms=(time.time() - start_time) * 1000,
                error=str(e)
            )

    async def check_all(self) -> Dict[str, HealthCheckResult]:
        """
        检查所有已注册模型的健康状态

        Returns:
            所有模型的健康检查结果
        """
        tasks = [
            self.check_model(model_id)
            for model_id in self.adapters.keys()
        ]

        results = await asyncio.gather(*tasks, return_exceptions=True)

        for result in results:
            if isinstance(result, HealthCheckResult):
                self.results[result.model_id] = result

        return self.results

    def get_status(self, model_id: str) -> Optional[HealthCheckResult]:
        """
        获取模型的最新健康状态

        Args:
            model_id: 模型标识符

        Returns:
            健康检查结果
        """
        return self.results.get(model_id)

    def get_all_status(self) -> List[Dict]:
        """
        获取所有模型的健康状态

        Returns:
            所有模型的健康状态列表
        """
        return [result.to_dict() for result in self.results.values()]

    async def start_periodic_check(self):
        """启动定期健康检查"""
        self._running = True

        while self._running:
            try:
                await self.check_all()
                await asyncio.sleep(self.check_interval)
            except Exception as e:
                print(f"Periodic health check failed: {e}")
                await asyncio.sleep(self.check_interval)

    def stop_periodic_check(self):
        """停止定期健康检查"""
        self._running = False
        if self._task:
            self._task.cancel()

    def is_healthy(self, model_id: str) -> bool:
        """
        判断模型是否健康

        Args:
            model_id: 模型标识符

        Returns:
            是否健康
        """
        result = self.get_status(model_id)
        return result and result.status == HealthStatus.HEALTHY
