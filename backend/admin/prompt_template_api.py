"""
Prompt 模板 CRUD API
支持模板的创建、读取、更新、删除操作
"""
from typing import Dict, List, Optional
from datetime import datetime
from pathlib import Path
import json
from enum import Enum


class TemplateCategory(str, Enum):
    """模板分类"""
    DEBATE = "debate"      # 辩论模板
    SUMMARY = "summary"    # 汇总模板
    CUSTOM = "custom"      # 自定义模板
    QUICK = "quick"        # 快速填充模板


class PromptTemplate:
    """Prompt 模板"""

    def __init__(
        self,
        template_id: str,
        name: str,
        content: str,
        category: TemplateCategory,
        description: Optional[str] = None,
        variables: Optional[List[str]] = None,
        created_at: Optional[datetime] = None,
        updated_at: Optional[datetime] = None,
        version: int = 1
    ):
        self.template_id = template_id
        self.name = name
        self.content = content
        self.category = category
        self.description = description or ""
        self.variables = variables or []
        self.created_at = created_at or datetime.now()
        self.updated_at = updated_at or datetime.now()
        self.version = version

    def to_dict(self) -> Dict:
        """转换为字典"""
        return {
            "template_id": self.template_id,
            "name": self.name,
            "content": self.content,
            "category": self.category.value,
            "description": self.description,
            "variables": self.variables,
            "created_at": self.created_at.isoformat(),
            "updated_at": self.updated_at.isoformat(),
            "version": self.version,
        }

    @classmethod
    def from_dict(cls, data: Dict) -> "PromptTemplate":
        """从字典创建"""
        return cls(
            template_id=data["template_id"],
            name=data["name"],
            content=data["content"],
            category=TemplateCategory(data["category"]),
            description=data.get("description"),
            variables=data.get("variables", []),
            created_at=datetime.fromisoformat(data["created_at"]),
            updated_at=datetime.fromisoformat(data["updated_at"]),
            version=data.get("version", 1),
        )


class PromptTemplateAPI:
    """Prompt 模板管理 API"""

    def __init__(self, storage_path: str = "prompt_templates.json"):
        """
        初始化模板管理器

        Args:
            storage_path: 模板存储路径
        """
        self.storage_path = Path(storage_path)
        self.templates: Dict[str, PromptTemplate] = self._load_templates()

    def _load_templates(self) -> Dict[str, PromptTemplate]:
        """从文件加载模板"""
        if not self.storage_path.exists():
            return {}

        try:
            with open(self.storage_path, "r", encoding="utf-8") as f:
                data = json.load(f)
                return {
                    tid: PromptTemplate.from_dict(tdata)
                    for tid, tdata in data.items()
                }
        except Exception as e:
            print(f"Failed to load templates: {e}")
            return {}

    def _save_templates(self):
        """保存模板到文件"""
        try:
            data = {
                tid: template.to_dict()
                for tid, template in self.templates.items()
            }
            with open(self.storage_path, "w", encoding="utf-8") as f:
                json.dump(data, f, indent=2, ensure_ascii=False)
        except Exception as e:
            print(f"Failed to save templates: {e}")

    def create_template(
        self,
        template_id: str,
        name: str,
        content: str,
        category: TemplateCategory,
        description: Optional[str] = None,
        variables: Optional[List[str]] = None
    ) -> Optional[PromptTemplate]:
        """
        创建新模板

        Args:
            template_id: 模板 ID
            name: 模板名称
            content: 模板内容
            category: 模板分类
            description: 模板描述
            variables: 模板变量列表

        Returns:
            创建的模板对象
        """
        if template_id in self.templates:
            print(f"Template {template_id} already exists")
            return None

        template = PromptTemplate(
            template_id=template_id,
            name=name,
            content=content,
            category=category,
            description=description,
            variables=variables
        )

        self.templates[template_id] = template
        self._save_templates()
        return template

    def get_template(self, template_id: str) -> Optional[PromptTemplate]:
        """
        获取模板

        Args:
            template_id: 模板 ID

        Returns:
            模板对象
        """
        return self.templates.get(template_id)

    def update_template(
        self,
        template_id: str,
        name: Optional[str] = None,
        content: Optional[str] = None,
        description: Optional[str] = None,
        variables: Optional[List[str]] = None
    ) -> Optional[PromptTemplate]:
        """
        更新模板

        Args:
            template_id: 模板 ID
            name: 新名称
            content: 新内容
            description: 新描述
            variables: 新变量列表

        Returns:
            更新后的模板对象
        """
        template = self.templates.get(template_id)
        if not template:
            print(f"Template {template_id} not found")
            return None

        if name:
            template.name = name
        if content:
            template.content = content
        if description:
            template.description = description
        if variables is not None:
            template.variables = variables

        template.updated_at = datetime.now()
        template.version += 1

        self._save_templates()
        return template

    def delete_template(self, template_id: str) -> bool:
        """
        删除模板

        Args:
            template_id: 模板 ID

        Returns:
            是否成功删除
        """
        if template_id not in self.templates:
            return False

        del self.templates[template_id]
        self._save_templates()
        return True

    def list_templates(
        self,
        category: Optional[TemplateCategory] = None
    ) -> List[Dict]:
        """
        列出所有模板

        Args:
            category: 可选的分类过滤

        Returns:
            模板列表
        """
        templates = self.templates.values()

        if category:
            templates = [t for t in templates if t.category == category]

        return [t.to_dict() for t in templates]

    def search_templates(self, keyword: str) -> List[Dict]:
        """
        搜索模板

        Args:
            keyword: 搜索关键词

        Returns:
            匹配的模板列表
        """
        keyword_lower = keyword.lower()
        results = []

        for template in self.templates.values():
            if (
                keyword_lower in template.name.lower()
                or keyword_lower in template.description.lower()
                or keyword_lower in template.content.lower()
            ):
                results.append(template.to_dict())

        return results
