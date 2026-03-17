# WebSocket 降级协议规范

## 概述

当 SSE（Server-Sent Events）连接不稳定或不可用时，系统将自动降级到 WebSocket 协议。本文档定义 WebSocket 的连接流程、消息格式、心跳机制和错误处理。

---

## 降级触发条件

### 自动降级

满足以下任一条件时，系统自动从 SSE 切换到 WebSocket：

1. **SSE 连接失败次数 >= 3**
   - 连接建立失败
   - 连接建立后立即断开
   - 浏览器不支持 EventSource

2. **SSE 心跳超时**
   - 60 秒内未收到任何消息
   - 心跳消息丢失超过 3 次

3. **浏览器兼容性检测**
   - 检测到浏览器不支持 SSE（如 IE11）

### 手动降级

用户可在设置中强制使用 WebSocket：

```typescript
{
  "streamingProtocol": "websocket" // 强制使用 WebSocket
}
```

---

## WebSocket 端点

### 连接 URL

```
ws://localhost:8000/api/ws/{sessionId}
```

**生产环境（使用 WSS）：**
```
wss://api.aidebate.local/api/ws/{sessionId}
```

### 连接参数

| 参数 | 类型 | 必需 | 描述 |
|------|------|------|------|
| sessionId | string | 是 | 会话 ID（路径参数） |
| lastEventId | string | 否 | 最后接收的消息 ID（查询参数，用于续传） |
| token | string | 否 | 认证令牌（查询参数） |

**示例连接**:
```javascript
const ws = new WebSocket(
  `ws://localhost:8000/api/ws/${sessionId}?lastEventId=msg-042&token=${authToken}`
);
```

---

## 消息格式

### 客户端 → 服务端

#### 1. 订阅消息（Subscribe）

```json
{
  "type": "subscribe",
  "timestamp": 1710584320000,
  "sessionId": "uuid-v4"
}
```

#### 2. 心跳消息（Ping）

```json
{
  "type": "ping",
  "timestamp": 1710584320000
}
```

#### 3. 操作消息（Action）

```json
{
  "type": "action",
  "timestamp": 1710584320000,
  "sessionId": "uuid-v4",
  "action": "expand" | "debate" | "stop" | "summary",
  "payload": {
    // 操作特定的数据
  }
}
```

**示例：触发扩容**
```json
{
  "type": "action",
  "timestamp": 1710584320000,
  "sessionId": "session-123",
  "action": "expand",
  "payload": {
    "modelIds": ["gemini-pro", "deepseek-chat"]
  }
}
```

---

### 服务端 → 客户端

#### 1. 连接确认（Connected）

```json
{
  "type": "connected",
  "timestamp": 1710584320000,
  "sessionId": "uuid-v4",
  "protocol": "websocket",
  "version": "1.0"
}
```

#### 2. 流式数据（Stream）

```json
{
  "type": "stream",
  "timestamp": 1710584320000,
  "sessionId": "uuid-v4",
  "event": "model:stream:chunk",
  "id": "msg-001",
  "data": {
    "modelId": "gpt-4",
    "chunk": "Hello",
    "tokenCount": 1,
    "isComplete": false
  }
}
```

#### 3. 状态变更（State Change）

```json
{
  "type": "state",
  "timestamp": 1710584320000,
  "sessionId": "uuid-v4",
  "from": "multi_gen",
  "to": "debating"
}
```

#### 4. 错误消息（Error）

```json
{
  "type": "error",
  "timestamp": 1710584320000,
  "sessionId": "uuid-v4",
  "error": {
    "code": "MODEL_TIMEOUT",
    "message": "模型响应超时",
    "recoverable": true
  }
}
```

#### 5. 心跳响应（Pong）

```json
{
  "type": "pong",
  "timestamp": 1710584320000
}
```

---

## 连接生命周期

### 1. 建立连接

```
Client                           Server
  |                                 |
  |--- WebSocket Handshake -------->|
  |                                 |
  |<-- HTTP 101 Switching Protocols-|
  |                                 |
  |<-- {"type": "connected"} -------|
  |                                 |
  |--- {"type": "subscribe"} ------>|
  |                                 |
  |<-- {"type": "stream"} ----------|
  |<-- {"type": "stream"} ----------|
  |    ...                          |
```

### 2. 心跳保活

**客户端心跳**:
- 每 30 秒发送 `{"type": "ping"}`
- 等待服务端 `{"type": "pong"}` 响应
- 5 秒内未收到响应 → 标记连接异常

**服务端心跳**:
- 每 30 秒发送 `{"type": "pong"}`（主动）
- 60 秒内未收到客户端任何消息 → 关闭连接

### 3. 断线重连

```
Client                           Server
  |                                 |
  |--- Connection Lost ------------>|
  |                                 |
  [等待 3 秒]
  |                                 |
  |--- WebSocket Reconnect -------->|
  |    ?lastEventId=msg-042         |
  |                                 |
  |<-- {"type": "connected"} -------|
  |                                 |
  |<-- Resume from msg-043 ---------|
