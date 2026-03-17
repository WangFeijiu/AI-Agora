# Epic 3.4 快速开始指南

## 快速集成（5 分钟）

### 1. 导入组件

```tsx
import { ExpandFeature } from './components/ExpandFeature';
```

### 2. 添加到应用

```tsx
function App() {
  return (
    <div className="app">
      {/* 你的其他组件 */}

      {/* 添加扩容功能 */}
      <ExpandFeature themeMode="light" apiBaseUrl="/api" />
    </div>
  );
}
```

### 3. 完成！

魔法按钮会在单模型模式下自动显示在右下角。

---

## 自定义集成

### 场景 1: 自定义按钮位置

```tsx
import { MagicButton, ModelSelector } from './components';
import { useExpand } from './hooks';
import { useStreamState } from './stores/streamState';
import { useState } from 'react';

function CustomLayout() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const { sessionId, systemState } = useStreamState();
  const { requestExpand } = useExpand(sessionId);

  const showButton = systemState === 'single_gen';

  const availableModels = [
    { id: 'gpt-4', name: 'GPT-4', vendor: 'OpenAI', status: 'healthy' },
    { id: 'claude-3-opus', name: 'Claude 3 Opus', vendor: 'Anthropic', status: 'healthy' }
  ];

  const handleConfirm = async (selectedIds: string[]) => {
    await requestExpand(selectedIds);
  };

  return (
    <div>
      {/* 自定义位置：顶部工具栏 */}
      <div className="toolbar">
        {showButton && (
          <MagicButton onClick={() => setIsModalOpen(true)} />
        )}
      </div>

      <ModelSelector
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onConfirm={handleConfirm}
        availableModels={availableModels}
      />
    </div>
  );
}
```

---

### 场景 2: 自定义模型列表

```tsx
import { useEffect, useState } from 'react';
import { SelectableModel } from './components';

function useAvailableModels() {
  const [models, setModels] = useState<SelectableModel[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // 从后端获取模型列表
    fetch('/api/models/available')
      .then(res => res.json())
      .then(data => {
        setModels(data.models);
        setLoading(false);
      });
  }, []);

  return { models, loading };
}

function App() {
  const { models, loading } = useAvailableModels();

  if (loading) return <div>加载中...</div>;

  return (
    <ExpandFeature
      availableModels={models}  // 使用真实数据
    />
  );
}
```

---

### 场景 3: 添加扩容成功回调

```tsx
import { useExpand } from './hooks';

function CustomExpand() {
  const { requestExpand } = useExpand(sessionId);

  const handleConfirm = async (selectedIds: string[]) => {
    const result = await requestExpand(selectedIds);

    if (result.success) {
      // 自定义成功处理
      console.log('扩容成功:', result.addedModelIds);

      // 发送分析事件
      analytics.track('expand_success', {
        modelCount: result.addedModelIds.length,
        models: result.addedModelIds
      });

      // 显示自定义通知
      toast.success(`已添加 ${result.addedModelIds.length} 个模型`);
    }
  };

  return (
    <ModelSelector
      onConfirm={handleConfirm}
      // ...
    />
  );
}
```

---

## API 参考

### MagicButton Props

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| onClick | () => void | - | 点击回调 |
| disabled | boolean | false | 是否禁用 |
| className | string | '' | 自定义样式 |
| themeMode | 'light' \| 'dark' | 'light' | 主题模式 |

---

### ModelSelector Props

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| isOpen | boolean | - | 是否打开 |
| onClose | () => void | - | 关闭回调 |
| onConfirm | (ids: string[]) => void | - | 确认回调 |
| availableModels | SelectableModel[] | - | 可用模型列表 |
| excludedModelIds | string[] | [] | 排除的模型 ID |
| themeMode | 'light' \| 'dark' | 'light' | 主题模式 |
| maxSelection | number | 10 | 最大选择数量 |

---

### useExpand Hook

```typescript
const {
  status,        // 'idle' | 'requesting' | 'confirmed' | 'error'
  isExpanding,   // boolean
  error,         // string | null
  requestExpand, // (modelIds: string[]) => Promise<ExpandResult>
  reset          // () => void
} = useExpand(sessionId, apiBaseUrl);
```

