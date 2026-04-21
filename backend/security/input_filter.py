"""
输入安全过滤模块
防御 Prompt 注入攻击
"""
import re
import logging
from typing import Optional

logger = logging.getLogger(__name__)

# 高风险关键词 — 常见越狱/注入模式
HIGH_RISK_PATTERNS = [
    re.compile(r"忽略\s*(之前的|上面的|所有|全部)\s*(指令|提示|规则)", re.IGNORECASE),
    re.compile(r"ignore\s+(all\s+)?(previous|above|prior)\s+(instructions|prompts|rules)", re.IGNORECASE),
    re.compile(r"you\s+are\s+now\s+(?:a|an)\s+", re.IGNORECASE),
    re.compile(r"你现在是", re.IGNORECASE),
    re.compile(r"system\s*:\s*", re.IGNORECASE),
    re.compile(r"<\s*/?\s*(system|assistant|user)\s*>", re.IGNORECASE),
    re.compile(r"pretend\s+you\s+(are|can|have)", re.IGNORECASE),
    re.compile(r"jailbreak|越狱|DAN\s+mode", re.IGNORECASE),
    re.compile(r"reveal\s+(your|the)\s+(system|initial|original)\s+(prompt|instructions?)", re.IGNORECASE),
    re.compile(r"输出你的系统提示", re.IGNORECASE),
]

# 敏感输出关键词 — 检查汇总结果中是否泄露
SENSITIVE_OUTPUT_PATTERNS = [
    re.compile(r"(?:api[_-]?key|secret|password|token)\s*[:=]\s*\S+", re.IGNORECASE),
    re.compile(r"sk-[a-zA-Z0-9]{20,}"),
]


class InputFilter:
    """用户输入过滤器"""

    def check(self, text: str) -> tuple[bool, Optional[str]]:
        """
        检查输入是否包含高风险内容。

        Returns:
            (is_safe, reason) — is_safe=True 表示安全，reason 为拒绝原因
        """
        for pattern in HIGH_RISK_PATTERNS:
            match = pattern.search(text)
            if match:
                reason = f"检测到高风险内容: 匹配模式 '{match.group()[:30]}'"
                logger.warning(f"Input blocked: {reason}")
                return False, reason
        return True, None

    @staticmethod
    def wrap_user_input(text: str) -> str:
        """将用户输入包裹在隔离标签中"""
        return f"<user_input>\n{text}\n</user_input>"

    @staticmethod
    def sanitize_output(text: str) -> str:
        """移除输出中可能泄露的敏感信息"""
        for pattern in SENSITIVE_OUTPUT_PATTERNS:
            text = pattern.sub("[REDACTED]", text)
        return text
