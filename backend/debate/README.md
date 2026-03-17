# 辩论编排器（Debate Orchestrator）

## 概述

辩论编排器是 AI 决策与辩论协作系统的核心模块之一，负责实现 Epic 2.3 的功能。它管理多个 AI 模型之间的辩论流程，支持顺序和并发两种辩论模式，并提供完善的人工干预机制。

## 模块组成

### 1. 辩论轮次控制器（DebateController）

**文件**: `controller.py`

**功能**:
- 管理辩论流程的整体控制
- 支持两种辩论模式：
  - **顺序流模式（Sequential）**: 模型按顺序依次发言，A 先反驳 B，然后 B 反驳 A
  - **并发流模式（Concurrent）**: 所有模型同时生成反驳内容
- 支持多轮辩论（可配置轮数）
- 集成人工干预处理
- 保存辩论历史记录

**核心类**:
- `DebateController`: 主控制器
- `DebateMode`: 辩论模式枚举
- `DebateConfig`: 辩论配置
- `DebateSession`: 辩论会话
- `DebateRound`: 辩论轮次记录

### 2. 人工干预处理器（InterruptHandler）

**文件**: `interrupt.py`

**功能**:
- 监听 USER_INTERRUPT 事件
- 立即终止当前流式输出
- 保存已完成的辩论轮次
- 支持暂停/恢复功能
- 提供回调机制

**核心类**:
- `InterruptHandler`: 中断处理器
- `InterruptSignal`: 中断信号类型
- `InterruptEvent`: 中断事件
- `InterruptState`: 中断状态

### 3. 上下文构建器（DebateContextBuilder）

**文件**: `context_builder.py`

**功能**:
- 提取所有模型的首轮输出
- 注入辩论 Prompt（引导模型寻找对方漏洞）
- 构建辩论上下文（包含其他模型的观点）
- 格式化对手观点
- 管理会话数据

**核心类**:
- `DebateContextBuilder`: 上下文构建器
- `DebateContext`: 辩论上下文
- `ModelOutput`: 模型输出记录

## 使用示例

### 基础使用

```python
import asyncio
from backend.debate import DebateController, DebateMode, DebateConfig
from backend.debate import DebateContextBuilder, InterruptHandler
from backend.core.scheduler import ConcurrentScheduler
from backend.adapters.openai_adapter import OpenAIAdapter
from backend.adapters.anthropic_adapter import AnthropicAdapter

async def main():
    # 初始化组件
    scheduler = ConcurrentScheduler(timeout=30, max_concurrent=10)
    context_builder = DebateContextBuilder()
    interrupt_handler = InterruptHandler()

    # 创建辩论控制器
    controller = DebateController(
        scheduler=scheduler,
        context_builder=context_builder,
        interrupt_handler=interrupt_handler
    )

    # 准备模型适配器
    adapters = [
        OpenAIAdapter(config=openai_config),
        AnthropicAdapter(config=anthropic_config)
    ]

    # 配置辩论
    config = DebateConfig(
        mode=DebateMode.SEQUENTIAL,
        max_rounds=3,
        min_models=2,
        timeout_per_round=60,
        enable_interrupt=True
    )

    # 启动辩论
    session_id = "session-123"
    original_question = "人工智能是否会取代人类的工作？"

    async for event in controller.start_debate(
        session_id=session_id,
        original_question=original_question,
        adapters=adapters,
        config=config
    ):
        print(f"Event: {event['event']}")
        if event['event'] == 'model:stream:chunk':
            print(f"  Model: {event['model_id']}")
            print(f"  Chunk: {event['data']['chunk']}")

asyncio.run(main())
```

### 人工干预

```python
# 注册会话
interrupt_handler.register_session(session_id)

# 触发中断
await interrupt_handler.trigger_interrupt(
    session_id=session_id,
    signal=InterruptSignal.STOP_CURRENT,
    reason="用户请求停止"
)

# 检查中断状态
if interrupt_handler.is_interrupted(session_id):
    print("辩论已被中断")

# 清除中断
await interrupt_handler.clear_interrupt(session_id)
```

### 自定义辩论 Prompt

```python
custom_prompt = """
你现在进入辩论阶段。请仔细分析其他模型的观点。

**原始问题：**
{original_question}

**其他模型的观点：**
{opponent_views}

**请给出你的分析：**
"""

context_builder = DebateContextBuilder(custom_prompt=custom_prompt)
```