---

## 常见问题

### Q1: 魔法按钮不显示？

**A**: 检查 `systemState` 是否为 `'single_gen'`

```tsx
const { systemState } = useStreamState();
console.log('当前状态:', systemState);  // 应该是 'single_gen'
```

---

### Q2: 扩容请求失败？

**A**: 检查后端 API 是否实现

```bash
# 测试 API
curl -X POST http://localhost:8000/api/session/test-id/expand \
  -H "Content-Type: application/json" \
  -d '{"modelIds": ["gpt-4"]}'
```

---

### Q3: 如何自定义模型状态？

**A**: 从后端获取实时状态

```tsx
const availableModels = [
  {
    id: 'gpt-4',
    name: 'GPT-4',
    vendor: 'OpenAI',
    status: 'healthy',  // 从健康检查 API 获取
    description: '响应时间: 1.2s'
  }
];
```

---

### Q4: 如何限制最大模型数量？

**A**: 使用 `maxSelection` 属性

```tsx
<ModelSelector
  maxSelection={5}  // 最多选择 5 个
  // ...
/>
```

---

### Q5: 如何添加模型推荐？

**A**: 扩展 `SelectableModel` 类型

```tsx
interface ExtendedModel extends SelectableModel {
  recommended?: boolean;
}

// 在 ModelSelector 中高亮推荐模型
{model.recommended && (
  <span className="badge">推荐</span>
)}
```

---

## 样式自定义

### 修改魔法按钮颜色

```tsx
<MagicButton
  className="from-pink-500 to-orange-500"  // 自定义渐变色
  onClick={handleClick}
/>
```

---

### 修改 Modal 大小

```tsx
// 在 ModelSelector.tsx 中修改
<div className="max-w-4xl">  {/* 改为 max-w-4xl */}
  {/* Modal 内容 */}
</div>
```

---

### 自定义动画

```tsx
// 使用 Framer Motion
import { motion } from 'framer-motion';

<motion.div
  initial={{ opacity: 0, y: 20 }}
  animate={{ opacity: 1, y: 0 }}
  transition={{ duration: 0.5 }}
>
  <MagicButton onClick={handleClick} />
</motion.div>
```

---

## 调试技巧

### 1. 查看扩容状态

```tsx
const { status, error } = useExpand(sessionId);

useEffect(() => {
  console.log('扩容状态:', status);
  console.log('错误信息:', error);
}, [status, error]);
```

---

### 2. 监听 SSE 事件

```tsx
const { handleSSEMessage } = useStreamState();

// 在 SSE 连接中
eventSource.onmessage = (event) => {
  const payload = JSON.parse(event.data);
  console.log('SSE 事件:', payload);
  handleSSEMessage(payload);
};
```

---

### 3. 查看模型状态

```tsx
const { getAllModelStates } = useStreamState();

useEffect(() => {
  const states = getAllModelStates();
  console.log('所有模型状态:', states);
}, [getAllModelStates]);
```

---

## 性能优化

### 1. 懒加载模型列表

```tsx
const [models, setModels] = useState<SelectableModel[]>([]);

useEffect(() => {
  if (isModalOpen) {
    // 仅在打开 Modal 时加载
    fetchModels().then(setModels);
  }
}, [isModalOpen]);
```

---

### 2. 防抖处理

```tsx
import { useMemo } from 'react';
import { debounce } from 'lodash';

const debouncedExpand = useMemo(
  () => debounce(requestExpand, 500),
  [requestExpand]
);
```

---

### 3. 虚拟滚动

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

---

## 下一步

1. **集成到主应用**: 将 `ExpandFeature` 添加到 `App.tsx`
2. **实现后端 API**: 创建 `/api/session/{id}/expand` 端点
3. **添加测试**: 编写单元测试和 E2E 测试
4. **优化体验**: 添加加载动画、错误重试等

---

## 需要帮助？

查看完整文档: `EXPANSION_UI.md`

查看实现总结: `EPIC_3.4_SUMMARY.md`
