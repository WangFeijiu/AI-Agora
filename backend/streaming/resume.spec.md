# 流断点恢复机制规范

## 概述

流断点恢复机制（StreamResume）用于在 SSE 连接中断后，从上次断开的位置继续推送消息，避免消息丢失和重复推送。

---

## 核心功能

### 1. 消息缓存

- **缓存容量**: 最近 1000 条消息
- **缓存策略**: FIFO（先进先出）
- **过期时间**: 1 小时（可配置）
- **存储结构**:
  - 使用 `deque` 实现高效的队列操作
  - 使用 `dict` 建立消息 ID 到索引的映射，实现 O(1) 查找

### 2. 断点续传

- **触发条件**: 客户端在重连时提供 `Last-Event-ID` 头
- **恢复流程**:
  1. 查找缓存中该消息 ID 的位置
  2. 推送该位置之后的所有消息
  3. 继续推送新生成的消息

### 3. 自动清理

- **清理间隔**: 每 5 分钟（可配置）
- **清理策略**: 移除超过 TTL 的消息
- **索引重建**: 清理后自动重建消息 ID 索引

---

## 数据结构

### CachedMessage

```python
@dataclass
class CachedMessage:
    message: SSEMessage       # SSE 消息对象
    timestamp: datetime       # 缓存时间
    session_id: str          # 会话 ID
```

### MessageCache

```python
class MessageCache:
    max_size: int = 1000              # 最大缓存数量
    ttl: timedelta = 1 hour           # 消息过期时间
    _cache: Deque[CachedMessage]      # 消息队列
    _id_index: Dict[str, int]         # ID 到索引的映射
    _lock: threading.Lock             # 线程锁
```

---

## API 接口

### MessageCache

#### `add(session_id: str, message: SSEMessage)`

添加消息到缓存。

**参数**:
- `session_id`: 会话 ID
- `message`: SSE 消息对象

**行为**:
- 如果缓存已满，自动移除最旧的消息
- 更新消息 ID 索引

---

#### `get_after(session_id: str, last_event_id: str) -> List[SSEMessage]`

获取指定消息 ID 之后的所有消息。

**参数**:
- `session_id`: 会话 ID
- `last_event_id`: 最后接收的消息 ID

**返回**:
- 消息列表（按时间顺序）

**行为**:
- 如果找不到指定的消息 ID，返回空列表
- 仅返回该会话的消息

---

#### `get_all(session_id: str) -> List[SSEMessage]`

获取指定会话的所有缓存消息。

**参数**:
- `session_id`: 会话 ID

**返回**:
- 消息列表

---

#### `cleanup_expired()`

清理过期消息。

**行为**:
- 从队列头部开始移除过期消息
- 清理后重建消息 ID 索引

---

#### `clear(session_id: Optional[str] = None)`

清空缓存。

**参数**:
- `session_id`: 如果指定，仅清空该会话的消息；否则清空所有

---

### StreamResume

#### `start()`

启动断点恢复服务。

**行为**:
- 启动后台清理任务

---

#### `stop()`

停止断点恢复服务。

**行为**:
- 取消后台清理任务

---

#### `resume_stream(session_id, last_event_id, new_generator) -> AsyncGenerator`

恢复流。

**参数**:
- `session_id`: 会话 ID
- `last_event_id`: 最后接收的消息 ID
- `new_generator`: 新的消息生成器（可选）

**返回**:
- 异步生成器，产生 SSEMessage 对象

**行为**:
1. 先推送缓存中的消息（从 `last_event_id` 之后）
2. 如果提供了 `new_generator`，继续推送新消息
3. 新消息会自动缓存

---

#### `record_message(session_id: str, message: SSEMessage)`

记录消息到缓存。

**参数**:
- `session_id`: 会话 ID
- `message`: SSE 消息

---

#### `get_last_message_id(session_id: str) -> Optional[str]`

获取指定会话的最后一条消息 ID。

**参数**:
- `session_id`: 会话 ID

**返回**:
- 最后一条消息的 ID，如果没有则返回 None

---

## 使用场景

### 场景 1: 正常流式推送

```python
# 创建断点恢复服务
resume_service = StreamResume()
resume_service.start()

# 在推送消息时记录到缓存
async def stream_with_cache(session_id: str):
    async for message in message_generator():
        # 记录消息
        resume_service.record_message(session_id, message)

        # 推送消息
        yield message
```

### 场景 2: 断线重连

```python
# 客户端重连时提供 Last-Event-ID
@app.get("/api/stream/{session_id}")
async def stream_endpoint(
    session_id: str,
    request: Request
):
    last_event_id = request.headers.get("Last-Event-ID")

    if last_event_id:
        # 从断点恢复
        generator = resume_service.resume_stream(
            session_id=session_id,
            last_event_id=last_event_id,
            new_generator=new_message_generator()
        )
    else:
        # 正常流式推送
        generator = stream_with_cache(session_id)

    return sse_stream.create_response(session_id, generator, request)
```

