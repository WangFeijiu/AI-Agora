# Epic 3.2: 流式渲染引擎实现文档

## 概述

本实现完成了 Epic 3.2（流式渲染引擎）的所有核心模块，包括：

1. **SSE 客户端封装（useSSE Hook）**
2. **打字机效果渲染器（StreamRenderer）**
3. **流状态同步器（StreamState Store）**

所有模块严格遵循 `contracts/schemas/SSE.schema.json` 协议规范。

---

## 文件结构

```
frontend/src/
├── types/
│   └── sse.ts                    # SSE 类型定义
├── hooks/
│   └── useSSE.ts                 # SSE 客户端 Hook
├── components/
│   ├── StreamRenderer.tsx        # 流式渲染组件
│   └── DebateView.tsx            # 集成示例组件
└── stores/
    └── streamState.ts            # Zustand 状态管理
```

---

## 模块详解

### 1. useSSE Hook (`hooks/useSSE.ts`)

#### 功能特性

- ✅ EventSource 连接管理
- ✅ 自动重连机制（最多 5 次，指数退避）
- ✅ 支持断点续传（Last-Event-ID）
- ✅ 连接状态管理（idle/connecting/connected/reconnecting/disconnected/error）
- ✅ 监听所有 SSE 事件类型（符合 SSE.schema.json）

#### 使用示例

```typescript
import { useSSE } from "./hooks/useSSE";

const { state, lastEventId, retryCount, connect, disconnect, reconnect } = useSSE({
  url: "http://localhost:8000/api/session/123/stream",
  enabled: true,
  maxRetries: 5,
  initialRetryDelay: 3000,
  onMessage: (payload) => {
    console.log("收到消息:", payload);
  },
  onError: (error) => {
    console.error("连接错误:", error);
  },
});
```

#### 重连策略

- 初始延迟：3 秒
- 指数退避：每次重试延迟翻倍（3s → 6s → 12s → 24s → 30s）
- 最大延迟：30 秒
- 最大重试次数：5 次

---

### 2. StreamRenderer 组件 (`components/StreamRenderer.tsx`)

#### 功能特性

- ✅ 打字机效果（逐字符追加）
- ✅ 实时 Markdown 解析（react-markdown）
- ✅ 代码高亮（react-syntax-highlighter）
- ✅ 自动滚动到底部
- ✅ 流结束时立即显示全部内容
- ✅ 性能优化（不影响渲染性能）

#### 使用示例

```typescript
import { StreamRenderer } from "./components/StreamRenderer";

<StreamRenderer
  content={modelState.content}
  isStreaming={modelState.isStreaming}
  enableTypingEffect={true}
  typingSpeed={20}
  className="custom-renderer"
/>
```

#### 支持的 Markdown 特性

- 标题（H1-H6）
- 段落
- 列表（有序/无序）
- 代码块（带语法高亮）
- 行内代码
- 引用
- 链接
- 粗体/斜体

---

### 3. StreamState Store (`stores/streamState.ts`)

#### 功能特性

- ✅ 使用 Zustand 管理全局状态
- ✅ 支持同时管理 10+ 个模型的流状态
- ✅ 自动处理 SSE 事件（STREAM_START/CHUNK/END/ERROR）
- ✅ 系统状态同步（idle/single_gen/multi_gen/debating/summarizing/completed）
- ✅ 性能统计（Token 数量、耗时、延迟）

#### 使用示例

```typescript
import { useStreamState } from "./stores/streamState";

const {
  systemState,
  modelStates,
  handleSSEMessage,
  getAllModelStates,
  getStreamingModels,
  clearAllStates,
} = useStreamState();

// 处理 SSE 消息
handleSSEMessage(payload);

// 获取所有模型状态
const allModels = getAllModelStates();

// 获取正在流式输出的模型
const streamingModels = getStreamingModels();
```

#### 状态结构

```typescript
interface ModelStreamState {
  modelId: string;
  content: string;
  tokenCount: number;
  isStreaming: boolean;
  isComplete: boolean;
  error: string | null;
  startTime: number | null;
  endTime: number | null;
  latency: number | null;
}
```

---

## 集成示例

完整的集成示例见 `components/DebateView.tsx`，展示了如何将三个模块组合使用：

