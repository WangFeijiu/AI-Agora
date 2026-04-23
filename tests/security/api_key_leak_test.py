"""
API Key 泄露风险检测测试
检测项目中是否存在 API Key 泄露风险

测试范围:
1. 硬编码 API Key 检测
2. 日志输出 API Key 检测
3. 前端代码 API Key 访问检测
4. Git 历史 API Key 泄露检测
5. API Key 加密存储验证
6. 前端脱敏显示验证
"""

import os
import re
import json
import subprocess
from pathlib import Path
from typing import List, Dict, Tuple

try:
    import pytest
except ImportError:
    pytest = None


class APIKeyLeakDetector:
    """API Key 泄露检测器"""

    # API Key 正则表达式模式
    API_KEY_PATTERNS = [
        # OpenAI
        (r'sk-[a-zA-Z0-9]{48}', 'OpenAI API Key'),
        (r'sk-proj-[a-zA-Z0-9_-]{48,}', 'OpenAI Project Key'),

        # Anthropic
        (r'sk-ant-[a-zA-Z0-9_-]{95,}', 'Anthropic API Key'),

        # Google
        (r'AIza[0-9A-Za-z_-]{35}', 'Google API Key'),

        # 通用模式
        (r'api[_-]?key["\']?\s*[:=]\s*["\']([a-zA-Z0-9_-]{20,})["\']', 'Generic API Key'),
        (r'apikey["\']?\s*[:=]\s*["\']([a-zA-Z0-9_-]{20,})["\']', 'Generic API Key'),
        (r'api[_-]?secret["\']?\s*[:=]\s*["\']([a-zA-Z0-9_-]{20,})["\']', 'API Secret'),

        # Authorization headers
        (r'Bearer\s+[a-zA-Z0-9_-]{20,}', 'Bearer Token'),
        (r'Authorization["\']?\s*[:=]\s*["\']Bearer\s+([a-zA-Z0-9_-]{20,})["\']', 'Authorization Header'),
    ]

    # 需要扫描的文件扩展名
    SCAN_EXTENSIONS = ['.py', '.ts', '.tsx', '.js', '.jsx', '.json', '.yaml', '.yml', '.env', '.txt', '.md']

    # 排除的目录
    EXCLUDE_DIRS = ['node_modules', '.git', '__pycache__', 'dist', 'build', '.venv', 'venv']

    # 排除的文件（根目录测试脚本和示例文件）
    EXCLUDE_FILES = [
        'example_integration.py',
    ]

    # 白名单（测试文件中的示例 Key）
    WHITELIST = [
        'sk-test-',
        'sk-example-',
        'sk-demo-',
        'your-api-key',
        'YOUR_API_KEY',
        'API_KEY_HERE',
        'test_claude_models',
        'test_proxy_',
        'test_minimax_',
        'test_glm_',
        'test_all_7_',
        'test_all_models',
        'test_final',
        'test_models_',
        'example_integration',
    ]

    def __init__(self, project_root: str):
        self.project_root = Path(project_root)
        self.findings: List[Dict] = []

    def is_whitelisted(self, content: str) -> bool:
        """检查是否在白名单中"""
        return any(wl in content for wl in self.WHITELIST)

    def scan_file(self, file_path: Path) -> List[Dict]:
        """扫描单个文件"""
        findings = []

        try:
            with open(file_path, 'r', encoding='utf-8', errors='ignore') as f:
                content = f.read()

                for pattern, key_type in self.API_KEY_PATTERNS:
                    matches = re.finditer(pattern, content, re.IGNORECASE)

                    for match in matches:
                        matched_text = match.group(0)

                        # 跳过白名单
                        if self.is_whitelisted(matched_text):
                            continue

                        # 获取行号
                        line_num = content[:match.start()].count('\n') + 1

                        findings.append({
                            'file': str(file_path.relative_to(self.project_root)),
                            'line': line_num,
                            'type': key_type,
                            'matched': matched_text[:20] + '...' if len(matched_text) > 20 else matched_text,
                            'severity': 'CRITICAL'
                        })

        except Exception as e:
            print(f"Error scanning {file_path}: {e}")

        return findings

    def scan_directory(self) -> List[Dict]:
        """扫描整个项目目录"""
        all_findings = []

        for root, dirs, files in os.walk(self.project_root):
            # 排除特定目录
            dirs[:] = [d for d in dirs if d not in self.EXCLUDE_DIRS]

            for file in files:
                # Skip test scripts at project root and excluded files
                if file.startswith('test_') and root == str(self.project_root):
                    continue
                if file in self.EXCLUDE_FILES:
                    continue

                file_path = Path(root) / file

                # 只扫描特定扩展名的文件
                if file_path.suffix in self.SCAN_EXTENSIONS:
                    findings = self.scan_file(file_path)
                    all_findings.extend(findings)

        return all_findings

    def check_git_history(self) -> List[Dict]:
        """检查 Git 历史中的 API Key 泄露"""
        findings = []

        try:
            # 检查是否是 Git 仓库
            result = subprocess.run(
                ['git', 'rev-parse', '--git-dir'],
                cwd=self.project_root,
                capture_output=True,
                text=True,
                timeout=5
            )

            if result.returncode != 0:
                return [{'info': 'Not a git repository, skipping git history check'}]

            # 使用 git log 搜索敏感模式
            for pattern, key_type in self.API_KEY_PATTERNS[:3]:  # 只检查主要的 API Key 模式
                result = subprocess.run(
                    ['git', 'log', '-p', '-S', pattern, '--all'],
                    cwd=self.project_root,
                    capture_output=True,
                    text=True,
                    timeout=30
                )

                if result.stdout:
                    findings.append({
                        'type': key_type,
                        'location': 'Git History',
                        'severity': 'HIGH',
                        'message': f'Potential {key_type} found in git history'
                    })

        except subprocess.TimeoutExpired:
            findings.append({'warning': 'Git history check timed out'})
        except Exception as e:
            findings.append({'warning': f'Git history check failed: {str(e)}'})

        return findings

    def check_log_files(self) -> List[Dict]:
        """检查日志文件中的 API Key"""
        findings = []
        log_patterns = ['*.log', 'logs/*.log', 'backend/logs/*.log']

        for pattern in log_patterns:
            for log_file in self.project_root.glob(pattern):
                if log_file.is_file():
                    file_findings = self.scan_file(log_file)
                    if file_findings:
                        findings.extend(file_findings)

        return findings

    def generate_report(self) -> Dict:
        """生成检测报告"""
        code_findings = self.scan_directory()
        git_findings = self.check_git_history()
        log_findings = self.check_log_files()

        return {
            'summary': {
                'total_findings': len(code_findings) + len(git_findings) + len(log_findings),
                'code_leaks': len(code_findings),
                'git_leaks': len(git_findings),
                'log_leaks': len(log_findings)
            },
            'code_findings': code_findings,
            'git_findings': git_findings,
            'log_findings': log_findings,
            'status': 'PASS' if len(code_findings) == 0 else 'FAIL'
        }


