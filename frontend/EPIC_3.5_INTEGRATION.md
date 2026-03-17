# Epic 3.5 集成指南

## 🎯 快速集成（5 分钟）

### 1. 安装依赖

```bash
cd frontend

# 如果还没安装这些依赖
npm install jspdf
```

### 2. 导入组件

```tsx
import { AnalysisDrawer } from './components';
import type { AnalysisReport } from './types/analysis';
```

### 3. 添加状态

```tsx
const [isAnalysisOpen, setIsAnalysisOpen] = useState(false);
const [analysisReport, setAnalysisReport] = useState<AnalysisReport | null>(null);
```

### 4. 使用组件

```tsx
<AnalysisDrawer
  isOpen={isAnalysisOpen}
  onClose={() => setIsAnalysisOpen(false)}
  report={analysisReport}
  themeMode="light"
/>
```

## 🔗 与现有系统集成

### 与 Epic 3.1 集成（模型矩阵布局）

在 `GridLayout.tsx` 中添加分析按钮：

```tsx
import { AnalysisDrawer } from './AnalysisDrawer';

export const GridLayout: React.FC = () => {
  const [isAnalysisOpen, setIsAnalysisOpen] = useState(false);
  const [report, setReport] = useState<AnalysisReport | null>(null);

  return (
    <div>
      {/* 现有的模型卡片网格 */}
      <div className="grid">
        {/* ... */}
      </div>

      {/* 添加分析按钮 */}
      <button
        onClick={() => setIsAnalysisOpen(true)}
        className="fixed bottom-6 right-6 px-6 py-3 bg-blue-500 text-white rounded-full shadow-lg"
      >
        📊 查看分析报告
      </button>

      {/* 分析抽屉 */}
      <AnalysisDrawer
        isOpen={isAnalysisOpen}
        onClose={() => setIsAnalysisOpen(false)}
        report={report}
      />
    </div>
  );
};
```

### 与 Epic 3.3 集成（辩论时间轴）

在辩论结束后自动打开分析面板：

```tsx
import { AnalysisDrawer } from './AnalysisDrawer';

export const DebateTimeline: React.FC = () => {
  const [isAnalysisOpen, setIsAnalysisOpen] = useState(false);
  const [report, setReport] = useState<AnalysisReport | null>(null);

  const handleDebateComplete = async (sessionId: string) => {
    // 获取汇总报告
    const response = await fetch(`/api/session/${sessionId}/summary`);
    const data = await response.json();

    setReport(data);
    setIsAnalysisOpen(true);
  };

  return (
    <div>
      {/* 现有的辩论时间轴 */}
      <div className="debate-timeline">
        {/* ... */}
      </div>

      {/* 分析抽屉 */}
      <AnalysisDrawer
        isOpen={isAnalysisOpen}
        onClose={() => setIsAnalysisOpen(false)}
        report={report}
      />
    </div>
  );
};
```

### 与 Epic 3.4 集成（动态扩容）

扩容后更新分析报告：

```tsx
import { AnalysisDrawer } from './AnalysisDrawer';
import { useExpand } from '../hooks/useExpand';

export const ExpandFeature: React.FC = () => {
  const { expandModels } = useExpand();
  const [isAnalysisOpen, setIsAnalysisOpen] = useState(false);
  const [report, setReport] = useState<AnalysisReport | null>(null);

  const handleExpandComplete = async (sessionId: string) => {
    // 扩容完成后重新获取报告
    const response = await fetch(`/api/session/${sessionId}/summary`);
    const data = await response.json();

    setReport(data);
    // 可选：自动打开分析面板
    // setIsAnalysisOpen(true);
  };

  return (
    <div>
      {/* 现有的扩容功能 */}
      <MagicButton onClick={handleExpand} />

      {/* 分析抽屉 */}
      <AnalysisDrawer
        isOpen={isAnalysisOpen}
        onClose={() => setIsAnalysisOpen(false)}
        report={report}
      />
    </div>
  );
};
```

