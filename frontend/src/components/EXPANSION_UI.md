# Epic 3.4 - 动态扩容交互 UI 文档

## 概述

本文档描述了 Epic 3.4（动态扩容交互）的前端实现，包括三个核心模块：

1. **MagicButton** - 魔法按钮组件
2. **ModelSelector** - 模型选择器组件
3. **useExpand** - 扩容事件触发器 Hook

## 架构设计

### 数据流

```
用户点击 MagicButton
  ↓
打开 ModelSelector Modal
  ↓
用户选择模型并确认
  ↓
useExpand.requestExpand(modelIds)
  ↓
发送 POST /api/session/{id}/expand
  ↓
后端返回 EXPAND_CONFIRM
  ↓
StreamState 更新（single_gen → multi_gen）
  ↓
GridLayout 触发动画（1列 → N列）
  ↓
新模型卡片平滑加入
```

### 状态管理

- **系统状态**: 由 `streamState.ts` 管理
- **扩容状态**: 由 `useExpand` Hook 管理
- **UI 状态**: 由各组件内部 useState 管理

## 组件详解

### 1. MagicButton

**文件**: `frontend/src/components/MagicButton.tsx`

**功能**:
- 显示渐变色按钮，带有魔法图标
- 仅在单模型模式下显示
- 带有脉冲动画效果
- 支持禁用状态

**Props**:

```typescript
interface MagicButtonProps {
  onClick: () => void;          // 点击回调
  disabled?: boolean;           // 是否禁用
  className?: string;           // 自定义样式
  themeMode?: 'light' | 'dark'; // 主题模式
}
```

**使用示例**:

```tsx
import { MagicButton } from './components/MagicButton';

function App() {
  const { systemState } = useStreamState();
  const [isModalOpen, setIsModalOpen] = useState(false);

  // 仅在单模型模式下显示
  const showMagicButton = systemState === 'single_gen';

  return (
    <div>
      {showMagicButton && (
        <MagicButton
          onClick={() => setIsModalOpen(true)}
          themeMode="light"
        />
      )}
    </div>
  );
}
```

**样式特性**:
- 渐变背景：`from-purple-500 to-blue-500`
- Hover 效果：阴影增强 + 颜色加深
- 脉冲动画：右上角红点
- 响应式设计：支持深色/浅色模式

---

### 2. ModelSelector

**文件**: `frontend/src/components/ModelSelector.tsx`

**功能**:
- Modal 弹窗形式
- 显示所有可用模型列表
- 排除已选择的模型
- 支持多选（Checkbox）
- 显示模型健康状态（健康/降级/不可用）
- 限制最大选择数量（默认 10）

**Props**:

```typescript
interface ModelSelectorProps {
  isOpen: boolean;                          // 是否打开
  onClose: () => void;                      // 关闭回调
  onConfirm: (selectedModelIds: string[]) => void; // 确认回调
  availableModels: SelectableModel[];       // 可用模型列表
  excludedModelIds?: string[];              // 排除的模型 ID
  themeMode?: 'light' | 'dark';             // 主题模式
  maxSelection?: number;                    // 最大选择数量
}

interface SelectableModel {
  id: string;
  name: string;
  vendor: string;
  status: 'healthy' | 'degraded' | 'unavailable';
  description?: string;
}
```

**使用示例**:

