# Epic 3.3 快速参考指南

## 🚀 快速开始

### 安装依赖

```bash
cd frontend
npm install
```

### 导入组件

```typescript
import {
  DebateTimeline,
  RebuttalCard,
  DebateControls,
  type DebateRound,
  type RebuttalData,
  type DebateMode
} from './components';

// 导入样式
import './styles/debate.css';
```

---

## 📖 组件 API

### DebateTimeline

**用途**: 显示辩论时间轴

```typescript
interface DebateTimelineProps {
  rounds: DebateRound[];           // 辩论轮次数据
  maxVisibleRounds?: number;       // 最大可见轮次（默认 3）
  themeMode?: 'light' | 'dark';    // 主题模式
  className?: string;              // 自定义样式
}

interface DebateRound {
  roundNumber: number;             // 轮次编号
  timestamp: number;               // 时间戳
  rebuttals: RebuttalData[];       // 反驳列表
}
```

**示例**:
```tsx
<DebateTimeline
  rounds={debateRounds}
  maxVisibleRounds={3}
  themeMode="light"
/>
```

---

### RebuttalCard

**用途**: 显示单条反驳内容

```typescript
interface RebuttalCardProps {
  rebuttal: RebuttalData;          // 反驳数据
  themeMode?: 'light' | 'dark';    // 主题模式
  className?: string;              // 自定义样式
}

interface RebuttalData {
  id: string;                      // 唯一标识
  modelId: string;                 // 反驳者模型 ID
  targetModelId: string;           // 被反驳者模型 ID
  quotedText: string;              // 引用原文
  rebuttalContent: string;         // 反驳内容（Markdown）
  timestamp: number;               // 时间戳
}
```

**示例**:
```tsx
<RebuttalCard
  rebuttal={{
    id: 'rebuttal-1',
    modelId: 'gpt-4',
    targetModelId: 'claude-3-opus',
    quotedText: '我认为这个方案是最优的',
    rebuttalContent: '**我不同意**。理由如下：\n\n1. 性能问题\n2. 可维护性差',
    timestamp: Date.now()
  }}
  themeMode="light"
/>
```

---

### DebateControls

**用途**: 控制辩论流程

```typescript
interface DebateControlsProps {
  onStartDebate: (mode: DebateMode, maxRounds: number) => void;  // 开启辩论回调
  onStopDebate: () => void;                                       // 停止辩论回调
  isDebating?: boolean;                                           // 是否正在辩论
  currentRound?: number;                                          // 当前轮次
  maxRounds?: number;                                             // 最大轮次（默认 10）
  themeMode?: 'light' | 'dark';                                   // 主题模式
  className?: string;                                             // 自定义样式
}

type DebateMode = 'sequential' | 'concurrent';
```

**示例**:
```tsx
<DebateControls
  onStartDebate={(mode, maxRounds) => {
    console.log(`开启辩论: ${mode} 模式, ${maxRounds} 轮`);
    // 调用后端 API
  }}
  onStopDebate={() => {
    console.log('停止辩论');
    // 调用后端 API
  }}
  isDebating={isDebating}
  currentRound={2}
  maxRounds={5}
  themeMode="light"
/>
```

---

## 🔗 与后端集成

### API 端点

```typescript
// 开启辩论
POST /api/session/{sessionId}/debate
Content-Type: application/json

{
  "mode": "sequential" | "concurrent",
  "maxRounds": 5
}

// 停止辩论
POST /api/session/{sessionId}/stop
```

### SSE 事件

```typescript
// 辩论轮次开始
event: debate:round:start
data: {
  "roundNumber": 1,
  "mode": "sequential"
}

// 辩论轮次结束
event: debate:round:end
data: {
  "roundNumber": 1,
  "rebuttals": [
    {
      "id": "rebuttal-1",
      "modelId": "gpt-4",
      "targetModelId": "claude-3-opus",
      "quotedText": "...",
      "rebuttalContent": "...",
      "timestamp": 1710584320000
    }
  ]
}

// 辩论停止
event: debate:stop
data: {
  "reason": "user_interrupt" | "max_rounds_reached"
}
```

---

## 💡 使用技巧

### 1. 监听 SSE 事件更新辩论数据

```typescript
useEffect(() => {
  const eventSource = new EventSource(`/api/session/${sessionId}/stream`);

  eventSource.addEventListener('debate:round:end', (e) => {
    const data = JSON.parse(e.data);
    const newRound: DebateRound = {
      roundNumber: data.roundNumber,
      timestamp: Date.now(),
      rebuttals: data.rebuttals
    };
    setRounds(prev => [...prev, newRound]);
  });

  return () => eventSource.close();
}, [sessionId]);
```

