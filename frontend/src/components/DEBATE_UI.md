# 辩论 UI 组件文档

> Epic 3.3 - 辩论时间轴实现文档
>
> 版本: 1.0
>
> 最后更新: 2026-03-16

---

## 概述

本文档描述了 Epic 3.3（辩论时间轴）的三个核心组件实现，包括使用方法、API 接口、设计决策和集成指南。

### 组件列表

1. **DebateTimeline** - 辩论时间轴容器
2. **RebuttalCard** - 引用卡片（反驳挂载）
3. **DebateControls** - 辩论控制面板

---

## 1. DebateTimeline 组件

### 功能描述

类似 Slack Thread 的垂直时间轴布局，用于显示所有辩论轮次和引用关系。

### 核心特性

- ✅ 垂直时间轴布局（带连接线）
- ✅ 显示所有辩论轮次
- ✅ 支持折叠/展开历史轮次
- ✅ 自动高亮最新轮次
- ✅ 辩论进行中动画提示
- ✅ 响应式设计（支持深色模式）

### API 接口

```typescript
interface DebateTimelineProps {
  rounds: DebateRound[];           // 辩论轮次数据
  maxVisibleRounds?: number;       // 默认显示的轮次数（默认 3）
  themeMode?: 'light' | 'dark';    // 主题模式
  className?: string;              // 自定义样式类
}

interface DebateRound {
  roundNumber: number;             // 轮次编号（从 1 开始）
  timestamp: number;               // 时间戳
  rebuttals: RebuttalData[];       // 该轮次的所有反驳
}

interface RebuttalData {
  id: string;                      // 唯一标识
  modelId: string;                 // 反驳者模型 ID
  targetModelId: string;           // 被反驳者模型 ID
  quotedText: string;              // 引用的原文片段
  rebuttalContent: string;         // 反驳内容（支持 Markdown）
  timestamp: number;               // 时间戳
}
```

### 使用示例

```tsx
import { DebateTimeline } from './components/DebateTimeline';

function App() {
  const rounds: DebateRound[] = [
    {
      roundNumber: 1,
      timestamp: Date.now(),
      rebuttals: [
        {
          id: 'r1',
          modelId: 'gpt-4',
          targetModelId: 'claude-3',
          quotedText: '我认为方案 A 更优...',
          rebuttalContent: '**反驳**: 方案 A 存在以下问题...',
          timestamp: Date.now()
        }
      ]
    }
  ];

  return (
    <DebateTimeline
      rounds={rounds}
      maxVisibleRounds={3}
      themeMode="light"
    />
  );
}
```

### 设计决策

1. **折叠机制**: 默认只显示最近 3 轮，避免长列表导致的性能问题
2. **时间轴节点**: 最新轮次使用蓝色高亮，历史轮次使用灰色
3. **动画效果**: 使用 Framer Motion 实现平滑的展开/折叠动画
4. **无障碍**: 使用 ARIA 属性支持屏幕阅读器

---

## 2. RebuttalCard 组件

### 功能描述

显示单条反驳记录，包括引用原文和反驳内容，以「挂载」形式显示在时间轴中。

### 核心特性

- ✅ 引用原文高亮显示（带引号图标）
- ✅ 反驳内容支持 Markdown 渲染
- ✅ 显示反驳关系（A → 反驳 B）
- ✅ 支持折叠/展开
- ✅ 模型主题色边框标识
- ✅ 时间戳显示

### API 接口

```typescript
interface RebuttalCardProps {
  rebuttal: RebuttalData;          // 反驳数据
  themeMode?: 'light' | 'dark';    // 主题模式
  className?: string;              // 自定义样式类
}
```

### 使用示例

```tsx
import { RebuttalCard } from './components/RebuttalCard';

function DebateView() {
  const rebuttal: RebuttalData = {
    id: 'r1',
    modelId: 'gpt-4',
    targetModelId: 'claude-3',
    quotedText: '我认为方案 A 更优，因为...',
    rebuttalContent: '**反驳**: 方案 A 存在以下问题:\n\n1. 成本过高\n2. 实施周期长',
    timestamp: Date.now()
  };

  return (
    <RebuttalCard
      rebuttal={rebuttal}
      themeMode="light"
    />
  );
}
```

### 设计决策

1. **引用样式**: 使用灰色背景 + 左侧边框 + 引号图标，清晰区分引用和反驳
2. **模型标识**: 左侧彩色边框使用反驳者的主题色
3. **Markdown 支持**: 反驳内容支持完整 Markdown 语法（加粗、斜体、列表、代码等）
4. **折叠功能**: 默认展开，用户可手动折叠以节省空间

---

## 3. DebateControls 组件

### 功能描述

辩论控制面板，提供开启辩论、停止辩论、模式选择等功能。

### 核心特性

- ✅ 「开启辩论」按钮（仅在多模型输出完成后显示）
- ✅ 辩论模式选择（顺序流/并发流）
- ✅ 最大轮次设置（1-10 轮）
- ✅ 「停止」按钮（辩论进行中显示）
- ✅ 实时进度显示（当前轮次/总轮次）
- ✅ 停止按钮立即生效（<500ms）

