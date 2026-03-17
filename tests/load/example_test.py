"""
示例测试（Example Test）

演示如何使用负载测试和内存分析工具的简单示例。
"""

import asyncio
import time
from load_test import PerformanceMetrics
from memory_profiler import BackendMemoryProfiler


def example_load_test():
    """示例负载测试"""
    print("=" * 60)
    print("示例负载测试")
    print("=" * 60)

    metrics = PerformanceMetrics()

    # 模拟 10 次请求
    for i in range(10):
        start_time = time.time()

        # 模拟请求处理
        time.sleep(0.1 + (i % 3) * 0.05)

        # 记录响应时间
        elapsed = time.time() - start_time
        success = i % 10 != 0  # 10% 失败率
        metrics.record_response(elapsed, success, model_id=f"model-{i % 3}")

        print(f"Request {i + 1}: {elapsed:.3f}s, {'✓' if success else '✗'}")

    # 输出摘要
    summary = metrics.get_summary()
    print("\n性能摘要:")
    print(f"  总请求数: {summary['total_requests']}")
    print(f"  成功数: {summary['success_count']}")
    print(f"  失败数: {summary['error_count']}")
    print(f"  错误率: {summary['error_rate']}")
    print(f"  P50 响应时间: {summary['response_time_p50']}")
    print(f"  P95 响应时间: {summary['response_time_p95']}")
    print(f"  P99 响应时间: {summary['response_time_p99']}")


async def example_memory_test():
    """示例内存测试"""
    print("\n" + "=" * 60)
    print("示例内存测试")
    print("=" * 60)

    profiler = BackendMemoryProfiler()

    # 拍摄 5 个快照
    for i in range(5):
        print(f"\n快照 {i + 1}/5")

        # 拍摄快照
        snapshot = profiler.take_snapshot()
        print(f"  进程内存: {snapshot.process_memory_mb:.2f} MB")
        print(f"  内存占用率: {snapshot.process_memory_percent:.2f}%")
        print(f"  Python 对象数: {snapshot.python_objects_count}")

        # 模拟工作负载
        data = [{"id": j, "content": "x" * 1000} for j in range(1000)]
        await asyncio.sleep(0.5)

        # 清理
        del data

    # 生成报告
    report = profiler.generate_report()
    print("\n内存分析报告:")
    print(f"  基线内存: {report['summary']['baseline_memory_mb']:.2f} MB")
    print(f"  最终内存: {report['summary']['final_memory_mb']:.2f} MB")
    print(f"  内存增长: {report['summary']['memory_growth_mb']:.2f} MB")
    print(f"  内存增长率: {report['summary']['memory_growth_percent']:.2f}%")
    print(f"  泄漏检测: {'✗ 检测到泄漏' if report['summary']['leak_detected'] else '✓ 无泄漏'}")


def main():
    """主函数"""
    print("\n🚀 AI 辩论系统 - 测试示例\n")

    # 运行负载测试示例
    example_load_test()

    # 运行内存测试示例
    asyncio.run(example_memory_test())

    print("\n" + "=" * 60)
    print("示例测试完成")
    print("=" * 60)
    print("\n提示:")
    print("  - 运行完整负载测试: locust -f load_test.py --host=http://localhost:8000")
    print("  - 运行内存分析: python memory_profiler.py --all")
    print("  - 运行所有测试: python run_tests.py --all")


if __name__ == "__main__":
    main()
