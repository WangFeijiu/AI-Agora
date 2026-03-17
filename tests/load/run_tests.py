#!/usr/bin/env python3
"""
测试运行器（Test Runner）

自动化运行所有负载测试和内存分析，生成完整的性能报告。

使用方式：
    python run_tests.py --all
    python run_tests.py --load-only
    python run_tests.py --memory-only
"""

import os
import sys
import subprocess
import argparse
import json
import time
from datetime import datetime
from pathlib import Path
import logging

# 配置日志
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


class TestRunner:
    """测试运行器"""

    def __init__(self, output_dir: str = "reports"):
        """
        初始化测试运行器

        Args:
            output_dir: 报告输出目录
        """
        self.output_dir = Path(output_dir)
        self.output_dir.mkdir(parents=True, exist_ok=True)

        # 创建子目录
        (self.output_dir / "logs").mkdir(exist_ok=True)
        (self.output_dir / "metrics").mkdir(exist_ok=True)

        self.timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        self.results = {}

    def check_services(self) -> bool:
        """
        检查后端和前端服务是否运行

        Returns:
            bool: 服务是否正常运行
        """
        import requests

        logger.info("Checking services...")

        # 检查后端
        try:
            response = requests.get("http://localhost:8000/health", timeout=5)
            if response.status_code == 200:
                logger.info("✓ Backend service is running")
            else:
                logger.error("✗ Backend service returned non-200 status")
                return False
        except Exception as e:
            logger.error(f"✗ Backend service is not running: {e}")
            return False

        # 检查前端
        try:
            response = requests.get("http://localhost:3000", timeout=5)
            if response.status_code == 200:
                logger.info("✓ Frontend service is running")
            else:
                logger.warning("⚠ Frontend service returned non-200 status")
        except Exception as e:
            logger.warning(f"⚠ Frontend service is not running: {e}")

        return True

    def run_load_test(self, users: int = 10, duration: str = "60s") -> dict:
        """
        运行负载测试

        Args:
            users: 并发用户数
            duration: 测试持续时间

        Returns:
            dict: 测试结果
        """
        logger.info(f"Running load test: users={users}, duration={duration}")

        output_file = self.output_dir / "logs" / f"load_test_{self.timestamp}.log"

        cmd = [
            "locust",
            "-f", "load_test.py",
            "--host=http://localhost:8000",
            f"--users={users}",
            "--spawn-rate=10",
            f"--run-time={duration}",
            "--headless",
            "--html", str(self.output_dir / f"load_test_{self.timestamp}.html"),
            "--csv", str(self.output_dir / "metrics" / f"load_test_{self.timestamp}")
        ]

        try:
            result = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                timeout=int(duration.rstrip('s')) + 60
            )

            # 保存日志
            with open(output_file, 'w', encoding='utf-8') as f:
                f.write(result.stdout)
                f.write(result.stderr)

            logger.info(f"Load test completed, report saved to {output_file}")

            return {
                "status": "success" if result.returncode == 0 else "failed",
                "output_file": str(output_file),
                "html_report": str(self.output_dir / f"load_test_{self.timestamp}.html")
            }

        except subprocess.TimeoutExpired:
            logger.error("Load test timeout")
            return {"status": "timeout"}

        except Exception as e:
            logger.error(f"Load test failed: {e}")
            return {"status": "error", "error": str(e)}

    def run_memory_test(self, test_type: str = "all") -> dict:
        """
        运行内存测试

        Args:
            test_type: 测试类型（backend, frontend, long-running, all）

        Returns:
            dict: 测试结果
        """
        logger.info(f"Running memory test: type={test_type}")

        output_file = self.output_dir / "logs" / f"memory_test_{test_type}_{self.timestamp}.log"

        cmd = ["python", "memory_profiler.py", f"--{test_type}"]

        try:
            result = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                timeout=7200  # 2 小时超时
            )

            # 保存日志
            with open(output_file, 'w', encoding='utf-8') as f:
                f.write(result.stdout)
                f.write(result.stderr)

            logger.info(f"Memory test completed, report saved to {output_file}")

            # 查找生成的 JSON 报告
            json_reports = []
            for json_file in Path(".").glob("*_memory_report.json"):
                # 移动到报告目录
                target = self.output_dir / "metrics" / f"{json_file.stem}_{self.timestamp}.json"
                json_file.rename(target)
                json_reports.append(str(target))

            return {
                "status": "success" if result.returncode == 0 else "failed",
                "output_file": str(output_file),
                "json_reports": json_reports
            }

        except subprocess.TimeoutExpired:
            logger.error("Memory test timeout")
            return {"status": "timeout"}

        except Exception as e:
            logger.error(f"Memory test failed: {e}")
            return {"status": "error", "error": str(e)}

    def generate_summary_report(self):
        """生成汇总报告"""
        logger.info("Generating summary report...")

        report_file = self.output_dir / f"test_summary_{self.timestamp}.json"

        summary = {
            "timestamp": self.timestamp,
            "test_date": datetime.now().isoformat(),
            "results": self.results,
            "output_directory": str(self.output_dir)
        }

        with open(report_file, 'w', encoding='utf-8') as f:
            json.dump(summary, f, indent=2, ensure_ascii=False)

        logger.info(f"Summary report saved to {report_file}")

        # 打印摘要
        logger.info("=" * 60)
        logger.info("TEST SUMMARY")
        logger.info("=" * 60)
        logger.info(json.dumps(summary, indent=2, ensure_ascii=False))

    def run_all_tests(self):
        """运行所有测试"""
        logger.info("Starting comprehensive test suite...")

        # 检查服务
        if not self.check_services():
            logger.error("Services are not running, aborting tests")
            sys.exit(1)

        # 运行负载测试（不同负载级别）
        for users in [10, 50, 100]:
            logger.info(f"\n{'=' * 60}")
            logger.info(f"Load Test: {users} users")
            logger.info(f"{'=' * 60}\n")

            result = self.run_load_test(users=users, duration="60s")
            self.results[f"load_test_{users}_users"] = result

            # 等待系统恢复
            time.sleep(10)

        # 运行内存测试
        logger.info(f"\n{'=' * 60}")
        logger.info("Memory Test: Backend")
        logger.info(f"{'=' * 60}\n")

        result = self.run_memory_test(test_type="backend")
        self.results["memory_test_backend"] = result

        logger.info(f"\n{'=' * 60}")
        logger.info("Memory Test: Frontend")
        logger.info(f"{'=' * 60}\n")

        result = self.run_memory_test(test_type="frontend")
        self.results["memory_test_frontend"] = result

        # 生成汇总报告
        self.generate_summary_report()

        logger.info("\n" + "=" * 60)
        logger.info("ALL TESTS COMPLETED")
        logger.info("=" * 60)


def main():
    """主函数"""
    parser = argparse.ArgumentParser(description="AI Debate System Test Runner")
    parser.add_argument("--all", action="store_true", help="Run all tests")
    parser.add_argument("--load-only", action="store_true", help="Run load tests only")
    parser.add_argument("--memory-only", action="store_true", help="Run memory tests only")
    parser.add_argument("--users", type=int, default=10, help="Number of concurrent users")
    parser.add_argument("--duration", type=str, default="60s", help="Test duration")
    parser.add_argument("--output-dir", type=str, default="reports", help="Output directory")

    args = parser.parse_args()

    runner = TestRunner(output_dir=args.output_dir)

    if args.all:
        runner.run_all_tests()

    elif args.load_only:
        if not runner.check_services():
            logger.error("Services are not running")
            sys.exit(1)

        result = runner.run_load_test(users=args.users, duration=args.duration)
        runner.results["load_test"] = result
        runner.generate_summary_report()

    elif args.memory_only:
        result = runner.run_memory_test(test_type="all")
        runner.results["memory_test"] = result
        runner.generate_summary_report()

    else:
        parser.print_help()
        sys.exit(1)


if __name__ == "__main__":
    main()