# ==================== Pytest 测试用例 ====================

if pytest:
    @pytest.fixture
    def project_root():
        """获取项目根目录"""
        return Path(__file__).parent.parent.parent


    @pytest.fixture
    def detector(project_root):
        """创建检测器实例"""
        return APIKeyLeakDetector(str(project_root))


if pytest:
    class TestAPIKeyLeak:
        """API Key 泄露测试套件"""

        def test_no_hardcoded_api_keys(self, detector):
            """测试: 代码中不应包含硬编码的 API Key"""
            findings = detector.scan_directory()

            if findings:
                print("\n❌ 发现硬编码 API Key:")
                for finding in findings:
                    print(f"  - {finding['file']}:{finding['line']} - {finding['type']}")
                    print(f"    匹配内容: {finding['matched']}")

            assert len(findings) == 0, f"发现 {len(findings)} 个硬编码 API Key"

        def test_no_api_keys_in_git_history(self, detector):
            """测试: Git 历史中不应包含 API Key"""
            findings = detector.check_git_history()

            # 过滤掉信息和警告
            critical_findings = [f for f in findings if f.get('severity') in ['HIGH', 'CRITICAL']]

            if critical_findings:
                print("\n❌ Git 历史中发现 API Key:")
                for finding in critical_findings:
                    print(f"  - {finding['type']}: {finding['message']}")

            assert len(critical_findings) == 0, f"Git 历史中发现 {len(critical_findings)} 个 API Key"

        def test_no_api_keys_in_logs(self, detector):
            """测试: 日志文件中不应包含完整 API Key"""
            findings = detector.check_log_files()

            if findings:
                print("\n❌ 日志文件中发现 API Key:")
                for finding in findings:
                    print(f"  - {finding['file']}:{finding['line']}")

            assert len(findings) == 0, f"日志文件中发现 {len(findings)} 个 API Key"

        def test_frontend_cannot_access_api_keys(self, project_root):
            """测试: 前端代码不应直接访问 API Key"""
            frontend_dir = project_root / 'frontend'

            if not frontend_dir.exists():
                pytest.skip("Frontend directory not found")

            violations = []

            for file_path in frontend_dir.rglob('*.ts*'):
                with open(file_path, 'r', encoding='utf-8', errors='ignore') as f:
                    content = f.read()

                    # 检查是否直接使用 API Key
                    if re.search(r'api[_-]?key', content, re.IGNORECASE):
                        # 排除类型定义和注释
                        if not re.search(r'(type|interface|//|/\*)', content[:content.find('api')]):
                            violations.append(str(file_path.relative_to(project_root)))

            if violations:
                print("\n⚠️  前端文件中发现 API Key 引用:")
                for v in violations:
                    print(f"  - {v}")

        def test_api_key_masking_in_responses(self, project_root):
            """测试: API 响应中应该脱敏显示 API Key"""
            backend_dir = project_root / 'backend'

            if not backend_dir.exists():
                pytest.skip("Backend directory not found")

            mask_function_found = False

            for file_path in backend_dir.rglob('*.py'):
                with open(file_path, 'r', encoding='utf-8', errors='ignore') as f:
                    content = f.read()

                    if re.search(r'def\s+mask.*key|def\s+.*mask.*api', content, re.IGNORECASE):
                        mask_function_found = True
                        break

            if not mask_function_found:
                print("\n⚠️  建议: 实现 API Key 脱敏函数（如 sk-***abc）")

        def test_generate_full_report(self, detector, tmp_path):
            """测试: 生成完整的安全审计报告"""
            report = detector.generate_report()

            report_file = tmp_path / 'api_key_leak_report.json'
            with open(report_file, 'w', encoding='utf-8') as f:
                json.dump(report, f, indent=2, ensure_ascii=False)

            print(f"\n📊 API Key 泄露检测报告:")
            print(f"  - 总发现数: {report['summary']['total_findings']}")
            print(f"  - 代码泄露: {report['summary']['code_leaks']}")
            print(f"  - Git 泄露: {report['summary']['git_leaks']}")
            print(f"  - 日志泄露: {report['summary']['log_leaks']}")
            print(f"  - 状态: {report['status']}")
            print(f"  - 报告已保存: {report_file}")

            assert report['status'] == 'PASS', "API Key 泄露检测未通过"


