"""
Backend Adapters Module
统一模型适配器接口和实现
"""
from .base import (
    IModelAdapter,
    ModelConfig,
    ModelProvider,
    StreamChunk,
    ModelResponse
)
from .openai_adapter import OpenAIAdapter
from .anthropic_adapter import AnthropicAdapter
from .google_adapter import GoogleAdapter
from .glm_adapter import GLMAdapter
from .minimax_adapter import MiniMaxAdapter
from .kimi_adapter import KimiAdapter

__all__ = [
    "IModelAdapter",
    "ModelConfig",
    "ModelProvider",
    "StreamChunk",
    "ModelResponse",
    "OpenAIAdapter",
    "AnthropicAdapter",
    "GoogleAdapter",
    "GLMAdapter",
    "MiniMaxAdapter",
    "KimiAdapter"
]