### 场景 3: 清理过期消息

```python
# 自动清理（后台任务）
resume_service.start()  # 启动后会自动每 5 分钟清理一次

# 手动清理
resume_service.cache.cleanup_expired()

# 清空指定会话的缓存
resume_service.cache.clear(session_id="session-123")
```

---

## 性能考虑

### 内存占用

- **单条消息大小**: 约 1KB（假设）
- **缓存容量**: 1000 条
- **总内存占用**: 约 1MB

### 查找性能

- **按 ID 查找**: O(1)（使用哈希表索引）
- **范围查询**: O(n)（n 为结果数量）

### 并发安全

- 使用 `threading.Lock` 保证线程安全
- 所有公共方法都在锁保护下执行

---

## 配置参数

| 参数 | 默认值 | 说明 |
|------|--------|------|
| `max_size` | 1000 | 最大缓存消息数量 |
| `ttl_seconds` | 3600 | 消息过期时间（秒） |
| `cleanup_interval` | 300 | 清理间隔（秒） |

---

## 错误处理

### 消息 ID 不存在

**场景**: 客户端提供的 `Last-Event-ID` 在缓存中不存在

**处理**:
- 返回空列表（不推送缓存消息）
- 继续推送新消息
- 记录警告日志

### 缓存已满

**场景**: 缓存达到 `max_size` 限制

**处理**:
- 自动移除最旧的消息
- 更新索引
- 不影响新消息的添加

### 会话不存在

**场景**: 查询不存在的会话 ID

**处理**:
- 返回空列表
- 不抛出异常

---

## 测试用例

### 测试 1: 基本缓存功能

```python
cache = MessageCache(max_size=10)

# 添加消息
for i in range(5):
    message = SSEMessage(
        event="model:stream:chunk",
        id=f"msg-{i:03d}",
        data={"chunk": f"Token {i}"}
    )
    cache.add("session-1", message)

# 验证缓存大小
assert cache.size() == 5

# 查询消息
messages = cache.get_after("session-1", "msg-002")
assert len(messages) == 2  # msg-003, msg-004
```

### 测试 2: 缓存溢出

```python
cache = MessageCache(max_size=5)

# 添加 10 条消息
for i in range(10):
    message = SSEMessage(
        event="model:stream:chunk",
        id=f"msg-{i:03d}",
        data={"chunk": f"Token {i}"}
    )
    cache.add("session-1", message)

# 验证只保留最后 5 条
assert cache.size() == 5
messages = cache.get_all("session-1")
assert messages[0].id == "msg-005"
assert messages[-1].id == "msg-009"
```

### 测试 3: 断点续传

```python
resume_service = StreamResume()

# 记录消息
for i in range(10):
    message = SSEMessage(
        event="model:stream:chunk",
        id=f"msg-{i:03d}",
        data={"chunk": f"Token {i}"}
    )
    resume_service.record_message("session-1", message)

# 从 msg-005 恢复
messages = []
async for message in resume_service.resume_stream(
    session_id="session-1",
    last_event_id="msg-005"
):
    messages.append(message)

# 验证恢复的消息
assert len(messages) == 4  # msg-006 到 msg-009
assert messages[0].id == "msg-006"
```

### 测试 4: 过期清理

```python
cache = MessageCache(max_size=100, ttl_seconds=1)

# 添加消息
message = SSEMessage(
    event="model:stream:chunk",
    id="msg-001",
    data={"chunk": "Token"}
)
cache.add("session-1", message)

# 等待过期
await asyncio.sleep(2)

# 清理
cache.cleanup_expired()

# 验证已清空
assert cache.size() == 0
```

---

## 与其他模块的集成

### 与 SSEStream 集成

```python
class SSEStream:
    def __init__(self, resume_service: StreamResume):
        self.resume_service = resume_service

    async def generate(self, session_id, message_generator, last_event_id):
        if last_event_id:
            # 使用断点恢复
            generator = self.resume_service.resume_stream(
                session_id=session_id,
                last_event_id=last_event_id,
                new_generator=message_generator
            )
        else:
            generator = message_generator

        async for message in generator:
            # 记录消息
            self.resume_service.record_message(session_id, message)
            yield message.format()
```

### 与 StreamMux 集成

```python
class StreamMux:
    def __init__(self, session_id, resume_service: StreamResume):
        self.session_id = session_id
        self.resume_service = resume_service

    async def multiplex(self):
        async for message in self._internal_multiplex():
            # 记录消息到缓存
            self.resume_service.record_message(self.session_id, message)
            yield message
```

---

## 安全考虑

### 内存限制

- 限制缓存大小（默认 1000 条）
- 自动清理过期消息
- 防止内存泄漏

### 会话隔离

- 每个会话的消息独立缓存
- 不同会话之间不会互相干扰

### 并发控制

- 使用线程锁保证并发安全
- 避免竞态条件

---

**最后更新**: 2026-03-16
**版本**: 1.0
**负责人**: BE-Streaming