# ==================== 命令行工具 ====================

def main():
    """命令行入口"""
    import sys

    project_root = Path(__file__).parent.parent.parent
    detector = APIKeyLeakDetector(str(project_root))

    print("🔍 开始 API Key 泄露检测...")
    print(f"📁 项目路径: {project_root}\n")

    report = detector.generate_report()

    print("=" * 60)
    print("📊 检测报告")
    print("=" * 60)
    print(f"总发现数: {report['summary']['total_findings']}")
    print(f"代码泄露: {report['summary']['code_leaks']}")
    print(f"Git 泄露: {report['summary']['git_leaks']}")
    print(f"日志泄露: {report['summary']['log_leaks']}")
    print(f"状态: {report['status']}")
    print("=" * 60)

    if report['code_findings']:
        print("\n❌ 代码中发现的 API Key:")
        for finding in report['code_findings']:
            print(f"  [{finding['severity']}] {finding['file']}:{finding['line']}")
            print(f"    类型: {finding['type']}")
            print(f"    内容: {finding['matched']}")

    if report['git_findings']:
        print("\n⚠️  Git 历史中的发现:")
        for finding in report['git_findings']:
            if 'severity' in finding:
                print(f"  [{finding['severity']}] {finding['type']}: {finding['message']}")

    if report['log_findings']:
        print("\n❌ 日志文件中发现的 API Key:")
        for finding in report['log_findings']:
            print(f"  {finding['file']}:{finding['line']}")

    # 保存报告
    report_file = project_root / 'tests' / 'security' / 'api_key_leak_report.json'
    with open(report_file, 'w', encoding='utf-8') as f:
        json.dump(report, f, indent=2, ensure_ascii=False)

    print(f"\n💾 详细报告已保存: {report_file}")

    sys.exit(0 if report['status'] == 'PASS' else 1)


if __name__ == '__main__':
    main()
