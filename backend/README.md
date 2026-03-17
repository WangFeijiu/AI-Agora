# Epic 2.1: 模型调度器（Model Orchestrator）

## 📋 概述

本模块实现了 AI Debate & Decision System 的核心模型调度引擎，包括：

1. **统一模型适配器接口（IModelAdapter）** - 抽象接口，支持多种 LLM 提供商
2. **并发调度引擎（ConcurrentScheduler）** - 异步任务队列、超时检测、重试机制
3. **动态扩容控制器（DynamicScaler）** - 单模型→多模型热切换、上下文注入

## 🏗️ 架构设计

```
backend/
├── adapters/              # 模型适配器
│   ├── __init__.py
│   ├── base.py           # 抽象接口
│   ├── openai_adapter.py # OpenAI 适配器
│   ├── anthropic_adapter.py # Anthropic 适配器
│   └── google_adapter.py # Google 适配器
├── core/                 # 核心引擎
│   ├── __init__.py
│   ├── scheduler.py      # 并发调度器
│   └── scaler.py         # 动态扩容控制器
└── __init__.py
```

## 🚀 快速开始

### 1. 安装依赖

```bash
pip install httpx asyncio
```

### 2. 基本使用

```python
import asyncio
from backend.adapters import OpenAIAdapter, AnthropicAdapter, ModelConfig, ModelProvider
from backend.core import ConcurrentScheduler

# 配置模型
openai_config = ModelConfig(
    model_id="gpt-4",
    provider=ModelProvider.OPENAI,
    api_key="your-openai-key",
    api_endpoint="https://api.openai.com/v1"
)

anthropic_config = ModelConfig(
    model_id="claude-3-opus",
    provider=ModelProvider.ANTHROPIC,
    api_key="your-anthropic-key",
    api_endpoint="https://api.anthropic.com/v1"
)

# 创建适配器
openai_adapter = OpenAIAdapter(openai_config)
anthropic_adapter = AnthropicAdapter(anthropic_config)

# 创建调度器
scheduler = ConcurrentScheduler(timeout=30, max_concurrent=10)

# 并发调用
async def main():
    messages = [{"role": "user", "content": "What is AI?"}]
    adapters = [openai_adapter, anthropic_adapter]

    async for event in scheduler.schedule_stream(adapters, messages):
        print(f"[{event['model_id']}] {event['chunk']}")

asyncio.run(main())
```

### 3. 动态扩容示例

```python
from backend.core import DynamicScaler

# 创建扩容控制器
scaler = DynamicScaler()

# 注册适配器
scaler.register_adapter("gpt-4", openai_adapter)
scaler.register_adapter("claude-3-opus", anthropic_adapter)

# 创建会话（单模型）
session = scaler.create_session(
    session_id="session-001",
    question="What is AI?",
    initial_models=["gpt-4"]
)

# 动态扩容（添加新模型）
async def expand():
    async for event in scaler.expand_models("session-001", ["claude-3-opus"]):
        print(event)

asyncio.run(expand())
```

## 📚 核心组件

### 1. IModelAdapter（统一适配器接口）

所有模型适配器必须实现的抽象接口：

```python
class IModelAdapter(ABC):
    async def stream_generate(
        self,
        messages: List[Dict[str, str]],
        context: Optional[Dict[str, Any]] = None
    ) -> AsyncIterator[StreamChunk]:
        """流式生成响应"""
        pass

    async def generate(
        self,
        messages: List[Dict[str, str]],
        context: Optional[Dict[str, Any]] = None
    ) -> ModelResponse:
        """非流式生成响应"""
        pass

    async def health_check(self) -> Dict[str, Any]:
        """健康检查"""
        pass
```

### 2. ConcurrentScheduler（并发调度器）

特性：
- ✅ 异步任务队列（AsyncQueue）
- ✅ 超时检测（30 秒硬编码）
- ✅ 重试机制（最多 3 次，指数退避）
- ✅ 并发控制（最大 10 个并发任务）

### 3. DynamicScaler（动态扩容控制器）

特性：
- ✅ 单模型→多模型热切换
- ✅ 上下文注入（新模型自动带入历史对话）
- ✅ 会话管理
- ✅ 模型输出追踪

## 🔒 安全约束

1. **API Key 加密存储**
   - 所有 API Key 在日志中自动脱敏（`sk-***abc`）
   - 使用 `get_masked_config()` 获取脱敏配置

2. **超时保护**
   - 硬编码 30 秒超时
   - 超时模型不阻塞其他模型

3. **错误隔离**
   - 单个模型失败不影响其他模型
   - 自动重试机制（指数退避）

## 🧪 测试

```python
# 健康检查
async def test_health():
    status = await openai_adapter.health_check()
    print(status)
    # {"status": "healthy", "latency": 120, "last_check": "2026-03-16T..."}

asyncio.run(test_health())
```

## 📝 技术栈

- Python 3.11+
- httpx（异步 HTTP 客户端）
- asyncio（异步编程）
- dataclasses（数据类）

## 🎯 验收标准

- [x] 统一模型适配器接口（IModelAdapter）
- [x] OpenAI Adapter 实现
- [x] Anthropic Adapter 实现
- [x] Google Adapter 实现
- [x] 并发调度引擎（ConcurrentScheduler）
- [x] 异步任务队列（AsyncQueue）
- [x] 超时检测机制（30 秒）
- [x] 重试机制（最多 3 次，指数退避）
- [x] 动态扩容控制器（DynamicScaler）
- [x] 单模型→多模型热切换
- [x] 上下文注入机制

## 📄 协议遵循

本实现严格遵循以下协议：
- `contracts/types/StateEnum.ts` - 系统状态枚举
- `contracts/types/EventTypes.ts` - 事件类型定义
- `contracts/api/API.contract.yaml` - HTTP API 契约
- `contracts/schemas/SSE.schema.json` - SSE Payload 规范

## 🔗 相关文档

- [系统级规划文档](../claude.md)
- [API 契约](../contracts/api/API.contract.yaml)
- [状态机规范](../contracts/specs/StateMachine.spec.md)

---

**版本**: 1.0.0
**最后更新**: 2026-03-16
**负责 Agent**: BE-Model-Orchestrator