## 🎨 主题集成

### 使用全局主题

```tsx
import { useTheme } from '../hooks/useTheme'; // 假设有全局主题 hook

export const App: React.FC = () => {
  const { theme } = useTheme();
  const [isAnalysisOpen, setIsAnalysisOpen] = useState(false);
  const [report, setReport] = useState<AnalysisReport | null>(null);

  return (
    <div>
      {/* 应用内容 */}

      <AnalysisDrawer
        isOpen={isAnalysisOpen}
        onClose={() => setIsAnalysisOpen(false)}
        report={report}
        themeMode={theme} // 使用全局主题
      />
    </div>
  );
};
```

## 📡 后端 API 集成

### 获取分析报告

```tsx
const fetchAnalysisReport = async (sessionId: string): Promise<AnalysisReport> => {
  const response = await fetch(`/api/session/${sessionId}/summary`);

  if (!response.ok) {
    throw new Error('Failed to fetch analysis report');
  }

  const data = await response.json();

  // 验证数据结构
  if (!data.sessionId || !data.timestamp || !data.question) {
    throw new Error('Invalid report data structure');
  }

  return data;
};

// 使用
try {
  const report = await fetchAnalysisReport('session-123');
  setReport(report);
  setIsAnalysisOpen(true);
} catch (error) {
  console.error('Failed to load report:', error);
  // 显示错误提示
}
```

### SSE 实时更新

如果报告是流式生成的：

```tsx
const subscribeToReportUpdates = (sessionId: string) => {
  const eventSource = new EventSource(`/api/session/${sessionId}/summary/stream`);

  eventSource.addEventListener('summary:chunk', (event) => {
    const data = JSON.parse(event.data);

    // 增量更新报告
    setReport(prevReport => ({
      ...prevReport,
      ...data
    }));
  });

  eventSource.addEventListener('summary:complete', (event) => {
    const finalReport = JSON.parse(event.data);
    setReport(finalReport);
    eventSource.close();
  });

  return () => eventSource.close();
};
```

## 🔄 状态管理集成

### 使用 Zustand

```tsx
// stores/analysisStore.ts
import { create } from 'zustand';
import type { AnalysisReport } from '../types/analysis';

interface AnalysisState {
  isOpen: boolean;
  report: AnalysisReport | null;
  openAnalysis: (report: AnalysisReport) => void;
  closeAnalysis: () => void;
}

export const useAnalysisStore = create<AnalysisState>((set) => ({
  isOpen: false,
  report: null,
  openAnalysis: (report) => set({ isOpen: true, report }),
  closeAnalysis: () => set({ isOpen: false })
}));

// 使用
import { useAnalysisStore } from '../stores/analysisStore';

export const App: React.FC = () => {
  const { isOpen, report, closeAnalysis } = useAnalysisStore();

  return (
    <AnalysisDrawer
      isOpen={isOpen}
      onClose={closeAnalysis}
      report={report}
    />
  );
};
```

### 使用 Context

```tsx
// contexts/AnalysisContext.tsx
import React, { createContext, useContext, useState } from 'react';
import type { AnalysisReport } from '../types/analysis';

interface AnalysisContextType {
  isOpen: boolean;
  report: AnalysisReport | null;
  openAnalysis: (report: AnalysisReport) => void;
  closeAnalysis: () => void;
}

const AnalysisContext = createContext<AnalysisContextType | undefined>(undefined);

export const AnalysisProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [report, setReport] = useState<AnalysisReport | null>(null);

  const openAnalysis = (report: AnalysisReport) => {
    setReport(report);
    setIsOpen(true);
  };

  const closeAnalysis = () => {
    setIsOpen(false);
  };

  return (
    <AnalysisContext.Provider value={{ isOpen, report, openAnalysis, closeAnalysis }}>
      {children}
    </AnalysisContext.Provider>
  );
};

export const useAnalysis = () => {
  const context = useContext(AnalysisContext);
  if (!context) {
    throw new Error('useAnalysis must be used within AnalysisProvider');
  }
  return context;
};

// 使用
import { AnalysisProvider, useAnalysis } from './contexts/AnalysisContext';

export const App: React.FC = () => {
  return (
    <AnalysisProvider>
      <MainContent />
      <AnalysisDrawerWrapper />
    </AnalysisProvider>
  );
};

const AnalysisDrawerWrapper: React.FC = () => {
  const { isOpen, report, closeAnalysis } = useAnalysis();

  return (
    <AnalysisDrawer
      isOpen={isOpen}
      onClose={closeAnalysis}
      report={report}
    />
  );
};
```

