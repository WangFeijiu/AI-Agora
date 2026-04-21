"""
流式传输服务
提供 SSE 事件生成，不导入 FastAPI
"""
import json
import asyncio
import logging
from typing import AsyncGenerator, Dict, List, Any

from ..adapters.base import IModelAdapter

logger = logging.getLogger(__name__)


class StreamingService:
    def __init__(self):
        self._msg_counter = 0

    def _next_id(self) -> str:
        self._msg_counter += 1
        return f"msg-{self._msg_counter:03d}"

    def _sse(self, event: str, data: Dict[str, Any]) -> str:
        return f"event: {event}\nid: {self._next_id()}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"

    def _state_change(self, from_s: str, to_s: str) -> str:
        return self._sse("state:change", {"from": from_s, "to": to_s})

    async def stream_session(
        self,
        session_id: str,
        messages: list,
        model_ids: List[str],
        adapters: Dict[str, IModelAdapter],
        on_output=None
    ) -> AsyncGenerator[str, None]:
        yield self._state_change("idle", "multi_gen")

        selected = {mid: adapters[mid] for mid in model_ids if mid in adapters}
        queue: asyncio.Queue = asyncio.Queue()

        async def run_model(model_id: str, adapter: IModelAdapter):
            await queue.put(self._sse("model:stream:start", {"modelId": model_id}))
            full_text = []
            try:
                async for chunk in adapter.stream_generate(messages):
                    full_text.append(chunk.chunk)
                    await queue.put(self._sse("model:stream:chunk", {
                        "modelId": model_id,
                        "chunk": chunk.chunk,
                    }))
            except Exception as e:
                logger.error(f"Model {model_id} stream error: {e}")
                await queue.put(self._sse("model:stream:error", {
                    "modelId": model_id,
                    "error": str(e)[:200]
                }))
            await queue.put(self._sse("model:stream:end", {
                "modelId": model_id,
                "isComplete": True
            }))
            if on_output:
                on_output(session_id, model_id, "".join(full_text))

        async def run_all():
            tasks = [run_model(mid, a) for mid, a in selected.items()]
            await asyncio.gather(*tasks, return_exceptions=True)
            await queue.put(None)

        task = asyncio.create_task(run_all())

        while True:
            try:
                item = await asyncio.wait_for(queue.get(), timeout=60)
            except asyncio.TimeoutError:
                yield self._sse("heartbeat", {"ts": __import__('time').time()})
                continue
            if item is None:
                break
            yield item

        yield self._state_change("multi_gen", "completed")
