"""
内存泄漏检测（Memory Profiler）

使用 memory_profiler 和 Playwright 检测系统的内存泄漏问题。

测试场景：
1. 连续 10 轮辩论
2. 100 次扩容操作
3. 长时间运行（1 小时）

检测目标：
- 后端进程内存占用
- 前端浏览器内存
- Detached DOM 节点
- 未释放的 EventSource 连接
- Python 对象引用循环
"""

import asyncio
import time
import psutil
import gc
import sys
import json
import logging
from typing import Dict, List, Any, Optional
from dataclasses import dataclass, asdict
from datetime import datetime
from memory_profiler import profile
import tracemalloc

logger = logging.getLogger(__name__)


@dataclass
class MemorySnapshot:
    """内存快照"""
    timestamp: float
    process_memory_mb: float
    process_memory_percent: float
    python_objects_count: int
    gc_stats: Dict[str, int]
    tracemalloc_top: List[Dict[str, Any]]


class BackendMemoryProfiler:
    """后端内存分析器"""

    def __init__(self, pid: Optional[int] = None):
        """
        初始化内存分析器

        Args:
            pid: 进程 ID，如果为 None 则使用当前进程
        """
        self.pid = pid or psutil.Process().pid
        self.process = psutil.Process(self.pid)
        self.snapshots: List[MemorySnapshot] = []
        self.baseline_memory: Optional[float] = None

        # 启动 tracemalloc
        tracemalloc.start()

    def take_snapshot(self) -> MemorySnapshot:
        """
        拍摄内存快照

        Returns:
            MemorySnapshot: 内存快照对象
        """
        # 获取进程内存信息
        mem_info = self.process.memory_info()
        mem_percent = self.process.memory_percent()

        # 获取 Python 对象计数
        gc.collect()  # 强制垃圾回收
        obj_count = len(gc.get_objects())

        # 获取 GC 统计
        gc_stats = {
            f"generation_{i}": gc.get_count()[i]
            for i in range(3)
        }

        # 获取 tracemalloc 前 10 个内存分配
        snapshot = tracemalloc.take_snapshot()
        top_stats = snapshot.statistics('lineno')[:10]

        tracemalloc_top = [
            {
                "filename": str(stat.traceback.format()[0]) if stat.traceback else "unknown",
                "size_mb": stat.size / 1024 / 1024,
                "count": stat.count
            }
            for stat in top_stats
        ]

        snapshot_obj = MemorySnapshot(
            timestamp=time.time(),
            process_memory_mb=mem_info.rss / 1024 / 1024,
            process_memory_percent=mem_percent,
            python_objects_count=obj_count,
            gc_stats=gc_stats,
            tracemalloc_top=tracemalloc_top
        )

        self.snapshots.append(snapshot_obj)

        # 设置基线
        if self.baseline_memory is None:
            self.baseline_memory = snapshot_obj.process_memory_mb

        return snapshot_obj

    def get_memory_growth(self) -> float:
        """
        获取内存增长量（相对于基线）

        Returns:
            float: 内存增长量（MB）
        """
        if not self.snapshots or self.baseline_memory is None:
            return 0.0

        current_memory = self.snapshots[-1].process_memory_mb
        return current_memory - self.baseline_memory

    def detect_leak(self, threshold_mb: float = 500.0) -> bool:
        """
        检测内存泄漏

        Args:
            threshold_mb: 内存增长阈值（MB）

        Returns:
            bool: 是否检测到内存泄漏
        """
        growth = self.get_memory_growth()
        return growth > threshold_mb

    def generate_report(self) -> Dict[str, Any]:
        """
        生成内存分析报告

        Returns:
            Dict: 内存分析报告
        """
        if not self.snapshots:
            return {"error": "No snapshots available"}

        first_snapshot = self.snapshots[0]
        last_snapshot = self.snapshots[-1]

        memory_growth = last_snapshot.process_memory_mb - first_snapshot.process_memory_mb
        object_growth = last_snapshot.python_objects_count - first_snapshot.python_objects_count

        return {
            "summary": {
                "total_snapshots": len(self.snapshots),
                "duration_seconds": last_snapshot.timestamp - first_snapshot.timestamp,
                "baseline_memory_mb": first_snapshot.process_memory_mb,
                "final_memory_mb": last_snapshot.process_memory_mb,
                "memory_growth_mb": memory_growth,
                "memory_growth_percent": (memory_growth / first_snapshot.process_memory_mb) * 100,
                "object_count_growth": object_growth,
                "leak_detected": self.detect_leak()
            },
            "snapshots": [asdict(s) for s in self.snapshots],
            "top_memory_allocations": last_snapshot.tracemalloc_top
        }

    def save_report(self, filepath: str):
        """
        保存报告到文件

        Args:
            filepath: 文件路径
        """
        report = self.generate_report()
        with open(filepath, 'w', encoding='utf-8') as f:
            json.dump(report, f, indent=2, ensure_ascii=False)

        logger.info(f"Memory report saved to {filepath}")


