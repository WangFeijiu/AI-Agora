"""
Backend Admin Module
后台管理系统核心模块
"""
from .secret_manager import SecretManager
from .health_checker import HealthChecker, HealthStatus, HealthCheckResult
from .prompt_template_api import (
    PromptTemplateAPI,
    PromptTemplate,
    TemplateCategory
)
from .template_versioning import TemplateVersioning, TemplateVersion
from .role_assigner import RoleAssigner, RoleConfig, ModelRole

__all__ = [
    "SecretManager",
    "HealthChecker",
    "HealthStatus",
    "HealthCheckResult",
    "PromptTemplateAPI",
    "PromptTemplate",
    "TemplateCategory",
    "TemplateVersioning",
    "TemplateVersion",
    "RoleAssigner",
    "RoleConfig",
    "ModelRole",
]