## 🎬 动画优化

### 减少动画延迟

```tsx
<AnalysisDrawer
  isOpen={isOpen}
  onClose={onClose}
  report={report}
  // 自定义动画配置
  animationConfig={{
    type: 'spring',
    damping: 40,  // 增加阻尼，减少弹跳
    stiffness: 400 // 增加刚度，加快动画
  }}
/>
```

### 禁用动画（性能优化）

```tsx
// 在低性能设备上禁用动画
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

<AnalysisDrawer
  isOpen={isOpen}
  onClose={onClose}
  report={report}
  disableAnimation={prefersReducedMotion}
/>
```

## 🐛 错误处理

### 错误边界

```tsx
import { ErrorBoundary } from 'react-error-boundary';

const AnalysisErrorFallback: React.FC<{ error: Error }> = ({ error }) => (
  <div className="p-6 text-center">
    <h2 className="text-xl font-semibold text-red-600 mb-2">
      分析报告加载失败
    </h2>
    <p className="text-gray-600 mb-4">{error.message}</p>
    <button
      onClick={() => window.location.reload()}
      className="px-4 py-2 bg-blue-500 text-white rounded"
    >
      重新加载
    </button>
  </div>
);

export const App: React.FC = () => (
  <ErrorBoundary FallbackComponent={AnalysisErrorFallback}>
    <AnalysisDrawer
      isOpen={isOpen}
      onClose={onClose}
      report={report}
    />
  </ErrorBoundary>
);
```

## 📊 性能监控

### 添加性能追踪

```tsx
import { useEffect } from 'react';

export const App: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (isOpen) {
      const startTime = performance.now();

      return () => {
        const endTime = performance.now();
        const duration = endTime - startTime;

        // 记录打开时长
        console.log(`Analysis drawer open duration: ${duration}ms`);

        // 发送到分析服务
        // analytics.track('analysis_drawer_duration', { duration });
      };
    }
  }, [isOpen]);

  return (
    <AnalysisDrawer
      isOpen={isOpen}
      onClose={() => setIsOpen(false)}
      report={report}
    />
  );
};
```

## ✅ 集成检查清单

- [ ] 安装所有必需依赖（jspdf）
- [ ] 导入组件和类型
- [ ] 添加状态管理
- [ ] 集成到现有页面
- [ ] 连接后端 API
- [ ] 添加错误处理
- [ ] 测试主题切换
- [ ] 测试导出功能
- [ ] 测试响应式布局
- [ ] 性能测试（大型报告）

## 🎓 最佳实践

1. **懒加载**: 使用 `React.lazy` 延迟加载组件
2. **数据验证**: 使用前验证报告数据结构
3. **错误边界**: 包裹在 ErrorBoundary 中
4. **性能监控**: 追踪打开/关闭时长
5. **用户反馈**: 加载状态、错误提示
6. **无障碍**: 添加 ARIA 标签
7. **测试覆盖**: 单元测试 + 集成测试

## 📚 相关资源

- [完整文档](./EPIC_3.5_README.md)
- [快速参考](./EPIC_3.5_QUICKREF.md)
- [示例代码](../src/components/AnalysisPanel.example.tsx)
- [类型定义](../src/types/analysis.ts)

---

**集成指南** | Epic 3.5 | 2026-03-16