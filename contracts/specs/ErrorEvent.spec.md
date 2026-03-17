# 错误事件与降级协议规范

## 概述

本文档定义系统中所有错误类型、错误事件格式、降级策略和恢复机制。

---

## 错误分类

### 1. 模型 API 错误（Model API Errors）

| 错误码 | HTTP 状态 | 描述 | 严重等级 | 降级策略 |
|--------|-----------|------|---------|---------|
| `MODEL_AUTH_FAILED` | 401 | API Key 无效或过期 | 🔴 高 | 立即停止，提示用户检查配置 |
| `MODEL_RATE_LIMIT` | 429 | 超过速率限制 | 🟡 中 | 延迟重试（指数退避） |
| `MODEL_TIMEOUT` | 504 | 请求超时 | 🟡 中 | 重试 3 次后标记失败 |
| `MODEL_SERVER_ERROR` | 500 | 模型服务内部错误 | 🟡 中 | 重试 3 次后标记失败 |
| `MODEL_EMPTY_RESPONSE` | 200 | 返回空内容 | 🟢 低 | 自动追问或标记警告 |
| `MODEL_INVALID_FORMAT` | 200 | 返回格式错误 | 🟢 低 | 解析失败部分，保留可用内容 |

---

### 2. 网络错误（Network Errors）

| 错误码 | 描述 | 严重等级 | 降级策略 |
|--------|------|---------|---------|
| `NETWORK_TIMEOUT` | 网络请求超时 | 🟡 中 | 自动重试 3 次 |
| `NETWORK_DISCONNECTED` | 网络连接断开 | 🔴 高 | 暂停所有操作，等待恢复 |
| `SSE_CONNECTION_LOST` | SSE 连接丢失 | 🟡 中 | 自动重连（最多 5 次） |
| `SSE_HEARTBEAT_TIMEOUT` | SSE 心跳超时 | 🟡 中 | 触发重连机制 |

---

### 3. 业务逻辑错误（Business Logic Errors）

| 错误码 | 描述 | 严重等级 | 降级策略 |
|--------|------|---------|---------|
| `INVALID_STATE_TRANSITION` | 非法状态转换 | 🔴 高 | 拒绝操作，记录日志 |
| `SESSION_NOT_FOUND` | 会话不存在 | 🟡 中 | 提示用户重新开始 |
| `SESSION_EXPIRED` | 会话已过期 | 🟢 低 | 提示用户恢复或重新开始 |
| `MODEL_NOT_AVAILABLE` | 模型不可用 | 🟡 中 | 从可用模型列表中移除 |
| `DEBATE_NO_MODELS` | 辩论阶段无可用模型 | 🔴 高 | 阻止进入辩论，提示用户 |

---

### 4. 系统错误（System Errors）

| 错误码 | 描述 | 严重等级 | 降级策略 |
|--------|------|---------|---------|
| `MEMORY_OVERFLOW` | 内存溢出 | 🔴 高 | 清理旧会话，释放资源 |
| `DATABASE_ERROR` | 数据库错误 | 🔴 高 | 切换到内存存储（临时） |
| `CONFIG_LOAD_FAILED` | 配置加载失败 | 🔴 高 | 使用默认配置 |
| `UNKNOWN_ERROR` | 未知错误 | 🔴 高 | 记录详细日志，返回通用错误 |

---

## 错误事件格式

### 基础错误事件

```typescript
interface ErrorEvent {
  type: "model:stream:error" | "system:error" | "network:error";
  timestamp: number;
  sessionId: string;
  error: {
    code: string;           // 错误码（见上表）
    message: string;        // 用户友好的错误信息
    details?: {             // 详细信息（仅开发环境）
      stack?: string;
      raw?: any;
    };
    recoverable: boolean;   // 是否可恢复
    retryAfter?: number;    // 建议重试间隔（毫秒）
  };
  context?: {               // 错误上下文
    modelId?: string;
    requestId?: string;
    userId?: string;
  };
}
```

### 示例：模型超时错误

```json
{
  "type": "model:stream:error",
  "timestamp": 1710584320000,
  "sessionId": "session-123",
  "error": {
    "code": "MODEL_TIMEOUT",
    "message": "模型 GPT-4 响应超时，已自动跳过",
    "details": {
      "stack": "Error: timeout of 30000ms exceeded...",
      "raw": { "url": "https://api.openai.com/...", "timeout": 30000 }
    },
    "recoverable": true,
    "retryAfter": 5000
  },
  "context": {
    "modelId": "gpt-4",
    "requestId": "req-abc123"
  }
}
```

---

## 降级策略

### 策略 1: 自动重试（Auto Retry）

**适用错误**: `MODEL_RATE_LIMIT`, `MODEL_TIMEOUT`, `NETWORK_TIMEOUT`, `SSE_CONNECTION_LOST`

**重试配置**:
```typescript
{
  maxRetries: 3,
  backoffStrategy: "exponential", // 指数退避
  initialDelay: 1000,             // 初始延迟 1 秒
  maxDelay: 30000,                // 最大延迟 30 秒
  jitter: true                    // 添加随机抖动
}
```

