# Epic 3.5 快速参考

## 🚀 一分钟上手

### 基础使用

```tsx
import { AnalysisDrawer } from './components';

const [isOpen, setIsOpen] = useState(false);
const [report, setReport] = useState(null);

<AnalysisDrawer
  isOpen={isOpen}
  onClose={() => setIsOpen(false)}
  report={report}
/>
```

## 📦 组件清单

| 组件 | 文件 | 用途 |
|------|------|------|
| `AnalysisDrawer` | `AnalysisDrawer.tsx` | 抽屉式面板容器 |
| `AnalysisReport` | `AnalysisReport.tsx` | 报告内容渲染 |
| `ExportButton` | `ExportButton.tsx` | 导出功能按钮 |

## 🎨 颜色标记

| 类型 | 颜色 | 边框 |
|------|------|------|
| 共识点 | 绿色 | `border-green-500` |
| 冲突点 | 红色 | `border-red-500` |
| 风险提示 | 黄色 | `border-yellow-500` |
| 推荐方案 | 蓝色 | `border-blue-500` |

## ⌨️ 快捷键

| 按键 | 功能 |
|------|------|
| `ESC` | 关闭抽屉（全屏模式下先退出全屏） |

## 🎯 核心 Props

### AnalysisDrawer

```typescript
interface AnalysisDrawerProps {
  isOpen: boolean;           // 是否打开
  onClose: () => void;       // 关闭回调
  report: AnalysisReport | null;  // 报告数据
  themeMode?: 'light' | 'dark';   // 主题模式
}
```

### ExportButton

```typescript
interface ExportButtonProps {
  report: AnalysisReport;    // 报告数据
  format: 'pdf' | 'markdown' | 'clipboard';  // 导出格式
  onExportStart?: () => void;
  onExportComplete?: () => void;
  onExportError?: (error: Error) => void;
}
```

## 📊 数据结构

```typescript
interface AnalysisReport {
  sessionId: string;
  timestamp: number;
  question: string;
  models: string[];
  consensus: ConsensusPoint[];      // 共识点
  conflicts: ConflictPoint[];       // 冲突点
  risks: RiskWarning[];             // 风险
  recommendations: Recommendation[]; // 推荐
  rawMarkdown: string;
}
```

## 🔧 常见用法

### 1. 从后端获取报告

```tsx
const fetchReport = async (sessionId: string) => {
  const res = await fetch(`/api/session/${sessionId}/summary`);
  const data = await res.json();
  setReport(data);
  setIsDrawerOpen(true);
};
```

### 2. 导出功能

```tsx
// PDF
<ExportButton report={report} format="pdf" />

// Markdown
<ExportButton report={report} format="markdown" />

// 剪贴板
<ExportButton report={report} format="clipboard" />
```

### 3. 主题切换

```tsx
const [theme, setTheme] = useState<'light' | 'dark'>('light');

<AnalysisDrawer
  isOpen={isOpen}
  onClose={onClose}
  report={report}
  themeMode={theme}
/>
```

## 🎬 动画参数

```typescript
// 抽屉滑出
transition={{
  type: 'spring',
  damping: 30,
  stiffness: 300
}}

// 遮罩淡入
transition={{ duration: 0.2 }}
```

## 📏 尺寸约束

| 属性 | 值 |
|------|-----|
| 默认宽度 | 600px |
| 最小宽度 | 400px |
| 最大宽度 | 90vw |
| 全屏宽度 | 100vw |

## 🐛 常见问题

### Q: PDF 导出中文乱码？
A: jsPDF 默认不支持中文，需要额外配置字体。当前实现使用 helvetica，适合英文。中文支持需要引入中文字体文件。

### Q: 拖拽不流畅？
A: 检查是否有其他元素阻止了鼠标事件。确保 `pointer-events` 设置正确。

### Q: 动画卡顿？
A: 检查是否有大量 DOM 节点。考虑使用虚拟滚动优化长列表。

## 📚 相关文档

- [完整文档](./EPIC_3.5_README.md)
- [示例代码](../src/components/AnalysisPanel.example.tsx)
- [类型定义](../src/types/analysis.ts)

---

**快速参考** | Epic 3.5 | 2026-03-16