### 2. 检查是否可以开启辩论

```typescript
const canStartDebate =
  systemState === 'multi_gen' &&
  completedModels.length >= 2 &&
  !isDebating;
```

### 3. 确保停止按钮快速响应（<500ms）

```typescript
const handleStopDebate = async () => {
  // 立即更新 UI 状态
  setIsDebating(false);

  // 异步调用后端 API
  try {
    await fetch(`/api/session/${sessionId}/stop`, {
      method: 'POST'
    });
  } catch (error) {
    console.error('停止辩论失败:', error);
    // 回滚状态
    setIsDebating(true);
  }
};
```

### 4. 自定义主题色

```typescript
// 在 theme.ts 中添加新模型
export const MODEL_THEMES: Record<string, { light: string; dark: string }> = {
  'my-model': { light: '#ff6b6b', dark: '#ee5a52' },
  // ...
};
```

---

## 🎨 样式定制

### 使用 Tailwind 类名

```tsx
<DebateTimeline
  rounds={rounds}
  className="max-w-4xl mx-auto"
/>
```

### 覆盖 CSS 变量

```css
/* 自定义时间轴颜色 */
.debate-timeline-line {
  background: linear-gradient(to bottom, transparent, #your-color, transparent);
}

/* 自定义进度条颜色 */
.debate-progress-bar {
  background: linear-gradient(90deg, #color1, #color2);
}
```

---

## 🐛 常见问题

### Q: 开启辩论按钮不显示？

**A**: 检查以下条件：
```typescript
systemState === 'multi_gen'  // 系统状态必须是多模型生成
completedModels.length >= 2  // 至少 2 个模型完成
!isDebating                  // 当前未在辩论中
```

### Q: 时间轴不更新？

**A**: 确保正确监听 SSE 事件：
```typescript
eventSource.addEventListener('debate:round:end', handler);
```

### Q: 引用卡片样式错乱？

**A**: 确保导入样式文件：
```typescript
import './styles/debate.css';
```

### Q: 停止按钮响应慢？

**A**: 立即更新 UI，不要等待 API 响应：
```typescript
setIsDebating(false);  // 先更新 UI
await fetch(...);      // 再调用 API
```

---

## 📊 性能优化建议

### 1. 虚拟滚动（大量数据）

```typescript
// 当反驳数量 > 100 时使用虚拟滚动
import { useVirtualizer } from '@tanstack/react-virtual';

const virtualizer = useVirtualizer({
  count: rebuttals.length,
  getScrollElement: () => parentRef.current,
  estimateSize: () => 200,
});
```

### 2. 懒加载历史轮次

```typescript
// 仅加载最近 3 轮，其余按需加载
const [visibleRounds, setVisibleRounds] = useState(
  rounds.slice(-3)
);
```

### 3. 防抖搜索

```typescript
import { useDebouncedCallback } from 'use-debounce';

const debouncedSearch = useDebouncedCallback(
  (query) => {
    // 搜索逻辑
  },
  300
);
```

---

## 🧪 测试示例

### 单元测试

```typescript
import { render, screen, fireEvent } from '@testing-library/react';
import { DebateControls } from './DebateControls';

test('should call onStartDebate with correct parameters', () => {
  const mockStart = vi.fn();

  render(
    <DebateControls
      onStartDebate={mockStart}
      onStopDebate={() => {}}
    />
  );

  // 点击开启辩论
  fireEvent.click(screen.getByText(/开启辩论/i));

  // 选择并发流模式
  fireEvent.click(screen.getByText(/并发流/i));

  // 确认开启
  fireEvent.click(screen.getByText(/确认开启/i));

  expect(mockStart).toHaveBeenCalledWith('concurrent', expect.any(Number));
});
```

### 集成测试

```typescript
test('should handle complete debate lifecycle', async () => {
  const { rerender } = render(<DebateView sessionId="test-123" />);

  // 1. 开启辩论
  fireEvent.click(screen.getByText(/开启辩论/i));

  // 2. 等待辩论开始
  await waitFor(() => {
    expect(screen.getByText(/辩论进行中/i)).toBeInTheDocument();
  });

  // 3. 停止辩论
  fireEvent.click(screen.getByText(/停止辩论/i));

  // 4. 验证停止成功
  await waitFor(() => {
    expect(screen.queryByText(/辩论进行中/i)).not.toBeInTheDocument();
  });
});
```

---

## 📚 更多资源

- [完整实现文档](./EPIC_3.3_README.md)
- [实现总结](./EPIC_3.3_SUMMARY.md)
- [系统级规划](../CLAUDE.md)
- [API 契约](../contracts/API.contract.yaml)

---

**最后更新**: 2026-03-16
**维护者**: FE-UX Agent
