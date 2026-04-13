"""
Kimi 模型适配器
支持 kimi-k2-thinking 等 Kimi 模型（使用 Anthropic 兼容 API）
"""
import asyncio
import time
from typing import AsyncIterator, Dict, Any, Optional, List
import httpx
from datetime import datetime

from .base import IModelAdapter, ModelConfig, StreamChunk, ModelResponse, ModelProvider


class KimiAdapter(IModelAdapter):
    """Kimi 模型适配器（使用 Anthropic 兼容 API）"""

    def __init__(self, config: ModelConfig):
        super().__init__(config)
        if config.provider != ModelProvider.KIMI:
            raise ValueError(f"Invalid provider: {config.provider}, expected {ModelProvider.KIMI}")

        # Kimi API 端点
        if not config.api_endpoint:
            config.api_endpoint = "https://api.kimi.com/coding"

        self.api_endpoint = config.api_endpoint.rstrip("/")
        self.headers = {
            "x-api-key": config.api_key,
            "anthropic-version": "2023-06-01",
            "Content-Type": "application/json"
        }

    def _convert_messages(self, messages: List[Dict[str, str]]) -> tuple[Optional[str], List[Dict[str, Any]]]:
        """
        转换消息格式为 Anthropic/Kimi 格式
        返回 (system_prompt, messages)
        """
        system_prompt = None
        converted = []

        for msg in messages:
            role = msg["role"]
            content = msg["content"]

            if role == "system":
                # Kimi 支持 system 参数
                system_prompt = content
            else:
                # 确保内容是数组格式
                if isinstance(content, str):
                    content = [{"type": "text", "text": content}]
                converted.append({"role": role, "content": content})

        return system_prompt, converted

    async def stream_generate(
        self,
        messages: List[Dict[str, str]],
        context: Optional[Dict[str, Any]] = None
    ) -> AsyncIterator[StreamChunk]:
        """
        流式生成响应
        """
        # 转换消息格式
        system_prompt, converted_messages = self._convert_messages(messages)

        # 如果有上下文，注入历史对话
        if context and "history" in context:
            _, history_messages = self._convert_messages(context["history"])
            converted_messages = history_messages + converted_messages

        # 构建请求 payload
        payload = {
            "model": self.model_id,
            "messages": converted_messages,
            "max_tokens": self.config.max_tokens,
            "temperature": self.config.temperature,
            "stream": True
        }

        if system_prompt:
            payload["system"] = system_prompt

        retry_count = 0
        start_time = time.time()

        while retry_count < self.config.max_retries:
            try:
                async with httpx.AsyncClient(timeout=self.config.timeout) as client:
                    async with client.stream(
                        "POST",
                        f"{self.api_endpoint}/v1/messages",
                        headers=self.headers,
                        json=payload
                    ) as response:
                        response.raise_for_status()

                        token_count = 0
                        full_content = ""
                        thinking_content = ""

                        async for line in response.aiter_lines():
                            if not line.strip():
                                continue

                            # Kimi 使用 "data:" 格式（没有空格），Anthropic 使用 "data: " 格式
                            if line.startswith("data:"):
                                data_str = line[5:].strip()  # 移除 "data:" 并去除空格

                                try:
                                    import json
                                    data = json.loads(data_str)

                                    # Kimi/Anthropic 的流式响应格式
                                    event_type = data.get("type")

                                    if event_type == "content_block_delta":
                                        delta = data.get("delta", {})
                                        delta_type = delta.get("type")

                                        # 处理 thinking 内容
                                        if delta_type == "thinking_delta":
                                            thinking = delta.get("thinking", "")
                                            thinking_content += thinking
                                            # 可以选择是否输出 thinking 内容
                                            # 这里我们记录但不输出到用户界面
                                            continue

                                        # 处理文本内容
                                        elif delta_type == "text_delta":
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
                                                        "provider": "kimi",
                                                        "latency": int((time.time() - start_time) * 1000),
                                                        "retry_count": retry_count,
                                                        "has_thinking": bool(thinking_content)
                                                    }
                                                )

                                    elif event_type == "message_stop":
                                        yield StreamChunk(
                                            model_id=self.model_id,
                                            chunk="",
                                            token_count=token_count,
                                            is_complete=True,
                                            metadata={
                                                "provider": "kimi",
                                                "latency": int((time.time() - start_time) * 1000),
                                                "retry_count": retry_count,
                                                "stop_reason": data.get("stop_reason"),
                                                "full_output": full_content,
                                                "thinking": thinking_content if thinking_content else None
                                            }
                                        )
                                        return

                                except json.JSONDecodeError:
                                    continue

            except httpx.TimeoutException:
                retry_count += 1
                if retry_count >= self.config.max_retries:
                    raise TimeoutError(f"Kimi model {self.model_id} timeout after {self.config.max_retries} retries")
                await asyncio.sleep(2 ** retry_count)

            except httpx.HTTPStatusError as e:
                # 读取响应内容以获取错误详情
                error_content = ""
                try:
                    error_content = e.response.text
                except Exception:
                    # 流式响应无法直接读取，尝试其他方式
                    pass

                retry_count += 1
                if retry_count >= self.config.max_retries:
                    # 检查是否是token耗尽
                    if e.response.status_code == 402 or "quota" in error_content.lower() or "balance" in error_content.lower():
                        raise Exception(f"[余额不足] Kimi API token已耗尽，请充值后重试")
                    elif e.response.status_code == 429:
                        raise Exception(f"[请求限流] Kimi API请求过于频繁，请稍后重试")
                    else:
                        raise Exception(f"[API错误] Kimi API返回 {e.response.status_code}: {error_content[:200]}")
                await asyncio.sleep(2 ** retry_count)

            except Exception as e:
                error_msg = str(e)
                retry_count += 1
                if retry_count >= self.config.max_retries:
                    # 检查常见错误类型
                    if "Attempted to access streaming response content" in error_msg:
                        raise Exception(f"[响应错误] Kimi API返回了错误响应，可能是token耗尽或API异常")
                    elif "timeout" in error_msg.lower():
                        raise Exception(f"[超时错误] Kimi API响应超时")
                    else:
                        raise Exception(f"[未知错误] Kimi模型调用失败: {error_msg}")
                await asyncio.sleep(2 ** retry_count)

    async def generate(
        self,
        messages: List[Dict[str, str]],
        context: Optional[Dict[str, Any]] = None
    ) -> ModelResponse:
        """
        非流式生成响应
        """
        system_prompt, converted_messages = self._convert_messages(messages)

        if context and "history" in context:
            _, history_messages = self._convert_messages(context["history"])
            converted_messages = history_messages + converted_messages

        payload = {
            "model": self.model_id,
            "messages": converted_messages,
            "max_tokens": self.config.max_tokens,
            "temperature": self.config.temperature,
            "stream": False
        }

        if system_prompt:
            payload["system"] = system_prompt

        retry_count = 0
        start_time = time.time()

        while retry_count < self.config.max_retries:
            try:
                async with httpx.AsyncClient(timeout=self.config.timeout) as client:
                    response = await client.post(
                        f"{self.api_endpoint}/v1/messages",
                        headers=self.headers,
                        json=payload
                    )
                    response.raise_for_status()

                    data = response.json()

                    # 提取文本内容
                    content_blocks = data.get("content", [])
                    text_content = ""
                    thinking_content = ""

                    for block in content_blocks:
                        if block.get("type") == "thinking":
                            thinking_content = block.get("thinking", "")
                        elif block.get("type") == "text":
                            text_content = block.get("text", "")

                    token_count = data.get("usage", {}).get("output_tokens", 0)

                    return ModelResponse(
                        model_id=self.model_id,
                        content=text_content,
                        token_count=token_count,
                        latency=(time.time() - start_time) * 1000,
                        metadata={
                            "provider": "kimi",
                            "retry_count": retry_count,
                            "usage": data.get("usage"),
                            "stop_reason": data.get("stop_reason"),
                            "thinking": thinking_content if thinking_content else None
                        }
                    )

            except httpx.TimeoutException:
                retry_count += 1
                if retry_count >= self.config.max_retries:
                    raise TimeoutError(f"Kimi model {self.model_id} timeout")
                await asyncio.sleep(2 ** retry_count)

            except Exception as e:
                retry_count += 1
                if retry_count >= self.config.max_retries:
                    raise Exception(f"Kimi model {self.model_id} failed: {str(e)}")
                await asyncio.sleep(2 ** retry_count)

    async def health_check(self) -> Dict[str, Any]:
        """
        健康检查
        """
        start_time = time.time()

        try:
            async with httpx.AsyncClient(timeout=5) as client:
                response = await client.post(
                    f"{self.api_endpoint}/v1/messages",
                    headers=self.headers,
                    json={
                        "model": self.model_id,
                        "messages": [{"role": "user", "content": [{"type": "text", "text": "Hi"}]}],
                        "max_tokens": 10
                    }
                )
                response.raise_for_status()

                latency = int((time.time() - start_time) * 1000)

                return {
                    "status": "healthy" if latency < 2000 else "degraded",
                    "latency": latency,
                    "model_id": self.model_id,
                    "provider": "kimi",
                    "last_check": datetime.utcnow().isoformat()
                }

        except Exception as e:
            return {
                "status": "unavailable",
                "latency": int((time.time() - start_time) * 1000),
                "model_id": self.model_id,
                "provider": "kimi",
                "last_check": datetime.utcnow().isoformat(),
                "error": str(e)
            }
