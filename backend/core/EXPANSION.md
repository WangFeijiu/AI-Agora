# 动态扩容机制文档（EXPANSION.md）

## 概述

本文档描述 AiDebate 系统的动态扩容机制，支持在单模型流式输出未结束时，无缝添加新模型并自动注入上下文。

---

## 核心功能

### 1. 热切换机制（Hot Swap）

**功能描述**：
- 在单模型流式输出进行中，动态添加新模型
- 原模型的流式输出不受影响，继续正常输出
- 新模型自动带入当前上下文（原问题 + 已输出的部分）
- 前端平滑过渡：单列布局 → 多列布局

**技术实现**：
```python
# 扩容不会中断原模型的流式输出
async for event in scaler.expand_models(
    session_id="session-123",
    new_model_ids=["gpt-4", "claude-3"],
    timeout=5  # 新模型必须在 5 秒内开始输出
):
    # 处理扩容事件
    if event["event"] == "expand:confirm":
        # 扩容确认，前端切换布局
        frontend.switch_to_multi_column_layout()
    elif event["event"] == "model:stream:chunk":
        # 新模型的流式输出
        frontend.append_chunk(event["model_id"], event["chunk"])
```

**关键约束**：
- 扩容不能中断原模型的流式输出
- 新模型必须在 5 秒内开始输出（超时则标记失败）
- 支持从单模型扩容到最多 10 个模型

---

### 2. 上下文注入优化（Context Injection）

**功能描述**：
- 智能截取上下文，避免超过模型 Token 限制
- 保留关键信息：原问题（优先级最高）+ 已有模型的输出
- 支持流式输出中途扩容（新模型能看到已输出的部分）

**Token 限制策略**：
```python
# 默认限制：4000 Token（为模型上下文窗口预留空间）
max_tokens = 4000

# Token 分配优先级：
# 1. 原问题（必须保留）
# 2. 已有模型的输出（按时间顺序，优先保留最近的）
# 3. 系统提示（预留 200 Token）

# 粗略估算：1 Token ≈ 1.5 字符
question_tokens = len(question) // 1.5
available_tokens = max_tokens - question_tokens - 200
```

**智能截取算法**：
```python
def _truncate_text(text: str, max_chars: int) -> str:
    """
    智能截取文本（保留关键信息）

    策略：
    - 保留前 80% 的内容（包含主要观点）
    - 保留后 20% 的内容（包含结论）
    - 中间用 "..." 连接
    """
    if len(text) <= max_chars:
        return text

    front_chars = int(max_chars * 0.8)
    back_chars = max_chars - front_chars - 10

    return text[:front_chars] + "\n...\n" + text[-back_chars:]
```

**上下文格式**：
```json
{
  "history": [
    {
      "role": "user",
      "content": "原始问题"
    },
    {
      "role": "assistant",
      "content": "以下是其他模型的回答，供参考：\n\n【gpt-4】：\n已输出的内容...\n\n【claude-3】：\n已输出的内容...\n\n"
    }
  ],
  "session_id": "session-123",
  "metadata": {},
  "truncated": false
}
```

---

### 3. 扩容事件处理（Expansion Event Handling）

**事件类型**：

| 事件类型 | 描述 | 触发时机 |
|---------|------|---------|
| `expand:request` | 扩容请求 | 用户点击"添加模型"按钮 |
| `expand:confirm` | 扩容确认 | 验证通过，开始扩容 |
| `expand:warning` | 扩容警告 | 部分模型不可用 |
| `expand:error` | 扩容错误 | 扩容失败（如超过限制） |
| `expand:complete` | 扩容完成 | 所有新模型输出完成 |

**事件流程**：
```
1. 前端发送 expand:request
   ↓
2. 后端验证请求（会话存在、模型可用、数量限制）
   ↓
3. 后端发送 expand:confirm（前端切换布局）
   ↓
4. 后端并发调用新模型（注入上下文）
   ↓
5. 后端流式推送新模型的输出
   ↓
6. 后端发送 expand:complete（扩容完成）
```

**错误处理**：

| 错误码 | 描述 | 处理策略 |
|-------|------|---------|
| `SESSION_NOT_FOUND` | 会话不存在 | 提示用户重新开始 |
| `EXPANSION_LIMIT_EXCEEDED` | 超过模型数量限制（10 个） | 拒绝扩容，提示用户 |
| `NO_AVAILABLE_MODELS` | 所有请求的模型都不可用 | 拒绝扩容，提示用户 |
| `MODEL_NOT_AVAILABLE` | 部分模型不可用 | 部分扩容，标记失败的模型 |
| `EXPANSION_FAILED` | 扩容过程中发生异常 | 回滚扩容，保持原状态 |

