"""
结构化输出解析器（StructuredParser）

负责解析 Meta-Model 的汇总输出：
- 解析 Markdown 结构
- 提取四个部分：共识点、冲突点、风险提示、推荐方案
- 冲突点高亮标记
- 验证输出完整性
"""

from typing import Dict, Any, List, Optional
from dataclasses import dataclass, field
from enum import Enum
import re
import logging

logger = logging.getLogger(__name__)


class SectionType(str, Enum):
    """汇总报告的章节类型"""
    CONSENSUS = "consensus"  # 共识点
    CONFLICTS = "conflicts"  # 冲突点
    RISKS = "risks"  # 风险提示
    RECOMMENDATIONS = "recommendations"  # 推荐方案


@dataclass
class ConflictPoint:
    """冲突点数据结构"""
    description: str
    models_involved: List[str]
    analysis: str
    is_highlighted: bool = True


@dataclass
class ParsedSection:
    """解析后的章节"""
    section_type: SectionType
    title: str
    content: str
    items: List[str] = field(default_factory=list)
    conflicts: List[ConflictPoint] = field(default_factory=list)


@dataclass
class StructuredSummary:
    """结构化汇总报告"""
    session_id: str
    raw_content: str
    consensus: ParsedSection
    conflicts: ParsedSection
    risks: ParsedSection
    recommendations: ParsedSection
    is_complete: bool
    missing_sections: List[str] = field(default_factory=list)
    metadata: Dict[str, Any] = field(default_factory=dict)


