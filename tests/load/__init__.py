"""
并发压力测试模块（Load Testing Module）

提供负载测试和内存分析工具，用于验证 AI 辩论系统在高并发场景下的性能和稳定性。

主要组件：
- load_test.py: Locust 负载测试脚本
- memory_profiler.py: 内存泄漏检测工具
- run_tests.py: 自动化测试运行器
- example_test.py: 使用示例

使用方式：
    # 运行负载测试
    locust -f load_test.py --host=http://localhost:8000

    # 运行内存分析
    python memory_profiler.py --all

    # 运行所有测试
    python run_tests.py --all
"""

__version__ = "1.0.0"
__author__ = "Load & Concurrency Agent"

from .load_test import PerformanceMetrics, AIDebateUser
from .memory_profiler import BackendMemoryProfiler, FrontendMemoryProfiler

__all__ = [
    "PerformanceMetrics",
    "AIDebateUser",
    "BackendMemoryProfiler",
    "FrontendMemoryProfiler"
]
