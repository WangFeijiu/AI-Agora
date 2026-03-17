"""
Prompt 模板版本控制系统
支持版本历史、回滚、对比功能
"""
from typing import Dict, List, Optional
from datetime import datetime
from pathlib import Path
import json
from dataclasses import dataclass, asdict


@dataclass
class TemplateVersion:
    """模板版本"""
    version: int
    content: str
    created_at: str
    created_by: str
    change_note: str

    def to_dict(self) -> Dict:
        """转换为字典"""
        return asdict(self)


class TemplateVersioning:
    """模板版本控制管理器"""

    def __init__(self, storage_path: str = "template_versions.json"):
        """
        初始化版本控制管理器

        Args:
            storage_path: 版本历史存储路径
        """
        self.storage_path = Path(storage_path)
        # 结构: {template_id: [TemplateVersion, ...]}
        self.versions: Dict[str, List[TemplateVersion]] = self._load_versions()

    def _load_versions(self) -> Dict[str, List[TemplateVersion]]:
        """从文件加载版本历史"""
        if not self.storage_path.exists():
            return {}

        try:
            with open(self.storage_path, "r", encoding="utf-8") as f:
                data = json.load(f)
                return {
                    tid: [
                        TemplateVersion(**v) for v in versions
                    ]
                    for tid, versions in data.items()
                }
        except Exception as e:
            print(f"Failed to load versions: {e}")
            return {}

    def _save_versions(self):
        """保存版本历史到文件"""
        try:
            data = {
                tid: [v.to_dict() for v in versions]
                for tid, versions in self.versions.items()
            }
            with open(self.storage_path, "w", encoding="utf-8") as f:
                json.dump(data, f, indent=2, ensure_ascii=False)
        except Exception as e:
            print(f"Failed to save versions: {e}")

    def create_version(
        self,
        template_id: str,
        content: str,
        created_by: str = "system",
        change_note: str = ""
    ) -> TemplateVersion:
        """
        创建新版本

        Args:
            template_id: 模板 ID
            content: 模板内容
            created_by: 创建者
            change_note: 变更说明

        Returns:
            新创建的版本对象
        """
        if template_id not in self.versions:
            self.versions[template_id] = []

        version_number = len(self.versions[template_id]) + 1

        version = TemplateVersion(
            version=version_number,
            content=content,
            created_at=datetime.now().isoformat(),
            created_by=created_by,
            change_note=change_note
        )

        self.versions[template_id].append(version)
        self._save_versions()

        return version

    def get_version(
        self,
        template_id: str,
        version: int
    ) -> Optional[TemplateVersion]:
        """
        获取指定版本

        Args:
            template_id: 模板 ID
            version: 版本号

        Returns:
            版本对象
        """
        versions = self.versions.get(template_id, [])

        for v in versions:
            if v.version == version:
                return v

        return None

    def get_latest_version(self, template_id: str) -> Optional[TemplateVersion]:
        """
        获取最新版本

        Args:
            template_id: 模板 ID

        Returns:
            最新版本对象
        """
        versions = self.versions.get(template_id, [])
        return versions[-1] if versions else None

    def get_version_history(self, template_id: str) -> List[Dict]:
        """
        获取版本历史

        Args:
            template_id: 模板 ID

        Returns:
            版本历史列表（按时间倒序）
        """
        versions = self.versions.get(template_id, [])
        return [v.to_dict() for v in reversed(versions)]

    def rollback_to_version(
        self,
        template_id: str,
        version: int,
        created_by: str = "system"
    ) -> Optional[TemplateVersion]:
        """
        回滚到指定版本

        Args:
            template_id: 模板 ID
            version: 目标版本号
            created_by: 操作者

        Returns:
            新创建的版本（内容为目标版本的内容）
        """
        target_version = self.get_version(template_id, version)
        if not target_version:
            print(f"Version {version} not found for template {template_id}")
            return None

        # 创建新版本，内容为目标版本的内容
        new_version = self.create_version(
            template_id=template_id,
            content=target_version.content,
            created_by=created_by,
            change_note=f"Rollback to version {version}"
        )

        return new_version

    def compare_versions(
        self,
        template_id: str,
        version1: int,
        version2: int
    ) -> Optional[Dict]:
        """
        对比两个版本

        Args:
            template_id: 模板 ID
            version1: 版本 1
            version2: 版本 2

        Returns:
            对比结果
        """
        v1 = self.get_version(template_id, version1)
        v2 = self.get_version(template_id, version2)

        if not v1 or not v2:
            return None

        # 简单的字符级对比
        content1_lines = v1.content.split("\n")
        content2_lines = v2.content.split("\n")

        return {
            "template_id": template_id,
            "version1": {
                "version": v1.version,
                "created_at": v1.created_at,
                "line_count": len(content1_lines),
                "char_count": len(v1.content),
            },
            "version2": {
                "version": v2.version,
                "created_at": v2.created_at,
                "line_count": len(content2_lines),
                "char_count": len(v2.content),
            },
            "diff": {
                "lines_added": max(0, len(content2_lines) - len(content1_lines)),
                "lines_removed": max(0, len(content1_lines) - len(content2_lines)),
                "chars_changed": abs(len(v2.content) - len(v1.content)),
            }
        }

    def delete_version_history(self, template_id: str) -> bool:
        """
        删除模板的所有版本历史

        Args:
            template_id: 模板 ID

        Returns:
            是否成功删除
        """
        if template_id not in self.versions:
            return False

        del self.versions[template_id]
        self._save_versions()
        return True

    def get_statistics(self, template_id: str) -> Optional[Dict]:
        """
        获取模板的版本统计信息

        Args:
            template_id: 模板 ID

        Returns:
            统计信息
        """
        versions = self.versions.get(template_id, [])
        if not versions:
            return None

        contributors = set(v.created_by for v in versions)
        latest = versions[-1]

        return {
            "template_id": template_id,
            "total_versions": len(versions),
            "latest_version": latest.version,
            "latest_updated_at": latest.created_at,
            "contributors": list(contributors),
            "first_created_at": versions[0].created_at,
        }