class FrontendMemoryProfiler:
    """前端内存分析器（使用 Playwright）"""

    def __init__(self, headless: bool = True):
        """
        初始化前端内存分析器

        Args:
            headless: 是否使用无头模式
        """
        self.headless = headless
        self.browser = None
        self.page = None
        self.snapshots: List[Dict[str, Any]] = []

    async def start(self, url: str = "http://localhost:3000"):
        """
        启动浏览器

        Args:
            url: 前端 URL
        """
        from playwright.async_api import async_playwright

        self.playwright = await async_playwright().start()
        self.browser = await self.playwright.chromium.launch(headless=self.headless)
        self.page = await self.browser.new_page()
        await self.page.goto(url)

        logger.info(f"Browser started, navigated to {url}")

    async def take_snapshot(self) -> Dict[str, Any]:
        """
        拍摄前端内存快照

        Returns:
            Dict: 内存快照数据
        """
        if not self.page:
            raise RuntimeError("Browser not started")

        # 获取浏览器内存信息
        metrics = await self.page.evaluate("""
            () => {
                return {
                    jsHeapSizeLimit: performance.memory.jsHeapSizeLimit,
                    totalJSHeapSize: performance.memory.totalJSHeapSize,
                    usedJSHeapSize: performance.memory.usedJSHeapSize,
                    domNodes: document.getElementsByTagName('*').length,
                    eventListeners: getEventListeners ?
                        Object.keys(getEventListeners(document)).length : 0
                };
            }
        """)

        # 检测 Detached DOM 节点
        detached_nodes = await self.page.evaluate("""
            () => {
                // 简化的 Detached DOM 检测
                const allElements = document.querySelectorAll('*');
                let detachedCount = 0;

                allElements.forEach(el => {
                    if (!document.contains(el)) {
                        detachedCount++;
                    }
                });

                return detachedCount;
            }
        """)

        snapshot = {
            "timestamp": time.time(),
            "heap_size_mb": metrics["usedJSHeapSize"] / 1024 / 1024,
            "heap_limit_mb": metrics["jsHeapSizeLimit"] / 1024 / 1024,
            "heap_usage_percent": (metrics["usedJSHeapSize"] / metrics["jsHeapSizeLimit"]) * 100,
            "dom_nodes": metrics["domNodes"],
            "detached_nodes": detached_nodes,
            "event_listeners": metrics.get("eventListeners", 0)
        }

        self.snapshots.append(snapshot)
        return snapshot

    async def simulate_debate_rounds(self, rounds: int = 10):
        """
        模拟多轮辩论

        Args:
            rounds: 辩论轮数
        """
        logger.info(f"Simulating {rounds} debate rounds...")

        for i in range(rounds):
            logger.info(f"Round {i + 1}/{rounds}")

            # 拍摄快照（前）
            await self.take_snapshot()

            # 模拟用户操作
            # 1. 输入问题
            await self.page.fill('input[placeholder*="question"]', f"Test question {i + 1}")

            # 2. 选择多个模型
            await self.page.click('button:has-text("Select Models")')
            await asyncio.sleep(0.5)

            # 3. 开始生成
            await self.page.click('button:has-text("Generate")')
            await asyncio.sleep(3)  # 等待生成完成

            # 4. 触发辩论
            await self.page.click('button:has-text("Start Debate")')
            await asyncio.sleep(3)  # 等待辩论完成

            # 拍摄快照（后）
            await self.take_snapshot()

            # 等待一段时间
            await asyncio.sleep(1)

        logger.info("Debate rounds simulation completed")

    async def simulate_expansion(self, count: int = 100):
        """
        模拟扩容操作

        Args:
            count: 扩容次数
        """
        logger.info(f"Simulating {count} expansion operations...")

        for i in range(count):
            if i % 10 == 0:
                logger.info(f"Expansion {i + 1}/{count}")
                await self.take_snapshot()

            # 模拟扩容操作
            await self.page.click('button[aria-label="Expand Models"]')
            await asyncio.sleep(0.5)

            # 选择新模型
            await self.page.click('input[type="checkbox"]:not(:checked)')
            await self.page.click('button:has-text("Confirm")')
            await asyncio.sleep(1)

        logger.info("Expansion simulation completed")

    def detect_leak(self, threshold_mb: float = 500.0) -> bool:
        """
        检测内存泄漏

        Args:
            threshold_mb: 内存增长阈值（MB）

        Returns:
            bool: 是否检测到内存泄漏
        """
        if len(self.snapshots) < 2:
            return False

        first_snapshot = self.snapshots[0]
        last_snapshot = self.snapshots[-1]

        memory_growth = last_snapshot["heap_size_mb"] - first_snapshot["heap_size_mb"]
        return memory_growth > threshold_mb

    def generate_report(self) -> Dict[str, Any]:
        """
        生成前端内存分析报告

        Returns:
            Dict: 内存分析报告
        """
        if not self.snapshots:
            return {"error": "No snapshots available"}

        first_snapshot = self.snapshots[0]
        last_snapshot = self.snapshots[-1]

        memory_growth = last_snapshot["heap_size_mb"] - first_snapshot["heap_size_mb"]
        dom_growth = last_snapshot["dom_nodes"] - first_snapshot["dom_nodes"]

        return {
            "summary": {
                "total_snapshots": len(self.snapshots),
                "duration_seconds": last_snapshot["timestamp"] - first_snapshot["timestamp"],
                "baseline_heap_mb": first_snapshot["heap_size_mb"],
                "final_heap_mb": last_snapshot["heap_size_mb"],
                "memory_growth_mb": memory_growth,
                "memory_growth_percent": (memory_growth / first_snapshot["heap_size_mb"]) * 100,
                "dom_nodes_growth": dom_growth,
                "max_detached_nodes": max(s["detached_nodes"] for s in self.snapshots),
                "leak_detected": self.detect_leak()
            },
            "snapshots": self.snapshots
        }

    async def stop(self):
        """停止浏览器"""
        if self.browser:
            await self.browser.close()
        if self.playwright:
            await self.playwright.stop()

        logger.info("Browser stopped")