```tsx
import { ModelSelector } from './components/ModelSelector';
import { useExpand } from './hooks/useExpand';

function App() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const { sessionId, getAllModelStates } = useStreamState();
  const { requestExpand } = useExpand(sessionId);

  const availableModels: SelectableModel[] = [
    {
      id: 'gpt-4',
      name: 'GPT-4',
      vendor: 'OpenAI',
      status: 'healthy',
      description: '最强大的 GPT 模型'
    },
    {
      id: 'claude-3-opus',
      name: 'Claude 3 Opus',
      vendor: 'Anthropic',
      status: 'healthy'
    },
    {
      id: 'gemini-pro',
      name: 'Gemini Pro',
      vendor: 'Google',
      status: 'degraded',
      description: '当前响应较慢'
    }
  ];

  // 获取已选择的模型 ID
  const excludedModelIds = getAllModelStates().map(s => s.modelId);

  const handleConfirm = async (selectedIds: string[]) => {
    const result = await requestExpand(selectedIds);
    if (result.success) {
      console.log('扩容成功:', result.addedModelIds);
    }
  };

  return (
    <ModelSelector
      isOpen={isModalOpen}
      onClose={() => setIsModalOpen(false)}
      onConfirm={handleConfirm}
      availableModels={availableModels}
      excludedModelIds={excludedModelIds}
      maxSelection={10}
    />
  );
}
```

**交互流程**:
1. 用户打开 Modal
2. 浏览可用模型列表
3. 勾选想要添加的模型（最多 10 个）
4. 点击「确认选择」按钮
5. 触发 `onConfirm` 回调
6. Modal 关闭

**状态指示器**:
- **健康** (绿色): 模型正常可用
- **降级** (黄色): 模型可用但性能下降
- **不可用** (红色): 模型暂时不可用（禁用选择）

---

### 3. useExpand Hook

**文件**: `frontend/src/hooks/useExpand.ts`

**功能**:
- 发送 EXPAND_REQUEST 到后端
- 管理扩容状态（idle / requesting / confirmed / error）
- 自动更新系统状态（single_gen → multi_gen）
- 错误处理与重试

**API**:

```typescript
interface UseExpandReturn {
  // 状态
  status: ExpandStatus;           // 当前状态
  isExpanding: boolean;           // 是否正在扩容
  error: string | null;           // 错误信息

  // 方法
  requestExpand: (modelIds: string[]) => Promise<ExpandResult>;
  reset: () => void;              // 重置状态
}

type ExpandStatus = 'idle' | 'requesting' | 'confirmed' | 'error';

interface ExpandResult {
  success: boolean;
  addedModelIds: string[];
  error?: string;
}
```

**使用示例**:

```tsx
import { useExpand } from './hooks/useExpand';
import { useStreamState } from './stores/streamState';

function ExpandControl() {
  const { sessionId } = useStreamState();
  const { status, isExpanding, error, requestExpand, reset } = useExpand(
    sessionId,
    '/api' // API 基础路径
  );

  const handleExpand = async () => {
    const result = await requestExpand(['gpt-4', 'claude-3-opus']);

    if (result.success) {
      console.log('扩容成功，已添加:', result.addedModelIds);
    } else {
      console.error('扩容失败:', result.error);
    }
  };

  return (
    <div>
      <button onClick={handleExpand} disabled={isExpanding}>
        {isExpanding ? '扩容中...' : '扩容'}
      </button>

      {error && <div className="error">{error}</div>}

      {status === 'confirmed' && (
        <div className="success">扩容成功！</div>
      )}
    </div>
  );
}
```

**HTTP 请求格式**:

```http
POST /api/session/{sessionId}/expand
Content-Type: application/json

{
  "modelIds": ["gpt-4", "claude-3-opus"],
  "timestamp": 1710584320000
}
```

**响应格式**:

```json
{
  "success": true,
  "addedModelIds": ["gpt-4", "claude-3-opus"],
  "sessionId": "uuid-v4"
}
```

---

## 集成示例

### 完整扩容流程

