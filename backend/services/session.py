"""
会话管理服务
封装 DynamicScaler + ExpansionEventHandler + RoleAssigner
"""
import uuid
import logging
from typing import Dict, List, Optional, Any

from ..core.scaler import DynamicScaler, SessionContext
from ..core.expansion import ExpansionEventHandler, ExpansionRequest
from ..admin.role_assigner import RoleAssigner, ModelRole
from ..adapters.base import IModelAdapter

logger = logging.getLogger(__name__)


class SessionService:
    def __init__(self, repo=None):
        self.scaler = DynamicScaler()
        self.expansion_handler = ExpansionEventHandler(self.scaler)
        self.role_assigner = RoleAssigner()
        self.adapters: Dict[str, IModelAdapter] = {}
        self.repo = repo

    def register_adapter(self, model_id: str, adapter: IModelAdapter, role: ModelRole = ModelRole.BOTH):
        self.adapters[model_id] = adapter
        self.scaler.register_adapter(model_id, adapter)
        self.role_assigner.assign_role(model_id, role, adapter)

    async def create_session(self, question: str, model_ids: List[str]) -> Dict[str, Any]:
        session_id = str(uuid.uuid4())
        ctx = self.scaler.create_session(session_id, question, model_ids)
        mode = "multi" if len(model_ids) > 1 else "single"
        if self.repo:
            try:
                await self.repo.create_session(session_id, question, mode)
            except Exception as e:
                logger.warning(f"Failed to persist session: {e}")
        return {
            "session_id": session_id,
            "question": question,
            "model_ids": model_ids,
            "sse_url": f"/api/session/{session_id}/stream"
        }

    def get_session(self, session_id: str) -> Optional[SessionContext]:
        return self.scaler.get_session(session_id)

    async def expand_session(self, session_id: str, new_model_ids: List[str]) -> Dict[str, Any]:
        request = ExpansionRequest(
            session_id=session_id,
            new_model_ids=new_model_ids
        )
        added = []
        failed = []
        error_msg = None
        try:
            async for event in self.expansion_handler.handle_expansion_request(request):
                if event.get("type") == "expand:confirm":
                    added = event.get("added_models", [])
                elif event.get("type") == "expand:error":
                    error_msg = event.get("error")
                    failed = new_model_ids
        except Exception as e:
            error_msg = str(e)
            failed = new_model_ids
        return {
            "success": len(added) > 0,
            "added_model_ids": added,
            "failed_model_ids": failed,
            "error": error_msg
        }

    def get_summarizer(self) -> Optional[str]:
        primary = self.role_assigner.get_primary_summarizer()
        return primary.model_id if primary else None

    async def update_model_output(self, session_id: str, model_id: str, output: str):
        self.scaler.update_model_output(session_id, model_id, output)
        if self.repo:
            try:
                prompt_tokens = len(ctx.question) // 4 if (ctx := self.scaler.get_session(session_id)) else 0
                await self.repo.save_model_output(
                    session_id, model_id, output,
                    prompt_tokens=prompt_tokens, completion_tokens=len(output) // 4,
                )
            except Exception as e:
                logger.warning(f"Failed to persist output: {e}")

    def get_model_outputs(self, session_id: str) -> Dict[str, str]:
        ctx = self.scaler.get_session(session_id)
        return ctx.model_outputs if ctx else {}

    async def delete_session(self, session_id: str):
        self.scaler.delete_session(session_id)
        if self.repo:
            try:
                await self.repo.delete_session(session_id)
            except Exception as e:
                logger.warning(f"Failed to delete session: {e}")