## 辩论流程

### 顺序流模式（Sequential）

```
轮次 1:
  模型 A 发言 → 模型 B 发言 → 模型 C 发言
轮次 2:
  模型 A 发言 → 模型 B 发言 → 模型 C 发言
轮次 3:
  模型 A 发言 → 模型 B 发言 → 模型 C 发言
```

**特点**:
- 模型按顺序依次发言
- 每个模型可以看到前面所有模型的观点
- 适合需要深度思考和逐步推进的辩论

### 并发流模式（Concurrent）

```
轮次 1:
  模型 A、B、C 同时发言
轮次 2:
  模型 A、B、C 同时发言
轮次 3:
  模型 A、B、C 同时发言
```

**特点**:
- 所有模型同时生成反驳
- 每个模型基于上一轮的所有输出
- 适合需要快速响应的场景

## 事件类型

辩论过程中会产生以下事件：

| 事件类型 | 说明 |
|---------|------|
| `debate:round:start` | 辩论轮次开始 |
| `debate:round:end` | 辩论轮次结束 |
| `model:stream:chunk` | 模型流式输出数据块 |
| `model:stream:error` | 模型流式输出错误 |
| `debate:error` | 辩论错误 |

## 配置选项

### DebateConfig

| 参数 | 类型 | 默认值 | 说明 |
|-----|------|--------|------|
| `mode` | `DebateMode` | - | 辩论模式（SEQUENTIAL/CONCURRENT） |
| `max_rounds` | `int` | 3 | 最大辩论轮数 |
| `min_models` | `int` | 2 | 最少模型数量 |
| `timeout_per_round` | `int` | 60 | 每轮超时时间（秒） |
| `enable_interrupt` | `bool` | True | 是否启用人工干预 |

## 关键约束

1. **人工触发**: 辩论必须人工触发，不可自动进入
2. **最少模型数**: 至少需要 2 个模型才能进入辩论
3. **随时中断**: 支持用户随时中断辩论流程
4. **客观引导**: 辩论 Prompt 必须引导模型客观指出对方漏洞

## 技术栈

- Python 3.11+
- asyncio（异步编程）
- FastAPI（Web 框架）
- 复用 `backend/core/scheduler.py`（并发调度）
- 复用 `backend/streaming/`（流式传输）

## 依赖关系

```
DebateController
├── ConcurrentScheduler (backend/core/scheduler.py)
├── DebateContextBuilder (backend/debate/context_builder.py)
├── InterruptHandler (backend/debate/interrupt.py)
└── IModelAdapter (backend/adapters/base.py)
```

## 错误处理

### 模型数量不足

```python
try:
    async for event in controller.start_debate(...):
        pass
except ValueError as e:
    print(f"错误: {e}")
    # 输出: 至少需要 2 个模型才能进入辩论，当前只有 1 个
```

### 超时处理

- 每轮辩论有独立的超时时间
- 超时后会自动跳过该模型
- 其他模型继续正常执行

### 中断恢复

- 中断时会保存已完成的辩论轮次
- 可以通过 `get_session()` 获取会话状态
- 支持从中断点继续（需要手动实现）

## 性能优化

1. **并发执行**: 并发模式下所有模型同时执行
2. **流式输出**: 实时推送数据，无需等待完整响应
3. **异步队列**: 使用 asyncio.Queue 管理消息流
4. **内存管理**: 及时清理会话数据

## 测试

```bash
# 运行单元测试
pytest backend/debate/test_controller.py
pytest backend/debate/test_interrupt.py
pytest backend/debate/test_context_builder.py

# 运行集成测试
pytest backend/debate/test_integration.py
```

## 日志

模块使用 Python 标准 logging 库：

```python
import logging

# 配置日志级别
logging.basicConfig(level=logging.INFO)

# 查看辩论日志
logger = logging.getLogger("backend.debate")
```

## 未来扩展

- [ ] 支持辩论策略配置（激进/温和）
- [ ] 支持辩论质量评分
- [ ] 支持辩论摘要生成
- [ ] 支持辩论可视化
- [ ] 支持辩论回放功能

## 相关文档

- [系统级规划文档](../../claude.md)
- [状态机规范](../../contracts/specs/StateMachine.spec.md)
- [事件协议](../../contracts/types/EventTypes.ts)
- [后端架构](../README.md)

## 许可证

MIT License
