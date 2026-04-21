"""
管理后台服务
封装 SecretManager + HealthChecker + PromptTemplateAPI + RoleAssigner
"""
import logging
from typing import Dict, List, Any, Optional

from ..admin.secret_manager import SecretManager
from ..admin.health_checker import HealthChecker
from ..admin.prompt_template_api import PromptTemplateAPI, TemplateCategory
from ..admin.template_versioning import TemplateVersioning
from ..admin.role_assigner import RoleAssigner, ModelRole
from ..adapters.base import IModelAdapter

logger = logging.getLogger(__name__)


class AdminService:
    def __init__(self, master_key: str = ""):
        self.secret_manager = SecretManager(master_key)
        self.health_checker = HealthChecker()
        self.template_api = PromptTemplateAPI()
        self.template_versioning = TemplateVersioning()

    def register_adapter(self, model_id: str, adapter: IModelAdapter):
        self.health_checker.register_adapter(model_id, adapter)

    async def check_health(self, model_id: str) -> Dict[str, Any]:
        result = await self.health_checker.check_model(model_id)
        return {
            "model_id": result.model_id,
            "status": result.status.value,
            "latency_ms": result.latency_ms,
            "error": result.error
        }

    async def check_all_health(self) -> List[Dict[str, Any]]:
        results = await self.health_checker.check_all()
        return [
            {
                "model_id": r.model_id,
                "status": r.status.value,
                "latency_ms": r.latency_ms,
                "error": r.error
            }
            for r in results
        ]

    def list_templates(self, category: Optional[str] = None) -> List[Dict]:
        cat = TemplateCategory(category) if category else None
        return self.template_api.list_templates(category=cat)

    def get_template(self, template_id: str) -> Optional[Dict]:
        t = self.template_api.get_template(template_id)
        return t.to_dict() if t else None

    def update_template(self, template_id: str, content: str) -> Optional[Dict]:
        t = self.template_api.update_template(template_id, content)
        if t:
            self.template_versioning.create_version(template_id, content)
            return t.to_dict()
        return None