```

**重连策略**:
```typescript
{
  maxRetries: 5,
  delays: [1000, 2000, 4000, 8000, 16000], // 指数退避（毫秒）
  jitter: true // 添加随机抖动（±20%）
}
```

### 4. 关闭连接

**正常关闭**:
```javascript
ws.close(1000, "Session completed"); // 1000 = Normal Closure
```

**异常关闭**:
```javascript
ws.close(1006, "Connection lost"); // 1006 = Abnormal Closure
```

---

## 错误码定义

| 关闭码 | 名称 | 描述 | 是否可重连 |
|--------|------|------|-----------|
| 1000 | Normal Closure | 正常关闭 | ❌ |
| 1001 | Going Away | 服务器关闭或客户端离开页面 | ✅ |
| 1002 | Protocol Error | 协议错误 | ❌ |
| 1003 | Unsupported Data | 不支持的数据类型 | ❌ |
| 1006 | Abnormal Closure | 异常关闭（网络中断） | ✅ |
| 1008 | Policy Violation | 违反策略（如认证失败） | ❌ |
| 1011 | Internal Error | 服务器内部错误 | ✅ |
| 4000 | Session Not Found | 会话不存在 | ❌ |
| 4001 | Session Expired | 会话已过期 | ❌ |
| 4002 | Invalid Message | 无效的消息格式 | ✅ |

---

## 断点续传机制

### 客户端实现

```typescript
class WebSocketClient {
  private lastEventId: string | null = null;

  connect(sessionId: string) {
    const url = this.lastEventId
      ? `ws://localhost:8000/api/ws/${sessionId}?lastEventId=${this.lastEventId}`
      : `ws://localhost:8000/api/ws/${sessionId}`;

    this.ws = new WebSocket(url);

    this.ws.onmessage = (event) => {
      const message = JSON.parse(event.data);
      if (message.id) {
        this.lastEventId = message.id; // 记录最后接收的消息 ID
      }
      this.handleMessage(message);
    };
  }
}
```

### 服务端实现

```python
class WebSocketHandler:
    async def handle_connect(self, session_id: str, last_event_id: str | None):
        """处理 WebSocket 连接"""
        session = await self.get_session(session_id)

        # 如果提供了 lastEventId，从该位置续传
        if last_event_id:
            missed_messages = await self.get_messages_after(session_id, last_event_id)
            for msg in missed_messages:
                await self.send(msg)

        # 订阅后续消息
        await self.subscribe_to_session(session_id)
```

---

## 性能优化

### 1. 消息压缩

启用 `permessage-deflate` 扩展：

```javascript
// 客户端（浏览器自动支持）
const ws = new WebSocket(url);

// 服务端（Python FastAPI）
app.add_middleware(
    WebSocketCompressionMiddleware,
    compression_level=6
)
```

### 2. 二进制传输

对于大量数据，使用二进制格式（Protocol Buffers / MessagePack）：

```typescript
// 发送二进制数据
const buffer = msgpack.encode(data);
ws.send(buffer);

// 接收二进制数据
ws.binaryType = "arraybuffer";
ws.onmessage = (event) => {
  const data = msgpack.decode(new Uint8Array(event.data));
};
```

### 3. 消息批量发送

服务端每 100ms 批量发送累积的消息：

```python
async def batch_send(session_id: str):
    buffer = []
    while True:
        await asyncio.sleep(0.1)  # 100ms 间隔
        if buffer:
            await ws.send(json.dumps(buffer))
            buffer.clear()
```

---

## 与 SSE 的对比

| 特性 | SSE | WebSocket |
|------|-----|-----------|
| 通信方向 | 单向（服务端 → 客户端） | 双向 |
| 协议复杂度 | 低（基于 HTTP） | 中（独立协议） |
| 浏览器支持 | 现代浏览器（不含 IE） | 所有主流浏览器 |
| 断点续传 | 原生支持（Last-Event-ID） | 需手动实现 |
| 心跳机制 | 可选 | 必需 |
| 适用场景 | 流式输出、实时推送 | 双向交互、游戏、协作编辑 |

---

## 测试用例

### 测试 1: SSE 失败后自动降级到 WebSocket

```
Given: 浏览器不支持 EventSource
When: 尝试建立 SSE 连接
Then:
  - 检测到不支持
  - 自动切换到 WebSocket
  - 建立连接成功
  - 接收流式数据正常
```

### 测试 2: WebSocket 断线重连

```
Given: WebSocket 连接正常，lastEventId = "msg-100"
When: 网络中断 5 秒后恢复
Then:
  - 触发重连机制
  - 携带 lastEventId=msg-100
  - 服务端从 msg-101 开始推送
  - 无消息丢失
```

### 测试 3: 心跳超时处理

```
Given: WebSocket 连接正常
When: 服务端 60 秒内未收到客户端消息
Then:
  - 服务端主动关闭连接（1001）
  - 客户端触发重连
  - 重新建立连接
```

---

## 安全考虑

### 1. 认证

```javascript
const token = await getAuthToken();
const ws = new WebSocket(`wss://api.aidebate.local/api/ws/${sessionId}?token=${token}`);
```

### 2. CORS 配置

```python
# 仅允许特定域名建立 WebSocket
ALLOWED_ORIGINS = [
    "https://aidebate.local",
    "http://localhost:3000"
]
```

### 3. 速率限制

```python
# 限制每个会话每秒最多发送 10 条消息
@rate_limit(max_requests=10, window=1)
async def handle_message(ws: WebSocket, message: dict):
    pass
```

---

**最后更新**: 2026-03-16
**版本**: 1.0
**负责人**: BE-Streaming + FE-Streaming
