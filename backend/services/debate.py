"""
辩论服务
封装 DebateController + ContextBuilder + InterruptHandler
"""
import logging
from typing import AsyncGenerator, Dict, List, Any, Optional

from ..adapters.base import IModelAdapter
from ..core.scheduler import ConcurrentScheduler
from ..debate.controller import DebateController, DebateMode, DebateConfig
from ..debate.context_builder import DebateContextBuilder
from ..debate.interrupt import InterruptHandler, get_interrupt_handler

logger = logging.getLogger(__name__)


class DebateService:
    def __init__(self):
        self.scheduler = ConcurrentScheduler()
        self.context_builder = DebateContextBuilder()
        self.interrupt_handler = get_interrupt_handler()
        self.controller = DebateController(
            scheduler=self.scheduler,
            context_builder=self.context_builder,
            interrupt_handler=self.interrupt_handler
        )

    async def start_debate(
        self,
        session_id: str,
        question: str,
        model_outputs: Dict[str, str],
        adapters: Dict[str, IModelAdapter],
        mode: str = "sequential",
        max_rounds: int = 3
    ) -> AsyncGenerator[Dict[str, Any], None]:
        import time as _time

        for model_id, content in model_outputs.items():
            self.context_builder.add_model_output(
                session_id=session_id,
                model_id=model_id,
                content=content,
                token_count=len(content.split()),
                timestamp=_time.time()
            )

        debate_mode = DebateMode.SEQUENTIAL if mode == "sequential" else DebateMode.CONCURRENT
        config = DebateConfig(
            mode=debate_mode,
            max_rounds=max_rounds,
            enable_interrupt=True
        )

        adapter_list = [adapters[mid] for mid in model_outputs if mid in adapters]

        async for event in self.controller.start_debate(
            session_id=session_id,
            original_question=question,
            adapters=adapter_list,
            config=config
        ):
            yield event

    def stop_debate(self, session_id: str):
        self.interrupt_handler.trigger_interrupt(session_id)

    def get_session(self, session_id: str):
        return self.controller.get_session(session_id)
