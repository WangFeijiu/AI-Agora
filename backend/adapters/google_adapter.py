"""
Google 模型适配器
支持 Gemini-Pro, Gemini-Ultra 等 Google 模型
"""
import asyncio
import time
from typing import AsyncIterator, Dict, Any, Optional, List
import httpx
from datetime import datetime

from .base import IModelAdapter, ModelConfig, StreamChunk, ModelResponse, ModelProvider


class GoogleAdapter(IModelAdapter):
    """Google 模型适配器"""

    def __init__(self, config: ModelConfig):
        super().__init__(config)
        if config.provider != ModelProvider.GOOGLE:
            raise ValueError(f"Invalid provider: {config.provider}, expected {ModelProvider.GOOGLE}")

        # 默认 Google AI API 端点
        if not config.api_endpoint:
            config.api_endpoint = "https://generativelanguage.googleapis.com/v1beta"

        self.api_endpoint = config.api_endpoint.rstrip("/")
        self.api_key = config.api_key

    def _convert_messages(self, messages: List[Dict[str, str]]) -> List[Dict[str, Any]]:
        """
        转换消息格式为 Google Gemini 格式
        """
        converted = []
        for msg in messages:
            role = msg["role"]
            # Google 使用 "user" 和 "model" 作为角色
            if role == "assistant":
                role = "model"
            elif role == "system":
                # 将 system 消息转换为 user 消息
                role = "user"

            converted.append({
                "role": role,
                "parts": [{"text": msg["content"]}]
            })
        return converted

    async def stream_generate(
        self,
        messages: List[Dict[str, str]],
        context: Optional[Dict[str, Any]] = None
    ) -> AsyncIterator[StreamChunk]:
        """流式生成响应"""
        converted_messages = self._convert_messages(messages)

        if context and "history" in context:
            converted_messages = self._convert_messages(context["history"]) + converted_messages

        payload = {
            "contents": converted_messages,
            "generationConfig": {
                "temperature": self.config.temperature,
                "maxOutputTokens": self.config.max_tokens
            }
        }

        retry_count = 0
        start_time = time.time()

        while retry_count < self.config.max_retries:
            try:
                url = f"{self.api_endpoint}/models/{self.model_id}:streamGenerateContent?key={self.api_key}"

                async with httpx.AsyncClient(timeout=self.config.timeout) as client:
                    async with client.stream("POST", url, json=payload) as response:
                        response.raise_for_status()

                        token_count = 0

                        async for line in response.aiter_lines():
                            if not line.strip():
                                continue

                            try:
                                import json
                                data = json.loads(line)

                                if "candidates" in data and len(data["candidates"]) > 0:
                                    candidate = data["candidates"][0]
                                    content_part = candidate.get("content", {})
                                    parts = content_part.get("parts", [])

                                    if parts and "text" in parts[0]:
                                        text = parts[0]["text"]
                                        token_count += len(text.split())

                                        yield StreamChunk(
                                            model_id=self.model_id,
                                            chunk=text,
                                            token_count=token_count,
                                            is_complete=False,
                                            metadata={
                                                "latency": int((time.time() - start_time) * 1000),
                                                "retry_count": retry_count
                                            }
                                        )

                                    finish_reason = candidate.get("finishReason")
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
                    raise TimeoutError(f"Model {self.model_id} timeout")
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
        """非流式生成响应"""
        converted_messages = self._convert_messages(messages)

        if context and "history" in context:
            converted_messages = self._convert_messages(context["history"]) + converted_messages

        payload = {
            "contents": converted_messages,
            "generationConfig": {
                "temperature": self.config.temperature,
                "maxOutputTokens": self.config.max_tokens
            }
        }

        retry_count = 0
        start_time = time.time()

        while retry_count < self.config.max_retries:
            try:
                url = f"{self.api_endpoint}/models/{self.model_id}:generateContent?key={self.api_key}"

                async with httpx.AsyncClient(timeout=self.config.timeout) as client:
                    response = await client.post(url, json=payload)
                    response.raise_for_status()

                    data = response.json()
                    candidate = data["candidates"][0]
                    content = candidate["content"]["parts"][0]["text"]
                    token_count = data.get("usageMetadata", {}).get("candidatesTokenCount", 0)

                    return ModelResponse(
                        model_id=self.model_id,
                        content=content,
                        token_count=token_count,
                        latency=(time.time() - start_time) * 1000,
                        metadata={
                            "retry_count": retry_count,
                            "usage": data.get("usageMetadata", {}),
                            "finish_reason": candidate.get("finishReason")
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
        """健康检查"""
        start_time = time.time()

        try:
            url = f"{self.api_endpoint}/models/{self.model_id}?key={self.api_key}"

            async with httpx.AsyncClient(timeout=5) as client:
                response = await client.get(url)
                response.raise_for_status()

                latency = int((time.time() - start_time) * 1000)

                return {
                    "status": "healthy" if latency < 2000 else "degraded",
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