---

## 使用示例

### 示例 1：基础扩容

```python
from backend.core.scaler import DynamicScaler
from backend.core.expansion import ExpansionEventHandler, ExpansionRequest

# 初始化
scaler = DynamicScaler()
handler = ExpansionEventHandler(scaler)

# 注册模型适配器
scaler.register_adapter("gpt-4", gpt4_adapter)
scaler.register_adapter("claude-3", claude3_adapter)

# 创建会话（单模型）
session = scaler.create_session(
    session_id="session-123",
    question="什么是量子计算？",
    initial_models=["gpt-3.5"]
)

# 扩容请求
request = ExpansionRequest(
    session_id="session-123",
    new_model_ids=["gpt-4", "claude-3"]
)

# 处理扩容
async for event in handler.handle_expansion_request(request):
    if event["event"] == "expand:confirm":
        print(f"扩容确认：添加 {event['added_models']}")
    elif event["event"] == "model:stream:chunk":
        print(f"{event['model_id']}: {event['chunk']}")
    elif event["event"] == "expand:complete":
        print(f"扩容完成：耗时 {event['duration']:.2f}s")
```

### 示例 2：流式输出中途扩容

```python
# 场景：用户先启动单模型，看到输出后决定添加更多模型

# 1. 启动单模型
async def start_single_model():
    session = scaler.create_session(
        session_id="session-456",
        question="解释相对论",
        initial_models=["gpt-3.5"]
    )

    # 开始流式输出
    async for chunk in gpt35_adapter.stream_generate([...]):
        # 累积输出
        scaler.update_model_output("session-456", "gpt-3.5", chunk.chunk)
        yield chunk

# 2. 用户在输出进行中点击"添加模型"
async def expand_during_streaming():
    # 此时 gpt-3.5 已经输出了部分内容
    request = ExpansionRequest(
        session_id="session-456",
        new_model_ids=["gpt-4", "claude-3"]
    )

    # 扩容（新模型会看到 gpt-3.5 已输出的部分）
    async for event in handler.handle_expansion_request(request):
        yield event
```

### 示例 3：验证和错误处理

```python
# 验证扩容请求
is_valid, error = handler.validate_expansion_request(request)
if not is_valid:
    print(f"验证失败：{error}")
    return

# 检查扩容状态
status = handler.get_expansion_status("session-123")
print(f"当前模型数：{status['model_count']}")
print(f"可扩容：{status['can_expand']}")
print(f"最多可添加：{status['max_additional_models']} 个模型")

# 处理扩容错误
async for event in handler.handle_expansion_request(request):
    if event["event"] == "expand:error":
        error_code = event["error"]["code"]
        if error_code == "EXPANSION_LIMIT_EXCEEDED":
            print("已达到模型数量上限（10 个）")
        elif error_code == "NO_AVAILABLE_MODELS":
            print("所有请求的模型都不可用")
```

---

## 前端集成

### 布局切换

```typescript
// 监听扩容确认事件
eventSource.addEventListener("expand:confirm", (event) => {
  const data = JSON.parse(event.data);

  // 切换布局：单列 → 多列
  if (data.total_models > 1) {
    layoutManager.switchToMultiColumn(data.total_models);
  }

  // 为新模型创建输出容器
  data.added_models.forEach((modelId) => {
    layoutManager.createModelColumn(modelId);
  });
});
```

### 流式输出处理

```typescript
// 监听新模型的流式输出
eventSource.addEventListener("model:stream:chunk", (event) => {
  const data = JSON.parse(event.data);

  // 追加到对应模型的输出容器
  const container = document.getElementById(`model-${data.model_id}`);
  container.textContent += data.chunk;
});

// 监听扩容完成
eventSource.addEventListener("expand:complete", (event) => {
  const data = JSON.parse(event.data);

  console.log(`扩容完成：添加了 ${data.added_models.length} 个模型`);
  console.log(`总耗时：${data.duration.toFixed(2)}s`);

  // 显示失败的模型
  if (data.failed_models.length > 0) {
    showWarning(`以下模型不可用：${data.failed_models.join(", ")}`);
  }
});
```

---

## 性能优化

### 1. 并发控制

```python
# 使用 ConcurrentScheduler 并发调用新模型
scheduler = ConcurrentScheduler(timeout=30, max_concurrent=10)

# 所有新模型同时开始输出（而不是串行）
async for event in scheduler.schedule_stream(new_adapters, messages, context):
    yield event
```

### 2. 超时控制

