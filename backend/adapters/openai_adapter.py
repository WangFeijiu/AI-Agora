"""
OpenAI 模型适配器
支持 GPT-4, GPT-3.5-turbo 等 OpenAI 模型
"""
import asyncio
import time
from typing import AsyncIterator, Dict, Any, Optional, List
import httpx
from datetime import datetime

from .base import IModelAdapter, ModelConfig, StreamChunk, ModelResponse, ModelProvider


class OpenAIAdapter(IModelAdapter):
    """OpenAI 模型适配器"""

    def __init__(self, config: ModelConfig):
        super().__init__(config)
        if config.provider != ModelProvider.OPENAI:
            raise ValueError(f"Invalid provider: {config.provider}, expected {ModelProvider.OPENAI}")

        # 默认 OpenAI API 端点
        if not config.api_endpoint:
            config.api_endpoint = "https://api.openai.com/v1"

        self.api_endpoint = config.api_endpoint.rstrip("/")
        self.headers = {
            "Authorization": f"Bearer {config.api_key}",
            "Content-Type": "application/json"
        }

    async def stream_generate(
        self,
        messages: List[Dict[str, str]],
        context: Optional[Dict[str, Any]] = None
    ) -> AsyncIterator[StreamChunk]:
        """
        流式生成响应

        Args:
            messages: 对话消息列表
            context: 可选的上下文信息

        Yields:
            StreamChunk: 流式输出数据块
        """
        # 构建请求 payload
        payload = {
            "model": self.model_id,
            "messages": messages,
            "temperature": self.config.temperature,
            "max_tokens": self.config.max_tokens,
            "stream": True
        }

        # 如果有上下文，注入到 messages 中
        if context and "history" in context:
            messages = context["history"] + messages

        retry_count = 0
        start_time = time.time()

        while retry_count < self.config.max_retries:
            try:
                async with httpx.AsyncClient(timeout=self.config.timeout) as client:
                    async with client.stream(
                        "POST",
                        f"{self.api_endpoint}/chat/completions",
                        headers=self.headers,
                        json=payload
                    ) as response:
                        # 流式响应需要先读取错误体
                        if response.status_code >= 400:
                            await response.aread()
                            raise Exception(f"HTTP {response.status_code}: {response.text[:500]}")

                        token_count = 0
                        full_content = ""

                        async for line in response.aiter_lines():
                            if not line.strip() or line.strip() == "data: [DONE]":
                                continue

                            if line.startswith("data: "):
                                try:
                                    import json
                                    data = json.loads(line[6:])

                                    if "choices" in data and len(data["choices"]) > 0:
                                        delta = data["choices"][0].get("delta", {})
                                        content = delta.get("content", "")

                                        if content:
                                            token_count += 1
                                            full_content += content

                                            yield StreamChunk(
                                                model_id=self.model_id,
                                                chunk=content,
                                                token_count=token_count,
                                                is_complete=False,
                                                metadata={
                                                    "latency": int((time.time() - start_time) * 1000),
                                                    "retry_count": retry_count
                                                }
                                            )

                                        # 检查是否完成
                                        finish_reason = data["choices"][0].get("finish_reason")
                                        if finish_reason:
                                            yield StreamChunk(
                                                model_id=self.model_id,
                                                chunk="",
                                                token_count=token_count,
                                                is_complete=True,
                                                metadata={
                                                    "latency": int((time.time() - start_time) * 1000),
                                                    "retry_count": retry_count,
                                                    "finish_reason": finish_reason
                                                }
                                            )
                                            return

                                except json.JSONDecodeError:
                                    continue

            except httpx.TimeoutException:
                retry_count += 1
                if retry_count >= self.config.max_retries:
                    raise TimeoutError(f"Model {self.model_id} timeout after {self.config.max_retries} retries")
                # 指数退避
                await asyncio.sleep(2 ** retry_count)

            except Exception as e:
                retry_count += 1
                if retry_count >= self.config.max_retries:
                    raise Exception(f"Model {self.model_id} failed: {str(e)}")
                await asyncio.sleep(2 ** retry_count)

    async def generate(
        self,
        messages: List[Dict[str, str]],
        context: Optional[Dict[str, Any]] = None
    ) -> ModelResponse:
        """
        非流式生成响应

        Args:
            messages: 对话消息列表
            context: 可选的上下文信息

        Returns:
            ModelResponse: 完整响应
        """
        # 构建请求 payload
        payload = {
            "model": self.model_id,
            "messages": messages,
            "temperature": self.config.temperature,
            "max_tokens": self.config.max_tokens,
            "stream": False
        }

        if context and "history" in context:
            messages = context["history"] + messages

        retry_count = 0
        start_time = time.time()

        while retry_count < self.config.max_retries:
            try:
                async with httpx.AsyncClient(timeout=self.config.timeout) as client:
                    response = await client.post(
                        f"{self.api_endpoint}/chat/completions",
                        headers=self.headers,
                        json=payload
                    )
                    response.raise_for_status()

                    data = response.json()
                    content = data["choices"][0]["message"]["content"]
                    token_count = data["usage"]["completion_tokens"]

                    return ModelResponse(
                        model_id=self.model_id,
                        content=content,
                        token_count=token_count,
                        latency=(time.time() - start_time) * 1000,
                        metadata={
                            "retry_count": retry_count,
                            "usage": data["usage"]
                        }
                    )

            except httpx.TimeoutException:
                retry_count += 1
                if retry_count >= self.config.max_retries:
                    raise TimeoutError(f"Model {self.model_id} timeout")
                await asyncio.sleep(2 ** retry_count)

            except Exception as e:
                retry_count += 1
                if retry_count >= self.config.max_retries:
                    raise Exception(f"Model {self.model_id} failed: {str(e)}")
                await asyncio.sleep(2 ** retry_count)

    async def health_check(self) -> Dict[str, Any]:
        """
        健康检查

        Returns:
            Dict: 健康状态信息
        """
        start_time = time.time()

        try:
            async with httpx.AsyncClient(timeout=5) as client:
                response = await client.get(
                    f"{self.api_endpoint}/models",
                    headers=self.headers
                )
                response.raise_for_status()

                latency = int((time.time() - start_time) * 1000)

                return {
                    "status": "healthy" if latency < 1000 else "degraded",
                    "latency": latency,
                    "last_check": datetime.utcnow().isoformat()
                }

        except Exception as e:
            return {
                "status": "unavailable",
                "latency": int((time.time() - start_time) * 1000),
                "last_check": datetime.utcnow().isoformat(),
                "error": str(e)
            }