```tsx
import React, { useState } from 'react';
import { MagicButton } from './components/MagicButton';
import { ModelSelector, SelectableModel } from './components/ModelSelector';
import { useExpand } from './hooks/useExpand';
import { useStreamState } from './stores/streamState';

function ExpandFeature() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const { sessionId, systemState, getAllModelStates } = useStreamState();
  const { requestExpand, isExpanding, error } = useExpand(sessionId);

  // 仅在单模型模式下显示魔法按钮
  const showMagicButton = systemState === 'single_gen';

  // 模拟可用模型列表（实际应从后端获取）
  const availableModels: SelectableModel[] = [
    { id: 'gpt-4', name: 'GPT-4', vendor: 'OpenAI', status: 'healthy' },
    { id: 'claude-3-opus', name: 'Claude 3 Opus', vendor: 'Anthropic', status: 'healthy' },
    { id: 'gemini-pro', name: 'Gemini Pro', vendor: 'Google', status: 'degraded' },
    { id: 'llama-3', name: 'Llama 3', vendor: 'Meta', status: 'healthy' },
  ];

  // 排除已选择的模型
  const excludedModelIds = getAllModelStates().map(s => s.modelId);

  const handleConfirm = async (selectedIds: string[]) => {
    const result = await requestExpand(selectedIds);

    if (result.success) {
      console.log('✅ 扩容成功，已添加模型:', result.addedModelIds);
      // 布局会自动切换（由 GridLayout 监听 systemState 变化）
    } else {
      console.error('❌ 扩容失败:', result.error);
    }
  };

  return (
    <div>
      {/* 魔法按钮 */}
      {showMagicButton && (
        <MagicButton
          onClick={() => setIsModalOpen(true)}
          disabled={isExpanding}
        />
      )}

      {/* 模型选择器 */}
      <ModelSelector
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onConfirm={handleConfirm}
        availableModels={availableModels}
        excludedModelIds={excludedModelIds}
        maxSelection={10}
      />

      {/* 错误提示 */}
      {error && (
        <div className="error-toast">
          扩容失败: {error}
        </div>
      )}
    </div>
  );
}

export default ExpandFeature;
```

---

## 动画效果

### 布局切换动画

扩容触发后，`GridLayout` 组件会自动检测 `systemState` 变化，从单列布局切换到多列布局：

```tsx
// GridLayout.tsx 中的动画逻辑
import { motion } from 'framer-motion';

const layoutVariants = {
  single: { gridTemplateColumns: '1fr' },
  multi: { gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))' }
};

<motion.div
  className="grid gap-4"
  variants={layoutVariants}
  animate={systemState === 'single_gen' ? 'single' : 'multi'}
  transition={{ duration: 0.5, ease: 'easeInOut' }}
>
  {/* ModelCard 列表 */}
</motion.div>
```

### 新卡片加入动画

新模型卡片会以淡入 + 缩放的方式平滑加入：

```tsx
<motion.div
  initial={{ opacity: 0, scale: 0.9 }}
  animate={{ opacity: 1, scale: 1 }}
  transition={{ duration: 0.3 }}
>
  <ModelCard output={output} />
</motion.div>
```

---

## 关键约束

### 1. 扩容不中断原模型流

- 扩容请求发送时，原模型的流式输出不会被中断
- 后端会在新的 SSE 通道中推送新模型的输出
- 前端通过 `modelId` 区分不同模型的流

### 2. 单模型模式下才显示魔法按钮

```tsx
const showMagicButton = systemState === 'single_gen';
```

### 3. 最多扩容到 10 个模型

```tsx
<ModelSelector maxSelection={10} />
```

### 4. 排除已选择的模型

```tsx
const excludedModelIds = getAllModelStates().map(s => s.modelId);
```

---

## 错误处理

### 常见错误场景

1. **会话 ID 不存在**
   - 错误信息: "会话 ID 不存在"
   - 处理: 提示用户重新开始会话

2. **未选择任何模型**
   - 错误信息: "未选择任何模型"
   - 处理: 禁用确认按钮

3. **后端 API 调用失败**
   - 错误信息: "扩容请求失败: 500"
   - 处理: 显示错误提示，允许重试

4. **网络超时**
   - 错误信息: "网络请求超时"
   - 处理: 显示重试按钮

