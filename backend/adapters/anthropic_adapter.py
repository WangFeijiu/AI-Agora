"""
Anthropic 模型适配器
支持 Claude-3-Opus, Claude-3-Sonnet 等 Anthropic 模型
"""
import asyncio
import time
from typing import AsyncIterator, Dict, Any, Optional, List
import httpx
from datetime import datetime

from .base import IModelAdapter, ModelConfig, StreamChunk, ModelResponse, ModelProvider


class AnthropicAdapter(IModelAdapter):
    """Anthropic 模型适配器"""

    def __init__(self, config: ModelConfig):
        super().__init__(config)
        if config.provider != ModelProvider.ANTHROPIC:
            raise ValueError(f"Invalid provider: {config.provider}, expected {ModelProvider.ANTHROPIC}")

        # 默认 Anthropic API 端点
        if not config.api_endpoint:
            config.api_endpoint = "https://api.anthropic.com/v1"

        self.api_endpoint = config.api_endpoint.rstrip("/")
        self.headers = {
            "x-api-key": config.api_key,
            "anthropic-version": "2023-06-01",
            "Content-Type": "application/json"
        }

    def _convert_messages(self, messages: List[Dict[str, str]]) -> List[Dict[str, str]]:
        """
        转换消息格式为 Anthropic 格式
        Anthropic 不支持 system role，需要转换为 user message
        """
        converted = []
        for msg in messages:
            role = msg["role"]
            if role == "system":
                # 将 system 消息转换为 user 消息
                converted.append({"role": "user", "content": msg["content"]})
            else:
                converted.append(msg)
        return converted

    async def stream_generate(
        self,
        messages: List[Dict[str, str]],
        context: Optional[Dict[str, Any]] = None
    ) -> AsyncIterator[StreamChunk]:
        """
        流式生成响应
        """
        # 转换消息格式
        converted_messages = self._convert_messages(messages)

        # 如果有上下文，注入历史对话
        if context and "history" in context:
            converted_messages = self._convert_messages(context["history"]) + converted_messages

        # 构建请求 payload
        payload = {
            "model": self.model_id,
            "messages": converted_messages,
            "max_tokens": self.config.max_tokens,
            "temperature": self.config.temperature,
            "stream": True
        }

        retry_count = 0
        start_time = time.time()

        while retry_count < self.config.max_retries:
            try:
                async with httpx.AsyncClient(timeout=self.config.timeout) as client:
                    async with client.stream(
                        "POST",
                        f"{self.api_endpoint}/messages",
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
                            if not line.strip():
                                continue

                            if line.startswith("data: "):
                                try:
                                    import json
                                    data = json.loads(line[6:])

                                    # Anthropic 的流式响应格式
                                    event_type = data.get("type")

                                    if event_type == "content_block_delta":
                                        delta = data.get("delta", {})
                                        content = delta.get("text", "")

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

                                    elif event_type == "message_stop":
                                        yield StreamChunk(
                                            model_id=self.model_id,
                                            chunk="",
                                            token_count=token_count,
                                            is_complete=True,
                                            metadata={
                                                "latency": int((time.time() - start_time) * 1000),
                                                "retry_count": retry_count,
                                                "stop_reason": data.get("stop_reason")
                                            }
                                        )
                                        return

                                except json.JSONDecodeError:
                                    continue

            except httpx.TimeoutException:
                retry_count += 1
                if retry_count >= self.config.max_retries:
                    raise TimeoutError(f"Model {self.model_id} timeout after {self.config.max_retries} retries")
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
        """
        converted_messages = self._convert_messages(messages)

        if context and "history" in context:
            converted_messages = self._convert_messages(context["history"]) + converted_messages

        payload = {
            "model": self.model_id,
            "messages": converted_messages,
            "max_tokens": self.config.max_tokens,
            "temperature": self.config.temperature,
            "stream": False
        }

        retry_count = 0
        start_time = time.time()

        while retry_count < self.config.max_retries:
            try:
                async with httpx.AsyncClient(timeout=self.config.timeout) as client:
                    response = await client.post(
                        f"{self.api_endpoint}/messages",
                        headers=self.headers,
                        json=payload
                    )
                    response.raise_for_status()

                    data = response.json()
                    content = data["content"][0]["text"]
                    token_count = data["usage"]["output_tokens"]

                    return ModelResponse(
                        model_id=self.model_id,
                        content=content,
                        token_count=token_count,
                        latency=(time.time() - start_time) * 1000,
                        metadata={
                            "retry_count": retry_count,
                            "usage": data["usage"],
                            "stop_reason": data.get("stop_reason")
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
        """
        start_time = time.time()

        try:
            # Anthropic 没有专门的健康检查端点，使用简单的消息测试
            async with httpx.AsyncClient(timeout=5) as client:
                response = await client.post(
                    f"{self.api_endpoint}/messages",
                    headers=self.headers,
                    json={
                        "model": self.model_id,
                        "messages": [{"role": "user", "content": "Hi"}],
                        "max_tokens": 10
                    }
                )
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
