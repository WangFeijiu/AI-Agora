"""
扩容服务
封装 ExpansionEventHandler
"""
import logging
from typing import Dict, List, Any

from ..core.expansion import ExpansionEventHandler, ExpansionRequest

logger = logging.getLogger(__name__)


class ExpansionService:
    def __init__(self):
        self.handler = ExpansionEventHandler()

    async def request_expansion(
        self,
        session_id: str,
        model_ids: List[str]
    ) -> Dict[str, Any]:
        request = ExpansionRequest(
            session_id=session_id,
            requested_model_ids=model_ids
        )
        result = await self.handler.handle_expansion_request(request)
        return {
            "success": result.success,
            "added_model_ids": result.added_model_ids,
            "failed_model_ids": result.failed_model_ids,
            "error": result.error_message
        }
