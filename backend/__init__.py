"""
Backend Module
AI Debate & Decision System Backend
"""
from .adapters import (
    IModelAdapter,
    ModelConfig,
    ModelProvider,
    StreamChunk,
    ModelResponse,
    OpenAIAdapter,
    AnthropicAdapter,
    GoogleAdapter
)
from .core import (
    ConcurrentScheduler,
    AsyncQueue,
    ScheduledTask,
    TaskStatus,
    DynamicScaler,
    SessionContext
)

__version__ = "1.0.0"

__all__ = [
    # Adapters
    "IModelAdapter",
    "ModelConfig",
    "ModelProvider",
    "StreamChunk",
    "ModelResponse",
    "OpenAIAdapter",
    "AnthropicAdapter",
    "GoogleAdapter",
    # Core
    "ConcurrentScheduler",
    "AsyncQueue",
    "ScheduledTask",
    "TaskStatus",
    "DynamicScaler",
    "SessionContext"
]
