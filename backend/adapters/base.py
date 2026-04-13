"""
统一模型适配器接口（IModelAdapter）
定义所有模型适配器必须实现的抽象接口
"""
from abc import ABC, abstractmethod
from typing import AsyncIterator, Dict, Any, Optional, List
from dataclasses import dataclass
from enum import Enum


class ModelProvider(str, Enum):
    """模型提供商枚举"""
    OPENAI = "openai"
    ANTHROPIC = "anthropic"
    GOOGLE = "google"
    DEEPSEEK = "deepseek"
    GLM = "glm"
    MINIMAX = "minimax"
    KIMI = "kimi"


@dataclass
class ModelConfig:
    """模型配置"""
    model_id: str
    provider: ModelProvider
    api_key: str
    api_endpoint: str
    temperature: float = 0.7
    max_tokens: int = 4096  # 增加到 4096 以支持更长的辩论输出
    timeout: int = 60  # 增加超时时间到 60 秒（辩论可能需要更长时间）
    max_retries: int = 3  # 最大重试次数


@dataclass
class StreamChunk:
    """流式输出数据块"""
    model_id: str
    chunk: str
    token_count: int
    is_complete: bool
    metadata: Dict[str, Any]


@dataclass
class ModelResponse:
    """模型完整响应"""
    model_id: str
    content: str
    token_count: int
    latency: float  # 响应延迟（毫秒）
    metadata: Dict[str, Any]


class IModelAdapter(ABC):
    """
    统一模型适配器抽象接口
    所有模型适配器必须实现此接口
    """

    def __init__(self, config: ModelConfig):
        """
        初始化适配器

        Args:
            config: 模型配置
        """
        self.config = config
        self.model_id = config.model_id
        self.provider = config.provider

    @abstractmethod
    async def stream_generate(
        self,
        messages: List[Dict[str, str]],
        context: Optional[Dict[str, Any]] = None
    ) -> AsyncIterator[StreamChunk]:
        """
        流式生成响应

        Args:
            messages: 对话消息列表，格式 [{"role": "user", "content": "..."}]
            context: 可选的上下文信息（用于辩论阶段注入历史对话）

        Yields:
            StreamChunk: 流式输出数据块

        Raises:
            TimeoutError: 超时异常
            Exception: 其他异常
        """
        pass

    @abstractmethod
    async def generate(
        self,
        messages: List[Dict[str, str]],
        context: Optional[Dict[str, Any]] = None
    ) -> ModelResponse:
        """
        非流式生成响应（用于测试或特殊场景）

        Args:
            messages: 对话消息列表
            context: 可选的上下文信息

        Returns:
            ModelResponse: 完整响应
        """
        pass

    @abstractmethod
    async def health_check(self) -> Dict[str, Any]:
        """
        健康检查

        Returns:
            Dict: 健康状态信息
                {
                    "status": "healthy" | "degraded" | "unavailable",
                    "latency": int,  # 延迟（毫秒）
                    "last_check": str  # ISO 8601 时间戳
                }
        """
        pass

    def _encrypt_api_key(self, api_key: str) -> str:
        """
        加密 API Key（用于日志记录）

        Args:
            api_key: 原始 API Key

        Returns:
            str: 脱敏后的 API Key（如 sk-***abc）
        """
        if len(api_key) <= 6:
            return "***"
        return f"{api_key[:3]}***{api_key[-3:]}"

    def get_masked_config(self) -> Dict[str, Any]:
        """
        获取脱敏后的配置（用于日志和前端显示）

        Returns:
            Dict: 脱敏配置
        """
        return {
            "model_id": self.config.model_id,
            "provider": self.config.provider.value,
            "api_endpoint": self.config.api_endpoint,
            "api_key": self._encrypt_api_key(self.config.api_key),
            "temperature": self.config.temperature,
            "max_tokens": self.config.max_tokens,
            "timeout": self.config.timeout,
            "max_retries": self.config.max_retries
        }