class StructuredParser:
    """
    结构化输出解析器

    解析 Meta-Model 的 Markdown 输出，提取结构化信息。
    """

    # 章节标题匹配模式
    SECTION_PATTERNS = {
        SectionType.CONSENSUS: [
            r"##\s*1\.\s*共识点",
            r"##\s*共识点",
            r"##\s*Consensus"
        ],
        SectionType.CONFLICTS: [
            r"##\s*2\.\s*冲突点",
            r"##\s*冲突点",
            r"##\s*Conflicts"
        ],
        SectionType.RISKS: [
            r"##\s*3\.\s*风险提示",
            r"##\s*风险提示",
            r"##\s*Risks"
        ],
        SectionType.RECOMMENDATIONS: [
            r"##\s*4\.\s*推荐方案",
            r"##\s*推荐方案",
            r"##\s*Recommendations"
        ]
    }

    # 冲突标记模式
    CONFLICT_MARKER_PATTERN = r"\*\*\[冲突\]\*\*"

    def __init__(self):
        """初始化解析器"""
        pass

    def parse(
        self,
        session_id: str,
        content: str
    ) -> StructuredSummary:
        """
        解析汇总输出

        Args:
            session_id: 会话 ID
            content: Meta-Model 的原始输出

        Returns:
            StructuredSummary: 结构化汇总报告

        Raises:
            ValueError: 如果内容为空
        """
        if not content or not content.strip():
            raise ValueError("Content is empty")

        # 分割章节
        sections = self._split_sections(content)

        # 解析各个章节
        consensus = self._parse_section(
            sections.get(SectionType.CONSENSUS, ""),
            SectionType.CONSENSUS
        )

        conflicts = self._parse_section(
            sections.get(SectionType.CONFLICTS, ""),
            SectionType.CONFLICTS
        )

        risks = self._parse_section(
            sections.get(SectionType.RISKS, ""),
            SectionType.RISKS
        )

        recommendations = self._parse_section(
            sections.get(SectionType.RECOMMENDATIONS, ""),
            SectionType.RECOMMENDATIONS
        )

        # 提取冲突点详细信息
        conflicts.conflicts = self._extract_conflicts(conflicts.content)

        # 检查完整性
        missing_sections = []
        is_complete = True

        for section_type in SectionType:
            if not sections.get(section_type):
                missing_sections.append(section_type.value)
                is_complete = False

        # 统计信息
        metadata = {
            "total_sections": len(sections),
            "consensus_items": len(consensus.items),
            "conflict_items": len(conflicts.items),
            "conflict_points": len(conflicts.conflicts),
            "risk_items": len(risks.items),
            "recommendation_items": len(recommendations.items),
            "has_conflict_markers": bool(conflicts.conflicts)
        }

        structured_summary = StructuredSummary(
            session_id=session_id,
            raw_content=content,
            consensus=consensus,
            conflicts=conflicts,
            risks=risks,
            recommendations=recommendations,
            is_complete=is_complete,
            missing_sections=missing_sections,
            metadata=metadata
        )

        logger.info(
            f"Parsed summary for session {session_id}: "
            f"complete={is_complete}, "
            f"conflicts={len(conflicts.conflicts)}, "
            f"missing={missing_sections}"
        )

        return structured_summary

    def _split_sections(self, content: str) -> Dict[SectionType, str]:
        """
        分割章节

        Args:
            content: 原始内容

        Returns:
            章节字典
        """
        sections = {}

        for section_type, patterns in self.SECTION_PATTERNS.items():
            section_content = self._extract_section(content, patterns)
            if section_content:
                sections[section_type] = section_content

        return sections

    def _extract_section(
        self,
        content: str,
        patterns: List[str]
    ) -> Optional[str]:
        """
        提取章节内容

        Args:
            content: 原始内容
            patterns: 章节标题匹配模式列表

        Returns:
            章节内容，如果未找到返回 None
        """
        for pattern in patterns:
            match = re.search(pattern, content, re.IGNORECASE)
            if match:
                start = match.end()
                # 查找下一个二级标题
                next_section = re.search(r"\n##\s+", content[start:])
                if next_section:
                    end = start + next_section.start()
                    return content[start:end].strip()
                else:
                    return content[start:].strip()

        return None

    def _parse_section(
        self,
        content: str,
        section_type: SectionType
    ) -> ParsedSection:
        """
        解析单个章节

        Args:
            content: 章节内容
            section_type: 章节类型

        Returns:
            ParsedSection: 解析后的章节
        """
        # 提取列表项
        items = self._extract_list_items(content)

        return ParsedSection(
            section_type=section_type,
            title=section_type.value,
            content=content,
            items=items
        )

    def _extract_list_items(self, content: str) -> List[str]:
        """
        提取列表项

        Args:
            content: 章节内容

        Returns:
            列表项列表
        """
        items = []

        # 匹配无序列表项（- 或 * 开头）
        unordered_pattern = r"^[\-\*]\s+(.+)$"
        # 匹配有序列表项（数字. 开头）
        ordered_pattern = r"^\d+\.\s+(.+)$"

        for line in content.split("\n"):
            line = line.strip()

            # 匹配无序列表
            match = re.match(unordered_pattern, line)
            if match:
                items.append(match.group(1).strip())
                continue

            # 匹配有序列表
            match = re.match(ordered_pattern, line)
            if match:
                items.append(match.group(1).strip())

        return items

    def _extract_conflicts(self, content: str) -> List[ConflictPoint]:
        """
        提取冲突点详细信息

        Args:
            content: 冲突章节内容

        Returns:
            冲突点列表
        """
        conflicts = []

        # 查找所有冲突标记
        conflict_markers = list(re.finditer(self.CONFLICT_MARKER_PATTERN, content))

        if not conflict_markers:
            # 如果没有显式标记，尝试从内容中推断
            return self._infer_conflicts(content)

        # 提取每个冲突点的上下文
        for i, marker in enumerate(conflict_markers):
            start = marker.start()

            # 向前查找段落开始
            paragraph_start = content.rfind("\n\n", 0, start)
            if paragraph_start == -1:
                paragraph_start = 0

            # 向后查找段落结束
            if i < len(conflict_markers) - 1:
                paragraph_end = conflict_markers[i + 1].start()
            else:
                paragraph_end = len(content)

            next_paragraph = content.find("\n\n", marker.end())
            if next_paragraph != -1 and next_paragraph < paragraph_end:
                paragraph_end = next_paragraph

            conflict_text = content[paragraph_start:paragraph_end].strip()

            # 提取涉及的模型
            models = self._extract_model_ids(conflict_text)

            conflict = ConflictPoint(
                description=conflict_text.replace("**[冲突]**", "").strip(),
                models_involved=models,
                analysis=conflict_text,
                is_highlighted=True
            )

            conflicts.append(conflict)

        logger.info(f"Extracted {len(conflicts)} conflict points with markers")

        return conflicts

    def _infer_conflicts(self, content: str) -> List[ConflictPoint]:
        """
        从内容中推断冲突点（当没有显式标记时）

        Args:
            content: 冲突章节内容

        Returns:
            推断的冲突点列表
        """
        conflicts = []

        # 按段落分割
        paragraphs = [p.strip() for p in content.split("\n\n") if p.strip()]

        for paragraph in paragraphs:
            # 查找包含模型对比的段落
            models = self._extract_model_ids(paragraph)

            if len(models) >= 2:
                # 如果段落提到多个模型，可能是冲突点
                conflict = ConflictPoint(
                    description=paragraph,
                    models_involved=models,
                    analysis=paragraph,
                    is_highlighted=False
                )
                conflicts.append(conflict)

        logger.info(f"Inferred {len(conflicts)} conflict points from content")

        return conflicts

    def _extract_model_ids(self, text: str) -> List[str]:
        """
        从文本中提取模型 ID

        Args:
            text: 文本内容

        Returns:
            模型 ID 列表
        """
        # 常见模型 ID 模式
        model_patterns = [
            r"gpt-[\w\-\.]+",
            r"claude-[\w\-\.]+",
            r"gemini-[\w\-\.]+",
            r"deepseek-[\w\-\.]+"
        ]

        models = set()

        for pattern in model_patterns:
            matches = re.findall(pattern, text, re.IGNORECASE)
            models.update(matches)

        return list(models)

    def validate(self, summary: StructuredSummary) -> Dict[str, Any]:
        """
        验证汇总报告的完整性和质量

        Args:
            summary: 结构化汇总报告

        Returns:
            验证结果字典
        """
        issues = []
        warnings = []

        # 检查必需章节
        if not summary.is_complete:
            issues.append(f"Missing sections: {', '.join(summary.missing_sections)}")

        # 检查各章节是否有内容
        if not summary.consensus.items:
            warnings.append("Consensus section has no items")

        if not summary.conflicts.items:
            warnings.append("Conflicts section has no items")

        if not summary.risks.items:
            warnings.append("Risks section has no items")

        if not summary.recommendations.items:
            warnings.append("Recommendations section has no items")

        # 检查冲突点标记
        if summary.conflicts.items and not summary.conflicts.conflicts:
            warnings.append("Conflicts section has no highlighted conflict points")

        is_valid = len(issues) == 0

        return {
            "is_valid": is_valid,
            "is_complete": summary.is_complete,
            "issues": issues,
            "warnings": warnings,
            "quality_score": self._calculate_quality_score(summary)
        }

    def _calculate_quality_score(self, summary: StructuredSummary) -> float:
        """
        计算汇总报告的质量分数（0-10）

        Args:
            summary: 结构化汇总报告

        Returns:
            质量分数
        """
        score = 0.0

        # 完整性（4 分）
        if summary.is_complete:
            score += 4.0

        # 各章节有内容（4 分，每个 1 分）
        if summary.consensus.items:
            score += 1.0
        if summary.conflicts.items:
            score += 1.0
        if summary.risks.items:
            score += 1.0
        if summary.recommendations.items:
            score += 1.0

        # 冲突点标记（2 分）
        if summary.conflicts.conflicts:
            score += 2.0

        return score

    def to_dict(self, summary: StructuredSummary) -> Dict[str, Any]:
        """
        将结构化汇总转换为字典

        Args:
            summary: 结构化汇总报告

        Returns:
            字典表示
        """
        return {
            "session_id": summary.session_id,
            "is_complete": summary.is_complete,
            "missing_sections": summary.missing_sections,
            "consensus": {
                "title": summary.consensus.title,
                "items": summary.consensus.items,
                "content": summary.consensus.content
            },
            "conflicts": {
                "title": summary.conflicts.title,
                "items": summary.conflicts.items,
                "conflict_points": [
                    {
                        "description": cp.description,
                        "models_involved": cp.models_involved,
                        "is_highlighted": cp.is_highlighted
                    }
                    for cp in summary.conflicts.conflicts
                ],
                "content": summary.conflicts.content
            },
            "risks": {
                "title": summary.risks.title,
                "items": summary.risks.items,
                "content": summary.risks.content
            },
            "recommendations": {
                "title": summary.recommendations.title,
                "items": summary.recommendations.items,
                "content": summary.recommendations.content
            },
            "metadata": summary.metadata,
            "raw_content": summary.raw_content
        }