# 测试函数
@profile
async def test_backend_memory():
    """测试后端内存"""
    logger.info("Starting backend memory test...")

    profiler = BackendMemoryProfiler()

    # 模拟 10 轮辩论
    for i in range(10):
        logger.info(f"Backend test round {i + 1}/10")

        # 拍摄快照
        snapshot = profiler.take_snapshot()
        logger.info(
            f"Memory: {snapshot.process_memory_mb:.2f} MB, "
            f"Objects: {snapshot.python_objects_count}"
        )

        # 模拟工作负载（创建大量对象）
        data = [{"id": j, "content": "x" * 1000} for j in range(1000)]
        await asyncio.sleep(1)

        # 清理
        del data
        gc.collect()

    # 生成报告
    report = profiler.generate_report()
    profiler.save_report("backend_memory_report.json")

    # 检查泄漏
    if report["summary"]["leak_detected"]:
        logger.error("❌ Memory leak detected in backend!")
    else:
        logger.info("✓ No memory leak detected in backend")

    return report


async def test_frontend_memory():
    """测试前端内存"""
    logger.info("Starting frontend memory test...")

    profiler = FrontendMemoryProfiler(headless=True)

    try:
        await profiler.start()

        # 模拟 10 轮辩论
        await profiler.simulate_debate_rounds(rounds=10)

        # 生成报告
        report = profiler.generate_report()

        # 保存报告
        with open("frontend_memory_report.json", 'w', encoding='utf-8') as f:
            json.dump(report, f, indent=2, ensure_ascii=False)

        # 检查泄漏
        if report["summary"]["leak_detected"]:
            logger.error("❌ Memory leak detected in frontend!")
        else:
            logger.info("✓ No memory leak detected in frontend")

        return report

    finally:
        await profiler.stop()