### API 接口

```typescript
interface DebateControlsProps {
  onStartDebate: (mode: DebateMode, maxRounds: number) => void;  // 开启辩论回调
  onStopDebate: () => void;                                       // 停止辩论回调
  isDebating?: boolean;                                           // 是否正在辩论
  currentRound?: number;                                          // 当前轮次
  maxRounds?: number;                                             // 最大轮次限制（默认 10）
  themeMode?: 'light' | 'dark';                                   // 主题模式
  className?: string;                                             // 自定义样式类
}

type DebateMode = 'sequential' | 'concurrent';
```

### 使用示例

```tsx
import { DebateControls } from './components/DebateControls';
import { useStreamState } from './stores/streamState';

function App() {
  const [isDebating, setIsDebating] = useState(false);
  const [currentRound, setCurrentRound] = useState(0);

  const handleStartDebate = async (mode: DebateMode, maxRounds: number) => {
    setIsDebating(true);
    // 调用后端 API 开启辩论
    await fetch('/api/session/xxx/debate', {
      method: 'POST',
      body: JSON.stringify({ mode, maxRounds })
    });
  };

  const handleStopDebate = async () => {
    // 调用后端 API 停止辩论
    await fetch('/api/session/xxx/stop', { method: 'POST' });
    setIsDebating(false);
  };

  return (
    <DebateControls
      onStartDebate={handleStartDebate}
      onStopDebate={handleStopDebate}
      isDebating={isDebating}
      currentRound={currentRound}
      maxRounds={10}
      themeMode="light"
    />
  );
}
```

### 设计决策

1. **显示条件**: 仅在 `systemState === 'multi_gen'` 且至少 2 个模型完成输出时显示
2. **模式选择**:
   - **顺序流**: 模型依次发言，适合深度辩论
   - **并发流**: 所有模型同时发言，适合快速收集观点
3. **停止机制**:
   - 点击停止后立即禁用按钮，显示「停止中...」
   - 后端收到停止信号后立即终止当前流（<500ms）
4. **进度显示**: 实时显示当前轮次和进度条

---

## 集成指南

### 1. 安装依赖

确保已安装以下依赖：

```bash
npm install framer-motion react-markdown zustand
```

### 2. 导入组件

```tsx
import { DebateTimeline } from './components/DebateTimeline';
import { RebuttalCard } from './components/RebuttalCard';
import { DebateControls } from './components/DebateControls';
```

### 3. 状态管理

组件依赖 `useStreamState` Store（Zustand）：

```tsx
import { useStreamState } from './stores/streamState';

// 在组件中使用
const systemState = useStreamState(state => state.systemState);
const completedModels = useStreamState(state => state.getCompletedModels());
```

### 4. 主题配置

组件依赖 `getModelInfo` 函数获取模型主题色：

```tsx
// frontend/src/config/theme.ts
export const getModelInfo = (modelId: string, themeMode: 'light' | 'dark') => {
  // 返回模型信息（名称、厂商、主题色等）
};
```

### 5. 完整集成示例

```tsx
import React, { useState, useEffect } from 'react';
import { DebateTimeline, DebateRound } from './components/DebateTimeline';
import { DebateControls, DebateMode } from './components/DebateControls';
import { useStreamState } from './stores/streamState';

function DebateView() {
  const [rounds, setRounds] = useState<DebateRound[]>([]);
  const [isDebating, setIsDebating] = useState(false);
  const [currentRound, setCurrentRound] = useState(0);
  const sessionId = useStreamState(state => state.sessionId);

  // 监听 SSE 事件更新辩论数据
  useEffect(() => {
    const eventSource = new EventSource(`/api/session/${sessionId}/stream`);

    eventSource.addEventListener('debate:round:start', (e) => {
      const data = JSON.parse(e.data);
      setCurrentRound(data.roundNumber);
    });

    eventSource.addEventListener('debate:round:end', (e) => {
      const data = JSON.parse(e.data);
      setRounds(prev => [...prev, data.round]);
    });

    return () => eventSource.close();
  }, [sessionId]);

  const handleStartDebate = async (mode: DebateMode, maxRounds: number) => {
    setIsDebating(true);
    await fetch(`/api/session/${sessionId}/debate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode, maxRounds })
    });
  };

  const handleStopDebate = async () => {
    await fetch(`/api/session/${sessionId}/stop`, { method: 'POST' });
    setIsDebating(false);
  };

  return (
    <div className="container mx-auto p-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 左侧：辩论时间轴 */}
        <div className="lg:col-span-2">
          <DebateTimeline
            rounds={rounds}
            maxVisibleRounds={3}
            themeMode="light"
          />
        </div>

        {/* 右侧：控制面板 */}
        <div>
          <DebateControls
            onStartDebate={handleStartDebate}
            onStopDebate={handleStopDebate}
            isDebating={isDebating}
            currentRound={currentRound}
            maxRounds={10}
            themeMode="light"
          />
        </div>
      </div>
    </div>
  );
}