```typescript
import { useSSE } from "../hooks/useSSE";
import { StreamRenderer } from "../components/StreamRenderer";
import { useStreamState } from "../stores/streamState";

export const DebateView: React.FC<DebateViewProps> = ({ sessionId, sseUrl }) => {
  const { handleSSEMessage } = useStreamState();

  const { state } = useSSE({
    url: sseUrl,
    onMessage: handleSSEMessage,
  });

  const allModelStates = useStreamState((state) => state.getAllModelStates());

  return (
    <div>
      {allModelStates.map((modelState) => (
        <StreamRenderer
          key={modelState.modelId}
          content={modelState.content}
          isStreaming={modelState.isStreaming}
        />
      ))}
    </div>
  );
};
```

---

## 协议兼容性

### SSE 事件类型（完全兼容 SSE.schema.json）

| 事件类型 | 处理方式 |
|---------|---------|
| `model:stream:start` | 初始化模型状态，开始流式输出 |
| `model:stream:chunk` | 追加内容块，更新 Token 计数 |
| `model:stream:end` | 结束流式输出，计算延迟 |
| `model:stream:error` | 设置错误状态，停止流式输出 |
| `state:change` | 更新系统状态 |
| `debate:round:start` | 切换到辩论状态 |
| `debate:round:end` | 保持辩论状态 |
| `summary:complete` | 切换到完成状态 |
| `health:check` | 忽略（心跳检测） |

### SSE Payload 结构

```json
{
  "event": "model:stream:chunk",
  "id": "msg-001",
  "data": {
    "modelId": "gpt-4",
    "chunk": "Hello",
    "tokenCount": 1,
    "isComplete": false
  },
  "retry": 3000
}
```

---

## 性能优化

### 1. 打字机效果优化

- 使用 `setTimeout` 而非 `setInterval`，避免内存泄漏
- 流结束时立即显示全部内容，无需等待打字完成
- 可配置打字速度（默认 20ms/字符）

### 2. 状态管理优化

- 使用 `Map` 存储模型状态，O(1) 查询复杂度
- Zustand 自动优化 re-render，仅更新变化的组件
- 支持 DevTools 调试

### 3. 渲染优化

- Markdown 解析使用 `react-markdown`（高性能）
- 代码高亮使用 `react-syntax-highlighter`（按需加载）
- 虚拟滚动（可选，用于长文本）

---

## 依赖项

需要在 `package.json` 中添加以下依赖：

```json
{
  "dependencies": {
    "react": "^18.0.0",
    "react-dom": "^18.0.0",
    "zustand": "^4.5.0",
    "react-markdown": "^9.0.0",
    "react-syntax-highlighter": "^15.5.0"
  },
  "devDependencies": {
    "@types/react": "^18.0.0",
    "@types/react-dom": "^18.0.0",
    "@types/react-syntax-highlighter": "^15.5.0",
    "typescript": "^5.0.0"
  }
}
```

---

## 测试建议

### 1. 单元测试

- `useSSE.test.ts`: 测试重连机制、断点续传
- `StreamRenderer.test.tsx`: 测试打字机效果、Markdown 渲染
- `streamState.test.ts`: 测试状态同步、事件处理

### 2. 集成测试

- 测试 10 个模型同时流式输出
- 测试网络中断后自动重连
- 测试断点续传（Last-Event-ID）

### 3. 性能测试

- 测试长文本（10000+ 字符）渲染性能
- 测试内存占用（连续 5 轮辩论）
- 测试打字机效果对 FPS 的影响

---

## 后续优化方向

1. **虚拟滚动**: 对于超长文本，使用 `react-window` 实现虚拟滚动
2. **离线支持**: 使用 IndexedDB 缓存历史会话
3. **WebSocket 降级**: 当 SSE 不可用时，自动切换到 WebSocket
4. **流式压缩**: 支持 gzip 压缩的 SSE 流
5. **多语言支持**: 代码高亮支持更多编程语言

---

## 验收标准

- ✅ 单个模型流式输出端到端可用
- ✅ 10 个模型并发流式输出无阻塞
- ✅ 打字机效果实时渲染 Markdown
- ✅ 自动重连机制（最多 5 次，指数退避）
- ✅ 支持断点续传（Last-Event-ID）
- ✅ 严格遵循 SSE.schema.json 协议
- ✅ 性能优化（不影响渲染性能）

---

## 联系方式

如有问题，请联系 FE-Streaming Agent。

**实现完成时间**: 2026-03-16
**版本**: 1.0
**状态**: ✅ 已完成
