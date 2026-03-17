"""
模型角色分配器
配置模型作为「输出者」或「汇总者」（Meta-Model）
"""
from typing import Dict, List, Optional, Set
from enum import Enum
from pathlib import Path
import json


class ModelRole(str, Enum):
    """模型角色"""
    GENERATOR = "generator"    # 输出者（参与首轮生成和辩论）
    SUMMARIZER = "summarizer"  # 汇总者（Meta-Model，负责最终汇总）
    BOTH = "both"              # 双重角色（既可生成也可汇总）


class RoleConfig:
    """角色配置"""

    def __init__(
        self,
        model_id: str,
        role: ModelRole,
        priority: int = 0,
        enabled: bool = True,
        metadata: Optional[Dict] = None
    ):
        self.model_id = model_id
        self.role = role
        self.priority = priority  # 优先级（数字越大优先级越高）
        self.enabled = enabled
        self.metadata = metadata or {}

    def to_dict(self) -> Dict:
        """转换为字典"""
        return {
            "model_id": self.model_id,
            "role": self.role.value,
            "priority": self.priority,
            "enabled": self.enabled,
            "metadata": self.metadata,
        }

    @classmethod
    def from_dict(cls, data: Dict) -> "RoleConfig":
        """从字典创建"""
        return cls(
            model_id=data["model_id"],
            role=ModelRole(data["role"]),
            priority=data.get("priority", 0),
            enabled=data.get("enabled", True),
            metadata=data.get("metadata", {}),
        )


class RoleAssigner:
    """模型角色分配器"""

    def __init__(self, storage_path: str = "role_config.json"):
        """
        初始化角色分配器

        Args:
            storage_path: 配置存储路径
        """
        self.storage_path = Path(storage_path)
        self.configs: Dict[str, RoleConfig] = self._load_configs()

    def _load_configs(self) -> Dict[str, RoleConfig]:
        """从文件加载配置"""
        if not self.storage_path.exists():
            return {}

        try:
            with open(self.storage_path, "r", encoding="utf-8") as f:
                data = json.load(f)
                return {
                    mid: RoleConfig.from_dict(cfg)
                    for mid, cfg in data.items()
                }
        except Exception as e:
            print(f"Failed to load role configs: {e}")
            return {}

    def _save_configs(self):
        """保存配置到文件"""
        try:
            data = {
                mid: cfg.to_dict()
                for mid, cfg in self.configs.items()
            }
            with open(self.storage_path, "w", encoding="utf-8") as f:
                json.dump(data, f, indent=2, ensure_ascii=False)
        except Exception as e:
            print(f"Failed to save role configs: {e}")

    def assign_role(
        self,
        model_id: str,
        role: ModelRole,
        priority: int = 0,
        enabled: bool = True,
        metadata: Optional[Dict] = None
    ) -> RoleConfig:
        """
        分配角色

        Args:
            model_id: 模型 ID
            role: 角色类型
            priority: 优先级
            enabled: 是否启用
            metadata: 额外元数据

        Returns:
            角色配置对象
        """
        config = RoleConfig(
            model_id=model_id,
            role=role,
            priority=priority,
            enabled=enabled,
            metadata=metadata
        )

        self.configs[model_id] = config
        self._save_configs()

        return config

    def get_role(self, model_id: str) -> Optional[ModelRole]:
        """
        获取模型角色

        Args:
            model_id: 模型 ID

        Returns:
            角色类型
        """
        config = self.configs.get(model_id)
        return config.role if config and config.enabled else None

    def get_generators(self) -> List[str]:
        """
        获取所有输出者模型

        Returns:
            输出者模型 ID 列表（按优先级排序）
        """
        generators = [
            cfg for cfg in self.configs.values()
            if cfg.enabled and cfg.role in [ModelRole.GENERATOR, ModelRole.BOTH]
        ]

        # 按优先级降序排序
        generators.sort(key=lambda x: x.priority, reverse=True)

        return [cfg.model_id for cfg in generators]

    def get_summarizers(self) -> List[str]:
        """
        获取所有汇总者模型

        Returns:
            汇总者模型 ID 列表（按优先级排序）
        """
        summarizers = [
            cfg for cfg in self.configs.values()
            if cfg.enabled and cfg.role in [ModelRole.SUMMARIZER, ModelRole.BOTH]
        ]

        # 按优先级降序排序
        summarizers.sort(key=lambda x: x.priority, reverse=True)

        return [cfg.model_id for cfg in summarizers]

    def get_primary_summarizer(self) -> Optional[str]:
        """
        获取主要汇总者（优先级最高的）

        Returns:
            主要汇总者模型 ID
        """
        summarizers = self.get_summarizers()
        return summarizers[0] if summarizers else None

    def enable_model(self, model_id: str) -> bool:
        """
        启用模型

        Args:
            model_id: 模型 ID

        Returns:
            是否成功启用
        """
        if model_id not in self.configs:
            return False

        self.configs[model_id].enabled = True
        self._save_configs()
        return True

    def disable_model(self, model_id: str) -> bool:
        """
        禁用模型

        Args:
            model_id: 模型 ID

        Returns:
            是否成功禁用
        """
        if model_id not in self.configs:
            return False

        self.configs[model_id].enabled = False
        self._save_configs()
        return True

    def update_priority(self, model_id: str, priority: int) -> bool:
        """
        更新模型优先级

        Args:
            model_id: 模型 ID
            priority: 新优先级

        Returns:
            是否成功更新
        """
        if model_id not in self.configs:
            return False

        self.configs[model_id].priority = priority
        self._save_configs()
        return True

    def remove_model(self, model_id: str) -> bool:
        """
        移除模型配置

        Args:
            model_id: 模型 ID

        Returns:
            是否成功移除
        """
        if model_id not in self.configs:
            return False

        del self.configs[model_id]
        self._save_configs()
        return True

    def list_all_configs(self) -> List[Dict]:
        """
        列出所有配置

        Returns:
            配置列表
        """
        return [cfg.to_dict() for cfg in self.configs.values()]

    def get_routing_strategy(self) -> Dict:
        """
        获取当前路由策略

        Returns:
            路由策略配置
        """
        return {
            "generators": self.get_generators(),
            "summarizers": self.get_summarizers(),
            "primary_summarizer": self.get_primary_summarizer(),
            "total_models": len(self.configs),
            "enabled_models": len([c for c in self.configs.values() if c.enabled]),
        }

    def validate_strategy(self) -> Dict[str, bool]:
        """
        验证路由策略的有效性

        Returns:
            验证结果
        """
        generators = self.get_generators()
        summarizers = self.get_summarizers()

        return {
            "has_generators": len(generators) > 0,
            "has_summarizers": len(summarizers) > 0,
            "is_valid": len(generators) > 0 and len(summarizers) > 0,
            "warnings": self._get_warnings(generators, summarizers),
        }

    def _get_warnings(self, generators: List[str], summarizers: List[str]) -> List[str]:
        """获取配置警告"""
        warnings = []

        if len(generators) == 0:
            warnings.append("No generator models configured")

        if len(summarizers) == 0:
            warnings.append("No summarizer models configured")

        if len(generators) == 1:
            warnings.append("Only one generator configured - debate may not be effective")

        return warnings