### 错误提示 UI

```tsx
{error && (
  <div className="fixed bottom-4 right-4 bg-red-500 text-white px-4 py-3 rounded-lg shadow-lg">
    <div className="flex items-center gap-2">
      <svg className="w-5 h-5" /* ... */ />
      <span>{error}</span>
    </div>
  </div>
)}
```

---

## 测试建议

### 单元测试

```typescript
// MagicButton.test.tsx
describe('MagicButton', () => {
  it('should render with correct text', () => {
    render(<MagicButton onClick={() => {}} />);
    expect(screen.getByText('召唤多方验证')).toBeInTheDocument();
  });

  it('should call onClick when clicked', () => {
    const onClick = jest.fn();
    render(<MagicButton onClick={onClick} />);
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('should be disabled when disabled prop is true', () => {
    render(<MagicButton onClick={() => {}} disabled />);
    expect(screen.getByRole('button')).toBeDisabled();
  });
});
```

### 集成测试

```typescript
// useExpand.test.ts
describe('useExpand', () => {
  it('should send expand request successfully', async () => {
    const { result } = renderHook(() => useExpand('session-123'));

    const expandResult = await result.current.requestExpand(['gpt-4']);

    expect(expandResult.success).toBe(true);
    expect(expandResult.addedModelIds).toEqual(['gpt-4']);
  });

  it('should handle error when session ID is null', async () => {
    const { result } = renderHook(() => useExpand(null));

    const expandResult = await result.current.requestExpand(['gpt-4']);

    expect(expandResult.success).toBe(false);
    expect(expandResult.error).toBe('会话 ID 不存在');
  });
});
```

---

## 性能优化

### 1. 防抖处理

避免用户快速点击导致多次请求：

```tsx
const debouncedExpand = useMemo(
  () => debounce(requestExpand, 500),
  [requestExpand]
);
```

### 2. 虚拟滚动

当可用模型列表超过 20 个时，使用虚拟滚动：

```tsx
import { FixedSizeList } from 'react-window';

<FixedSizeList
  height={400}
  itemCount={availableModels.length}
  itemSize={80}
>
  {({ index, style }) => (
    <div style={style}>
      <ModelItem model={availableModels[index]} />
    </div>
  )}
</FixedSizeList>
```

### 3. 懒加载模型列表

仅在打开 Modal 时才加载模型列表：

```tsx
useEffect(() => {
  if (isOpen) {
    fetchAvailableModels();
  }
}, [isOpen]);
```

---

## 未来扩展

### 1. 模型推荐

根据当前问题类型，推荐最适合的模型：

```tsx
<ModelSelector
  availableModels={availableModels}
  recommendedModelIds={['gpt-4', 'claude-3-opus']}
/>
```

### 2. 批量操作

支持「全选」「反选」「清空」：

```tsx
<div className="flex gap-2">
  <button onClick={selectAll}>全选</button>
  <button onClick={invertSelection}>反选</button>
  <button onClick={clearSelection}>清空</button>
</div>
```

### 3. 模型分组

按厂商或能力分组显示：

```tsx
<ModelSelector
  availableModels={availableModels}
  groupBy="vendor" // 'vendor' | 'capability'
/>
```

---

## 总结

Epic 3.4 实现了完整的动态扩容交互流程：

1. **MagicButton** - 提供直观的扩容入口
2. **ModelSelector** - 提供友好的模型选择界面
3. **useExpand** - 处理扩容逻辑与状态管理

这三个模块协同工作，确保用户可以在单模型生成过程中，无缝地扩容到多模型并发生成，且不会中断原有的流式输出。

**关键特性**:
- ✅ 平滑动画过渡
- ✅ 不中断原模型流
- ✅ 支持最多 10 个模型
- ✅ 显示模型健康状态
- ✅ 完善的错误处理
- ✅ 响应式设计
- ✅ 深色/浅色模式支持