**重试逻辑**:
```
第 1 次重试: 延迟 1 秒
第 2 次重试: 延迟 2 秒（1 * 2^1）
第 3 次重试: 延迟 4 秒（1 * 2^2）
重试失败: 标记为永久失败
```

---

### 策略 2: 部分降级（Partial Degradation）

**适用错误**: 多模型调用中部分失败

**降级行为**:
- ✅ 保留成功模型的输出
- ✅ 标记失败模型（前端显示灰色）
- ✅ 允许基于部分结果继续辩论
- ⚠️ 汇总报告中注明缺失模型

**前端显示**:
```
✓ GPT-4: 已完成
✓ Claude-3: 已完成
✗ Gemini: 响应超时（已跳过）
✓ DeepSeek: 已完成
```

---

### 策略 3: 协议降级（Protocol Fallback）

**SSE → WebSocket → Long Polling**

```
1. 默认使用 SSE
   ↓ (连接失败 3 次)
2. 切换到 WebSocket
   ↓ (不支持或失败)
3. 降级到 HTTP 长轮询
```

**检测逻辑**:
```typescript
async function connectStream(): Promise<StreamConnection> {
  // 尝试 SSE
  if (await testSSE()) {
    return new SSEConnection();
  }

  // 降级到 WebSocket
  if (await testWebSocket()) {
    return new WebSocketConnection();
  }

  // 最终降级到长轮询
  return new LongPollingConnection();
}
```

---

### 策略 4: 功能降级（Feature Degradation）

**场景**: Meta-Model 汇总失败

**降级方案**:
1. **优先**: 使用备用汇总模型（如 GPT-4 → GPT-3.5）
2. **次选**: 提供简化版汇总（仅列出观点，不做冲突分析）
3. **兜底**: 直接展示所有模型原始输出，由用户自行对比

**前端提示**:
```
⚠️ 自动汇总功能暂时不可用，已切换到手动对比模式
您可以查看所有模型的完整输出，稍后可手动触发重新汇总
```

---

## 恢复机制

### 1. 自动恢复

**适用场景**: 网络中断、SSE 断连

**恢复流程**:
```
1. 检测到连接丢失
2. 触发重连计时器（3 秒后首次尝试）
3. 尝试重新建立连接
4. 从最后接收的消息 ID 续传（SSE Last-Event-ID）
5. 恢复成功 → 继续流式输出
6. 恢复失败 → 等待 6 秒后再次尝试（最多 5 次）
7. 彻底失败 → 提示用户手动刷新
```

---

### 2. 断点续传

**SSE 续传机制**:
```typescript
// 前端记录最后接收的消息 ID
let lastEventId = "msg-042";

// 重连时携带 Last-Event-ID
const eventSource = new EventSource(
  `/api/session/${sessionId}/stream`,
  {
    headers: {
      "Last-Event-ID": lastEventId
    }
  }
);

// 后端从该 ID 之后继续推送
```

---

### 3. 状态快照恢复

**触发条件**: 浏览器崩溃、页面刷新

**恢复流程**:
```
1. 页面加载时检查 localStorage
2. 发现未完成的会话 ID
3. 调用 /api/session/{id}/restore
4. 后端返回状态快照
5. 前端恢复到快照时的状态
6. 提示用户「已恢复到之前的会话」
```

---

## 用户通知策略

### 错误提示分级

| 严重等级 | 通知方式 | 示例 |
|---------|---------|------|
| 🔴 高 | 全屏模态框 + 阻塞操作 | "API Key 无效，请前往后台配置" |
| 🟡 中 | Toast 提示 + 允许继续 | "模型 X 响应超时，已自动跳过" |
| 🟢 低 | 控制台日志 + 不打扰用户 | "重连成功" |

### 错误信息国际化

```typescript
const ERROR_MESSAGES = {
  "zh-CN": {
    MODEL_TIMEOUT: "模型响应超时，已自动跳过",
    MODEL_AUTH_FAILED: "模型认证失败，请检查 API Key 配置"
  },
  "en-US": {
    MODEL_TIMEOUT: "Model timed out and has been skipped",
    MODEL_AUTH_FAILED: "Model authentication failed, please check API Key"
  }
};
```

---

## 监控与告警

### 错误日志格式

```json
{
  "level": "error",
  "timestamp": "2026-03-16T08:30:00Z",
  "sessionId": "session-123",
  "userId": "user-456",
  "errorCode": "MODEL_TIMEOUT",
  "message": "GPT-4 API call timed out after 30000ms",
  "stack": "...",
  "context": {
    "modelId": "gpt-4",
    "requestId": "req-abc",
    "retryCount": 3
  }
}
```

### 告警阈值

触发系统告警的条件：

- ⚠️ 任意模型 5 分钟内失败率 > 50%
- ⚠️ SSE 连接 1 小时内断连次数 > 10
- ⚠️ 内存使用率 > 85%
- 🔴 任意模型认证失败
- 🔴 数据库连接失败

---

**最后更新**: 2026-03-16
**版本**: 1.0
**负责人**: BE-Architect + BE-Streaming
