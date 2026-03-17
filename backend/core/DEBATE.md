# 辩论机制文档（Debate Mechanism）

## 📋 目录

1. [概述](#概述)
2. [架构设计](#架构设计)
3. [核心组件](#核心组件)
4. [辩论流程](#辩论流程)
5. [技术实现](#技术实现)
6. [使用指南](#使用指南)
7. [配置说明](#配置说明)
8. [错误处理](#错误处理)
9. [性能优化](#性能优化)
10. [测试验证](#测试验证)

---

## 概述

### 项目背景

辩论编排器是 AI 决策与辩论协作系统的核心模块，实现了 Epic 2.3 的所有功能需求。该模块允许多个大语言模型在首轮输出完成后，进入可控的互相辩论阶段，通过多轮对话深化分析、发现漏洞、达成共识。

### 核心价值

- **多视角验证**: 通过多个模型的交叉验证，提高决策质量
- **逻辑检验**: 模型互相指出对方的逻辑漏洞和事实错误
- **深度分析**: 多轮辩论逐步深化对问题的理解
- **人机协作**: 支持人工随时干预和引导辩论方向

### 设计原则

1. **人工触发优先**: 辩论必须由用户主动触发，不可自动进入
2. **实时可控**: 支持用户随时中断、暂停、恢复辩论
3. **流式优先**: 所有输出均支持流式传输，提升用户体验
4. **模块化设计**: 高内聚低耦合，易于测试和扩展

---

## 架构设计

### 系统架构图

```
┌─────────────────────────────────────────────────────────────┐
│                    DebateController                          │
│                   (辩论轮次控制器)                            │
├─────────────────────────────────────────────────────────────┤
│  - 管理辩论流程                                              │
│  - 控制辩论轮次                                              │
│  - 协调模型调度                                              │
│  - 生成辩论事件                                              │
└───────┬─────────────────────────────────────────────────────┘
        │
        ├──────────┬──────────────┬──────────────┬────────────
        │          │              │              │
        ▼          ▼              ▼              ▼
┌──────────┐ ┌──────────┐ ┌──────────────┐ ┌──────────────┐
│Concurrent│ │ Debate   │ │  Interrupt   │ │ IModelAdapter│
│Scheduler │ │ Context  │ │  Handler     │ │  (接口)      │
│          │ │ Builder  │ │              │ │              │
└──────────┘ └──────────┘ └──────────────┘ └──────────────┘
```

### 模块依赖关系

```
backend/debate/
├── controller.py          # 辩论控制器（依赖所有其他模块）
├── context_builder.py     # 上下文构建器（独立模块）
├── interrupt.py           # 中断处理器（独立模块）
└── __init__.py           # 模块导出

依赖外部模块:
├── backend/core/scheduler.py      # 并发调度器
├── backend/adapters/base.py       # 模型适配器接口
└── backend/streaming/             # 流式传输层
```

---

## 核心组件

### 1. 辩论轮次控制器（DebateController）

**文件**: `backend/debate/controller.py`

**职责**:
- 管理辩论的整体流程和生命周期
- 实现顺序流和并发流两种辩论模式
- 协调模型调度和上下文构建
- 生成符合协议的辩论事件
- 集成人工干预处理

**核心类**:

```python
class DebateController:
    """辩论轮次控制器"""

    def __init__(
        self,
        scheduler: ConcurrentScheduler,
        context_builder: DebateContextBuilder,
        interrupt_handler: Optional[InterruptHandler] = None
    )

    async def start_debate(
        self,
        session_id: str,
        original_question: str,
        adapters: List[IModelAdapter],
        config: DebateConfig
    ) -> AsyncIterator[Dict[str, Any]]
```

**辩论模式**:

```python
class DebateMode(str, Enum):
    SEQUENTIAL = "sequential"  # 顺序流模式
    CONCURRENT = "concurrent"  # 并发流模式
```

**配置类**:

```python
@dataclass
class DebateConfig:
    mode: DebateMode
    max_rounds: int = 3              # 最大辩论轮数
    min_models: int = 2              # 最少模型数量
    timeout_per_round: int = 60      # 每轮超时时间（秒）
    enable_interrupt: bool = True    # 是否启用人工干预
```

### 2. 人工干预处理器（InterruptHandler）

**文件**: `backend/debate/interrupt.py`

**职责**:
- 监听用户中断事件（USER_INTERRUPT, DEBATE_STOP）
- 立即终止当前流式输出
- 保存已完成的辩论轮次
- 支持暂停/恢复功能
- 提供中断回调机制

**核心类**:

```python
class InterruptHandler:
    """人工干预处理器"""

    def register_session(self, session_id: str)

    async def trigger_interrupt(
        self,
        session_id: str,
        signal: InterruptSignal = InterruptSignal.STOP_CURRENT,
        reason: Optional[str] = None
    )

    async def check_interrupt_point(self, session_id: str) -> bool

    def is_interrupted(self, session_id: str) -> bool
```

**中断信号类型**:

```python
class InterruptSignal(str, Enum):
    STOP_CURRENT = "stop_current"  # 停止当前流
    STOP_ALL = "stop_all"          # 停止所有流
    PAUSE = "pause"                # 暂停
    RESUME = "resume"              # 恢复
```

### 3. 上下文构建器（DebateContextBuilder）

**文件**: `backend/debate/context_builder.py`

**职责**:
- 提取所有模型的首轮输出
- 注入辩论 Prompt（引导模型寻找对方漏洞）
- 构建辩论上下文（包含其他模型的观点）
- 格式化对手观点列表
- 管理会话数据和统计信息

**核心类**:

```python
class DebateContextBuilder:
    """上下文构建器"""

    def add_model_output(
        self,
        session_id: str,
        model_id: str,
        content: str,
        token_count: int,
        timestamp: float,
        metadata: Optional[Dict[str, Any]] = None
    )

    def build_context(
        self,
        session_id: str,
        current_model_id: str,
        round_number: int,
        original_question: str,
        history: Optional[List[Dict[str, Any]]] = None
    ) -> DebateContext
```

**默认辩论 Prompt**:

```
你现在进入辩论阶段。请仔细阅读其他模型对同一问题的回答，并进行客观、理性的分析。

**你的任务：**
1. 识别其他模型回答中的逻辑漏洞、事实错误或不完整之处
2. 提出有建设性的反驳或补充观点
3. 如果你认为某个观点是正确的，也请明确指出并说明理由
4. 保持客观和专业，避免人身攻击

**原始问题：**
{original_question}

**其他模型的观点：**
{opponent_views}

**请基于以上信息，给出你的分析和反驳：**
```

---

## 辩论流程

### 顺序流模式（Sequential Mode）

**流程图**:

```
用户触发辩论
    ↓
注册会话 & 初始化
    ↓
┌─────────────────────────────────────┐
│         轮次 1 开始                  │
├─────────────────────────────────────┤
│  模型 A: 构建上下文 → 流式生成      │
│  模型 B: 构建上下文 → 流式生成      │
│  模型 C: 构建上下文 → 流式生成      │
└─────────────────────────────────────┘
    ↓
检查中断 → 是 → 保存状态 → 结束
    ↓ 否
┌─────────────────────────────────────┐
│         轮次 2 开始                  │
├─────────────────────────────────────┤
│  模型 A: 构建上下文 → 流式生成      │
│  模型 B: 构建上下文 → 流式生成      │
│  模型 C: 构建上下文 → 流式生成      │
└─────────────────────────────────────┘
    ↓
检查中断 → 是 → 保存状态 → 结束
    ↓ 否
... (重复至 max_rounds)
    ↓
辩论结束 → 生成统计信息
```

**特点**:
- 模型按顺序依次发言
- 每个模型可以看到前面所有模型的观点
- 后发言的模型拥有更多信息
- 适合需要深度思考和逐步推进的辩论

**时间复杂度**: O(rounds × models × avg_response_time)

### 并发流模式（Concurrent Mode）

**流程图**:

```
用户触发辩论
    ↓
注册会话 & 初始化
    ↓
┌─────────────────────────────────────┐
│         轮次 1 开始                  │
├─────────────────────────────────────┤
│  ┌─────────┐  ┌─────────┐  ┌──────┐│
│  │模型 A   │  │模型 B   │  │模型 C││
│  │构建上下文│  │构建上下文│  │构建上│
│  │↓        │  │↓        │  │下文  ││
│  │流式生成 │  │流式生成 │  │↓    ││
│  └─────────┘  └─────────┘  │流式生││
│                             │成    ││
│  (所有模型并发执行)          └──────┘│
└─────────────────────────────────────┘
    ↓
等待所有模型完成 & 检查中断
    ↓
┌─────────────────────────────────────┐
│         轮次 2 开始                  │
│  (所有模型基于轮次 1 的输出并发)     │
└─────────────────────────────────────┘
    ↓
... (重复至 max_rounds)
    ↓
辩论结束 → 生成统计信息
```

**特点**:
- 所有模型同时生成反驳
- 每个模型基于上一轮的所有输出
- 所有模型拥有相同的信息
- 适合需要快速响应的场景

**时间复杂度**: O(rounds × max(model_response_times))

### 中断处理流程

```
辩论进行中
    ↓
用户触发中断 (STOP_CURRENT / STOP_ALL)
    ↓
设置中断标志
    ↓
触发中断回调
    ↓
┌─────────────────────────────────────┐
│  在下一个检查点检测到中断            │
├─────────────────────────────────────┤
│  1. 立即停止当前流式输出             │
│  2. 保存已完成的辩论轮次             │
│  3. 更新会话状态                     │
│  4. 生成中断事件                     │
└─────────────────────────────────────┘
    ↓
辩论终止 → 返回已保存的内容
```

**中断响应时间**: < 500ms

---

## 技术实现

### 异步编程模型

使用 Python asyncio 实现高并发：

```python
# 顺序流实现
async def _run_sequential_debate(self, ...):
    for round_num in range(1, config.max_rounds + 1):
        for adapter in adapters:
            # 检查中断点
            if await self.interrupt_handler.check_interrupt_point(session_id):
                break

            # 流式生成
            async for chunk in adapter.stream_generate(messages):
                yield event
```

```python
# 并发流实现
async def _run_concurrent_debate(self, ...):
    for round_num in range(1, config.max_rounds + 1):
        # 创建并发任务
        tasks = [run_model(adapter, context) for adapter, context in contexts]

        # 使用队列收集输出
        output_queue = asyncio.Queue()

        # 异步输出结果
        while completed_models < total_models:
            event = await output_queue.get()
            yield event
```

### 事件驱动架构

所有辩论事件符合系统事件协议：

```python
# 轮次开始事件
{
    "event": "debate:round:start",
    "session_id": "uuid-v4",
    "round": 1,
    "mode": "sequential",
    "timestamp": 1710584320.0
}

# 流式数据块事件
{
    "event": "model:stream:chunk",
    "session_id": "uuid-v4",
    "round": 1,
    "model_id": "gpt-4",
    "data": {
        "chunk": "这是一段流式文本",
        "token_count": 5,
        "is_complete": false
    },
    "metadata": {"latency": 120}
}

# 轮次结束事件
{
    "event": "debate:round:end",
    "session_id": "uuid-v4",
    "round": 1,
    "timestamp": 1710584380.0
}
```

### 上下文管理

```python
# 上下文构建流程
1. 收集所有模型的首轮输出
   context_builder.add_model_output(...)

2. 为当前模型构建辩论上下文
   context = context_builder.build_context(
       session_id=session_id,
       current_model_id="gpt-4",
       round_number=1,
       original_question="..."
   )

3. 上下文包含:
   - 原始问题
   - 对手观点列表（排除当前模型）
   - 辩论 Prompt
   - 历史辩论记录

4. 准备消息并发送给模型
   messages = [{"role": "user", "content": context.debate_prompt}]
```

### 中断机制实现

```python
# 使用 asyncio.Event 实现中断标志
class InterruptHandler:
    def __init__(self):
        self._interrupt_flags: Dict[str, asyncio.Event] = {}

    async def trigger_interrupt(self, session_id: str, ...):
        # 设置中断标志
        self._interrupt_flags[session_id].set()

        # 调用回调
        if session_id in self._callbacks:
            await self._callbacks[session_id](event)

    async def check_interrupt_point(self, session_id: str) -> bool:
        return self._interrupt_flags[session_id].is_set()
```

```python
# 在流式输出循环中检查中断
async for chunk in adapter.stream_generate(messages):
    # 检查中断点
    if await interrupt_handler.check_interrupt_point(session_id):
        break  # 立即终止

    # 继续输出
    yield chunk
```

---

## 使用指南

### 基础使用

```python
import asyncio
from backend.debate import (
    DebateController,
    DebateMode,
    DebateConfig,
    DebateContextBuilder,
    InterruptHandler
)
from backend.core.scheduler import ConcurrentScheduler

async def main():
    # 1. 初始化组件
    scheduler = ConcurrentScheduler(timeout=30, max_concurrent=10)
    context_builder = DebateContextBuilder()
    interrupt_handler = InterruptHandler()

    # 2. 创建辩论控制器
    controller = DebateController(
        scheduler=scheduler,
        context_builder=context_builder,
        interrupt_handler=interrupt_handler
    )

    # 3. 准备模型适配器
    from backend.adapters.openai_adapter import OpenAIAdapter
    from backend.adapters.anthropic_adapter import AnthropicAdapter

    adapters = [
        OpenAIAdapter(config=openai_config),
        AnthropicAdapter(config=anthropic_config)
    ]

    # 4. 配置辩论
    config = DebateConfig(
        mode=DebateMode.SEQUENTIAL,
        max_rounds=3,
        min_models=2,
        timeout_per_round=60,
        enable_interrupt=True
    )

    # 5. 启动辩论
    session_id = "session-123"
    original_question = "人工智能是否会取代人类的工作？"

    async for event in controller.start_debate(
        session_id=session_id,
        original_question=original_question,
        adapters=adapters,
        config=config
    ):
        # 处理事件
        if event['event'] == 'debate:round:start':
            print(f"轮次 {event['round']} 开始")

        elif event['event'] == 'model:stream:chunk':
            print(f"[{event['model_id']}] {event['data']['chunk']}", end='')

        elif event['event'] == 'debate:round:end':
            print(f"\n轮次 {event['round']} 结束")

    # 6. 获取统计信息
    stats = controller.get_session_statistics(session_id)
    print(f"辩论统计: {stats}")

asyncio.run(main())
```

### 人工干预

```python
# 在另一个协程中触发中断
async def user_interrupt_handler(interrupt_handler, session_id):
    # 等待用户输入
    await asyncio.sleep(5)  # 模拟用户在 5 秒后中断

    # 触发中断
    await interrupt_handler.trigger_interrupt(
        session_id=session_id,
        signal=InterruptSignal.STOP_CURRENT,
        reason="用户手动停止"
    )

    print("辩论已被中断")

# 启动中断监听
interrupt_task = asyncio.create_task(
    user_interrupt_handler(interrupt_handler, session_id)
)
```

### 自定义辩论 Prompt

```python
custom_prompt = """
你是一位专业的辩论者。请仔细分析以下观点并给出你的看法。

**讨论主题：**
{original_question}

**其他参与者的观点：**
{opponent_views}

**请从以下角度进行分析：**
1. 逻辑严密性
2. 事实准确性
3. 论据充分性
4. 可能的反驳点

**你的分析：**
"""

context_builder = DebateContextBuilder(custom_prompt=custom_prompt)
```

### 并发流模式

```python
config = DebateConfig(
    mode=DebateMode.CONCURRENT,  # 使用并发模式
    max_rounds=2,
    min_models=3,
    timeout_per_round=60
)

# 所有模型将同时生成反驳
async for event in controller.start_debate(...):
    # 事件会交错到达
    pass
```

---

## 配置说明

### DebateConfig 参数详解

| 参数 | 类型 | 默认值 | 说明 | 约束 |
|-----|------|--------|------|------|
| `mode` | `DebateMode` | - | 辩论模式 | SEQUENTIAL 或 CONCURRENT |
| `max_rounds` | `int` | 3 | 最大辩论轮数 | >= 1 |
| `min_models` | `int` | 2 | 最少模型数量 | >= 2 |
| `timeout_per_round` | `int` | 60 | 每轮超时时间（秒） | > 0 |
| `enable_interrupt` | `bool` | True | 是否启用人工干预 | - |

### 推荐配置

**快速辩论（2-3 分钟）**:
```python
config = DebateConfig(
    mode=DebateMode.CONCURRENT,
    max_rounds=2,
    min_models=2,
    timeout_per_round=30
)
```

**深度辩论（5-10 分钟）**:
```python
config = DebateConfig(
    mode=DebateMode.SEQUENTIAL,
    max_rounds=3,
    min_models=3,
    timeout_per_round=60
)
```

**多模型验证（10+ 分钟）**:
```python
config = DebateConfig(
    mode=DebateMode.CONCURRENT,
    max_rounds=3,
    min_models=5,
    timeout_per_round=90
)
```

---

## 错误处理

### 常见错误及处理

#### 1. 模型数量不足

```python
try:
    async for event in controller.start_debate(...):
        pass
except ValueError as e:
    print(f"错误: {e}")
    # 输出: 至少需要 2 个模型才能进入辩论，当前只有 1 个
```

**解决方案**: 确保至少有 2 个模型适配器

#### 2. 上下文构建失败

```python
try:
    context = context_builder.build_context(...)
except ValueError as e:
    print(f"上下文构建失败: {e}")
    # 输出: 至少需要 2 个模型的输出才能进入辩论阶段
```

**解决方案**: 确保在辩论前已添加所有模型的首轮输出

#### 3. 模型调用超时

```python
# 超时会自动处理，生成错误事件
{
    "event": "model:stream:error",
    "session_id": "...",
    "round": 1,
    "model_id": "gpt-4",
    "error": "Timeout after 60 seconds"
}
```

**解决方案**: 增加 `timeout_per_round` 或检查模型 API 状态

#### 4. 中断处理异常

```python
# 中断回调中的异常会被捕获并记录
async def on_interrupt(event):
    raise Exception("回调错误")

# 错误会被记录到日志，但不会影响中断流程
```

**解决方案**: 确保回调函数有适当的错误处理

### 错误恢复策略

1. **模型级错误**: 跳过该模型，其他模型继续
2. **轮次级错误**: 终止当前轮次，保存已完成部分
3. **会话级错误**: 终止整个辩论，返回错误事件

---

## 性能优化

### 并发优化

```python
# 使用并发模式减少总时间
config = DebateConfig(mode=DebateMode.CONCURRENT)

# 时间对比:
# 顺序模式: 3 模型 × 3 轮 × 20秒 = 180秒
# 并发模式: 3 轮 × 20秒 = 60秒
```

### 内存优化

```python
# 及时清理会话数据
context_builder.clear_session(session_id)

# 限制历史记录深度
context = context_builder.build_context(
    ...,
    history=recent_history[-10:]  # 只保留最近 10 条
)
```

### 流式输出优化

```python
# 使用流式输出避免阻塞
async for event in controller.start_debate(...):
    # 实时处理，无需等待完整响应
    yield event
```

### 超时优化

```python
# 根据模型性能调整超时
config = DebateConfig(
    timeout_per_round=30,  # 快速模型
    # timeout_per_round=90,  # 慢速模型
)
```

---

## 测试验证

### 单元测试

```bash
# 运行所有测试
pytest backend/debate/test_debate.py -v

# 运行特定测试
pytest backend/debate/test_debate.py::TestDebateController::test_sequential_debate -v
```

### 测试覆盖

- ✅ DebateContextBuilder 测试
  - 初始化测试
  - 添加模型输出测试
  - 构建上下文测试
  - 模型数量不足测试
  - 统计信息测试
  - 清除会话测试

- ✅ InterruptHandler 测试
  - 初始化测试
  - 注册/注销会话测试
  - 触发中断测试
  - 清除中断测试
  - 回调测试
  - 保存轮次测试

- ✅ DebateController 测试
  - 顺序流辩论测试
  - 并发流辩论测试
  - 模型数量不足测试
  - 会话统计测试

### 集成测试示例

```python
# 完整的端到端测试
async def test_full_debate_flow():
    # 1. 初始化
    controller = DebateController(...)

    # 2. 添加首轮输出
    context_builder.add_model_output(...)

    # 3. 启动辩论
    events = []
    async for event in controller.start_debate(...):
        events.append(event)

    # 4. 验证事件
    assert any(e['event'] == 'debate:round:start' for e in events)
    assert any(e['event'] == 'debate:round:end' for e in events)
    assert any(e['event'] == 'model:stream:chunk' for e in events)

    # 5. 验证统计
    stats = controller.get_session_statistics(session_id)
    assert stats['total_rounds'] > 0
```

---

## 附录

### 相关文档

- [系统级规划文档](../../CLAUDE.md)
- [状态机规范](../../contracts/specs/StateMachine.spec.md)
- [事件协议](../../contracts/types/EventTypes.ts)
- [模型适配器接口](../adapters/base.py)
- [并发调度器](../core/scheduler.py)

### 版本历史

- **v1.0.0** (2026-03-16): 初始版本
  - 实现顺序流和并发流辩论模式
  - 实现人工干预机制
  - 实现上下文构建器
  - 完整的单元测试覆盖

### 许可证

MIT License

---

**文档维护**: BE-Model-Orchestrator Agent
**最后更新**: 2026-03-16
**状态**: ✅ 已完成
