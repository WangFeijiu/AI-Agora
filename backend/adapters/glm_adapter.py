"""
智谱 AI GLM 模型适配器
支持 GLM-4, GLM-4-Flash 等智谱 AI 模型
"""
import asyncio
import time
from typing import AsyncIterator, Dict, Any, Optional, List
import httpx
import json

from .base import IModelAdapter, ModelConfig, StreamChunk, ModelResponse, ModelProvider


class GLMAdapter(IModelAdapter):
    """智谱 AI GLM 模型适配器"""

    def __init__(self, config: ModelConfig):
        super().__init__(config)
        if config.provider != ModelProvider.GLM:
            raise ValueError(f"Invalid provider: {config.provider}, expected {ModelProvider.GLM}")

        # 默认智谱 AI API 端点
        if not config.api_endpoint:
            config.api_endpoint = "https://open.bigmodel.cn/api/paas/v4"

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
                        response.raise_for_status()

                        token_count = 0
                        full_content = ""

                        async for line in response.aiter_lines():
                            if not line.strip() or line.strip() == "data: [DONE]":
                                continue

                            # 移除 "data: " 前缀
                            if line.startswith("data: "):
                                line = line[6:]

                            try:
                                chunk_data = json.loads(line)

                                # 提取内容（GLM 某些行 choices 为 null）
                                choices = chunk_data.get("choices")
                                if choices and len(choices) > 0:
                                    choice = choices[0]
                                    delta = choice.get("delta", {})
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
                                                "provider": "glm",
                                                "latency": (time.time() - start_time) * 1000
                                            }
                                        )

                                    # 检查是否完成
                                    if choice.get("finish_reason") == "stop":
                                        yield StreamChunk(
                                            model_id=self.model_id,
                                            chunk="",
                                            token_count=token_count,
                                            is_complete=True,
                                            metadata={
                                                "provider": "glm",
                                                "latency": (time.time() - start_time) * 1000,
                                                "full_output": full_content
                                            }
                                        )
                                        return

                            except json.JSONDecodeError:
                                continue

                        # 如果循环结束但没有收到完成信号
                        yield StreamChunk(
                            model_id=self.model_id,
                            chunk="",
                            token_count=token_count,
                            is_complete=True,
                            metadata={
                                "provider": "glm",
                                "latency": (time.time() - start_time) * 1000,
                                "full_output": full_content
                            }
                        )
                        return

            except httpx.HTTPStatusError as e:
                retry_count += 1
                if retry_count >= self.config.max_retries:
                    raise Exception(f"GLM API error after {retry_count} retries: {e}")
                await asyncio.sleep(2 ** retry_count)  # 指数退避

            except Exception as e:
                retry_count += 1
                if retry_count >= self.config.max_retries:
                    raise Exception(f"GLM API error: {str(e)}")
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
        start_time = time.time()
        full_content = ""
        token_count = 0

        async for chunk in self.stream_generate(messages, context):
            full_content += chunk.chunk
            token_count = chunk.token_count

        latency = (time.time() - start_time) * 1000

        return ModelResponse(
            model_id=self.model_id,
            content=full_content,
            token_count=token_count,
            latency=latency,
            metadata={"provider": "glm"}
        )

    async def health_check(self) -> Dict[str, Any]:
        """
        健康检查

        Returns:
            Dict: 健康状态信息
        """
        try:
            start_time = time.time()

            # 发送简单的测试请求
            test_messages = [{"role": "user", "content": "Hi"}]

            async with httpx.AsyncClient(timeout=10) as client:
                response = await client.post(
                    f"{self.api_endpoint}/chat/completions",
                    headers=self.headers,
                    json={
                        "model": self.model_id,
                        "messages": test_messages,
                        "max_tokens": 5
                    }
                )

                latency = (time.time() - start_time) * 1000

                if response.status_code == 200:
                    return {
                        "status": "healthy",
                        "latency": latency,
                        "model_id": self.model_id,
                        "provider": "glm"
                    }
                else:
                    return {
                        "status": "unhealthy",
                        "error": f"HTTP {response.status_code}",
                        "model_id": self.model_id,
                        "provider": "glm"
                    }

        except Exception as e:
            return {
                "status": "unhealthy",
                "error": str(e),
                "model_id": self.model_id,
                "provider": "glm"
            }