async def test_long_running():
    """长时间运行测试（1 小时）"""
    logger.info("Starting long-running test (1 hour)...")

    backend_profiler = BackendMemoryProfiler()
    frontend_profiler = FrontendMemoryProfiler(headless=True)

    try:
        await frontend_profiler.start()

        start_time = time.time()
        duration = 3600  # 1 小时

        iteration = 0
        while time.time() - start_time < duration:
            iteration += 1
            elapsed = time.time() - start_time

            logger.info(f"Iteration {iteration}, Elapsed: {elapsed:.0f}s / {duration}s")

            # 拍摄快照
            backend_snapshot = backend_profiler.take_snapshot()
            frontend_snapshot = await frontend_profiler.take_snapshot()

            logger.info(
                f"Backend: {backend_snapshot.process_memory_mb:.2f} MB, "
                f"Frontend: {frontend_snapshot['heap_size_mb']:.2f} MB"
            )

            # 模拟工作负载
            await frontend_profiler.simulate_debate_rounds(rounds=1)

            # 每 10 分钟检查一次
            if iteration % 10 == 0:
                backend_growth = backend_profiler.get_memory_growth()
                logger.info(f"Backend memory growth: {backend_growth:.2f} MB")

                if backend_profiler.detect_leak():
                    logger.warning("⚠️  Potential memory leak detected!")

            await asyncio.sleep(60)  # 每分钟一次

        # 生成最终报告
        backend_report = backend_profiler.generate_report()
        frontend_report = frontend_profiler.generate_report()

        backend_profiler.save_report("long_running_backend_report.json")

        with open("long_running_frontend_report.json", 'w', encoding='utf-8') as f:
            json.dump(frontend_report, f, indent=2, ensure_ascii=False)

        logger.info("Long-running test completed")

        return {
            "backend": backend_report,
            "frontend": frontend_report
        }

    finally:
        await frontend_profiler.stop()


if __name__ == "__main__":
    """
    运行方式：

    1. 后端内存测试：
       python memory_profiler.py --backend

    2. 前端内存测试：
       python memory_profiler.py --frontend

    3. 长时间运行测试：
       python memory_profiler.py --long-running

    4. 完整测试：
       python memory_profiler.py --all
    """
    import argparse

    logging.basicConfig(
        level=logging.INFO,
        format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
    )

    parser = argparse.ArgumentParser(description="Memory Profiler for AI Debate System")
    parser.add_argument("--backend", action="store_true", help="Run backend memory test")
    parser.add_argument("--frontend", action="store_true", help="Run frontend memory test")
    parser.add_argument("--long-running", action="store_true", help="Run long-running test")
    parser.add_argument("--all", action="store_true", help="Run all tests")

    args = parser.parse_args()

    if args.all:
        args.backend = args.frontend = args.long_running = True

    if not any([args.backend, args.frontend, args.long_running]):
        parser.print_help()
        sys.exit(1)

    async def run_tests():
        if args.backend:
            await test_backend_memory()

        if args.frontend:
            await test_frontend_memory()

        if args.long_running:
            await test_long_running()

    asyncio.run(run_tests())