```python
# 新模型必须在 5 秒内开始输出
expansion_start = asyncio.get_event_loop().time()
first_output_received = False

async for event in scheduler.schedule_stream(...):
    if not first_output_received and event.get("chunk"):
        elapsed = asyncio.get_event_loop().time() - expansion_start
        if elapsed > 5:
            logger.warning(f"首次输出超时：{elapsed:.2f}s > 5s")
        first_output_received = True
```

### 3. 健康检查

```python
# 扩容前验证模型可用性（避免无效请求）
for model_id in models_to_add:
    adapter = self.adapters[model_id]
    health = await asyncio.wait_for(adapter.health_check(), timeout=2.0)

    if health.get("status") != "healthy":
        unavailable_models.append(model_id)
```

---

## 监控与日志

### 关键指标

| 指标 | 描述 | 阈值 |
|-----|------|------|
| 扩容成功率 | 成功扩容的请求占比 | > 95% |
| 首次输出延迟 | 新模型首次输出的时间 | < 5 秒 |
| 扩容总耗时 | 从请求到完成的时间 | < 30 秒 |
| 上下文截断率 | 因 Token 限制而截断的比例 | < 10% |

### 日志示例

```json
{
  "level": "info",
  "timestamp": "2026-03-16T10:30:00Z",
  "event": "expansion_completed",
  "session_id": "session-123",
  "added_models": ["gpt-4", "claude-3"],
  "failed_models": [],
  "duration": 3.45,
  "context_truncated": false,
  "first_output_delay": 1.23
}
```

---

## 测试用例

### 测试 1：基础扩容

```python
async def test_basic_expansion():
    # 创建会话
    session = scaler.create_session(
        session_id="test-1",
        question="测试问题",
        initial_models=["gpt-3.5"]
    )

    # 扩容
    events = []
    async for event in scaler.expand_models("test-1", ["gpt-4"]):
        events.append(event)

    # 断言
    assert any(e["event"] == "expand:confirm" for e in events)
    assert "gpt-4" in session.active_models
```

### 测试 2：超过限制

```python
async def test_expansion_limit():
    # 创建会话（已有 9 个模型）
    session = scaler.create_session(
        session_id="test-2",
        question="测试问题",
        initial_models=[f"model-{i}" for i in range(9)]
    )

    # 尝试添加 2 个模型（总共 11 个，超过限制）
    events = []
    async for event in scaler.expand_models("test-2", ["model-9", "model-10"]):
        events.append(event)

    # 断言：应该收到错误事件
    assert any(
        e["event"] == "expand:error" and
        e["error"]["code"] == "EXPANSION_LIMIT_EXCEEDED"
        for e in events
    )
```

### 测试 3：上下文注入

```python
async def test_context_injection():
    # 创建会话并模拟已有输出
    session = scaler.create_session(
        session_id="test-3",
        question="测试问题",
        initial_models=["gpt-3.5"]
    )
    scaler.update_model_output("test-3", "gpt-3.5", "已有的输出内容")

    # 扩容
    async for event in scaler.expand_models("test-3", ["gpt-4"]):
        if event.get("context"):
            # 验证上下文包含原问题和已有输出
            context = event["context"]
            assert any("测试问题" in msg["content"] for msg in context["history"])
            assert any("已有的输出内容" in msg["content"] for msg in context["history"])
```

---

## 常见问题（FAQ）

### Q1：扩容会中断原模型的输出吗？

**A**：不会。扩容是独立的操作，原模型的流式输出会继续进行，不受影响。

### Q2：新模型能看到原模型的输出吗？

**A**：能。新模型会自动注入上下文，包括原问题和已有模型的输出（智能截取，避免超过 Token 限制）。

### Q3：如果新模型启动失败怎么办？

**A**：系统会发送 `expand:warning` 事件，标记失败的模型，但不影响其他模型的扩容。如果所有模型都失败，则发送 `expand:error` 事件。

### Q4：可以扩容多少次？

**A**：没有次数限制，但总模型数不能超过 10 个。例如，从 1 个模型扩容到 5 个，再扩容到 10 个，都是允许的。

### Q5：扩容后可以移除模型吗？

**A**：当前版本不支持动态移除模型。如需移除，请结束当前会话并创建新会话。

---

## 版本历史

| 版本 | 日期 | 变更内容 |
|-----|------|---------|
| 1.0 | 2026-03-16 | 初始版本：热切换、上下文注入、事件处理 |

---

**最后更新**：2026-03-16
**负责人**：BE-Model-Orchestrator Agent
**相关文件**：
- `backend/core/scaler.py`（动态扩容控制器）
- `backend/core/expansion.py`（扩容事件处理器）
- `backend/core/scheduler.py`（并发调度引擎）