export default DebateView;
```

---

## 性能优化

### 1. 虚拟滚动（未来优化）

当辩论轮次超过 10 轮时，建议实现虚拟滚动：

```tsx
import { useVirtualizer } from '@tanstack/react-virtual';

// 在 DebateTimeline 中使用虚拟滚动
const virtualizer = useVirtualizer({
  count: rounds.length,
  getScrollElement: () => parentRef.current,
  estimateSize: () => 200,
});
```

### 2. 内存管理

- 历史轮次折叠后，React 会自动卸载 DOM 节点
- 使用 `AnimatePresence` 确保动画完成后才卸载
- 避免在 `RebuttalCard` 中存储大量状态

### 3. 渲染优化

```tsx
// 使用 React.memo 避免不必要的重渲染
export const RebuttalCard = React.memo<RebuttalCardProps>(({ rebuttal, themeMode }) => {
  // ...
});
```

---

## 无障碍支持

### ARIA 属性

- `role="feed"` - 时间轴容器
- `role="article"` - 单条反驳卡片
- `role="toolbar"` - 控制面板
- `aria-label` - 所有交互元素
- `aria-expanded` - 折叠/展开状态
- `aria-live="polite"` - 动态状态更新

### 键盘导航

- `Tab` - 在控制按钮间切换
- `Enter` / `Space` - 激活按钮
- `Arrow Up/Down` - 在轮次间导航（未来实现）

---

## 测试建议

### 单元测试

```tsx
import { render, screen, fireEvent } from '@testing-library/react';
import { DebateControls } from './DebateControls';

test('开启辩论按钮仅在多模型完成后显示', () => {
  const { rerender } = render(
    <DebateControls
      onStartDebate={jest.fn()}
      onStopDebate={jest.fn()}
      isDebating={false}
    />
  );

  // 初始状态不显示
  expect(screen.queryByText('开启辩论')).not.toBeInTheDocument();

  // 模拟多模型完成
  // ...

  // 应该显示按钮
  expect(screen.getByText('开启辩论')).toBeInTheDocument();
});
```

### E2E 测试

```typescript
// Playwright 测试
test('辩论流程完整测试', async ({ page }) => {
  await page.goto('/debate');

  // 等待多模型输出完成
  await page.waitForSelector('[aria-label="开启辩论"]');

  // 点击开启辩论
  await page.click('[aria-label="开启辩论"]');

  // 选择顺序流模式
  await page.click('text=顺序流');

  // 设置最大轮次为 3
  await page.fill('input[type="range"]', '3');

  // 确认开启
  await page.click('text=确认开启');

  // 等待辩论开始
  await page.waitForSelector('text=辩论进行中');

  // 点击停止
  await page.click('[aria-label="停止辩论"]');

  // 验证停止成功（<500ms）
  await page.waitForSelector('text=停止中...', { timeout: 500 });
});
```

---

## 常见问题

### Q1: 为什么「开启辩论」按钮不显示？

**A**: 检查以下条件：
1. `systemState` 是否为 `'multi_gen'`
2. 至少 2 个模型已完成输出（`completedModels.length >= 2`）
3. `isDebating` 为 `false`

### Q2: 停止按钮点击后没有立即生效？

**A**: 确保后端 API `/api/session/{id}/stop` 正确实现：
- 立即终止当前流式输出
- 返回 200 状态码
- 响应时间 <500ms

### Q3: 时间轴显示不正确？

**A**: 检查 `DebateRound` 数据结构：
- `roundNumber` 必须从 1 开始递增
- `timestamp` 必须是有效的时间戳
- `rebuttals` 数组不能为空

### Q4: 深色模式样式异常？

**A**: 确保传递了正确的 `themeMode` 属性：
```tsx
<DebateTimeline themeMode="dark" />
```

---

## 未来改进

### 短期（1-2 周）

- [ ] 添加「导出辩论记录」功能（PDF/Markdown）
- [ ] 支持搜索和过滤反驳内容
- [ ] 添加「回到顶部」按钮

### 中期（1-2 月）

- [ ] 实现虚拟滚动（支持 100+ 轮辩论）
- [ ] 添加辩论统计面板（发言次数、字数等）
- [ ] 支持手动添加反驳（人类参与辩论）

### 长期（3-6 月）

- [ ] 辩论可视化图谱（显示引用关系网络）
- [ ] AI 辅助总结每轮辩论要点
- [ ] 支持多会话辩论对比

---

## 相关文档

- [Epic 3.3 任务规划](../../claude.md#epic-3-前端交互界面)
- [StreamState Store 文档](../stores/streamState.ts)
- [SSE 协议规范](../../../contracts/schemas/SSE.schema.json)
- [API 契约文档](../../../contracts/API.contract.yaml)

---

**文档维护者**: FE-UX Agent
**最后审查**: 2026-03-16
**状态**: ✅ 已完成
