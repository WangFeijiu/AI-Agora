# Epic 3.4 - 动态扩容交互 使用指南

## 快速开始

### 安装依赖

```bash
cd frontend
npm install
```

### 基础使用

#### 1. 使用完整的 ExpandFeature 组件（推荐）

```typescript
import { ExpandFeature } from './components/ExpandFeature';

function App() {
  return (
    <div className="app">
      {/* 你的其他组件 */}

      {/* 扩容功能 - 自动处理所有交互 */}
      <ExpandFeature
        themeMode="light"
        apiBaseUrl="/api"
      />
    </div>
  );
}
```

#### 2. 自定义集成

```typescript
import { useState } from 'react';
import { MagicButton, ModelSelector } from './components';
import { useExpand } from './hooks';
import { useStreamState } from './stores/streamState';
import type { SelectableModel } from './types/expansion';

function CustomExpand() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [availableModels] = useState<SelectableModel[]>([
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
      status: 'healthy',
      description: '最强大的 Claude 模型'
    }
  ]);

  const { sessionId, systemState, getAllModelStates } = useStreamState();
  const { requestExpand, isExpanding, error } = useExpand(sessionId);

  // 仅在单模型模式下显示
  const showButton = systemState === 'single_gen';

  // 获取已选择的模型 ID
  const excludedIds = getAllModelStates().map(s => s.modelId);

  const handleConfirm = async (selectedIds: string[]) => {
    const result = await requestExpand(selectedIds);

    if (result.success) {
      console.log('✅ 扩容成功！', result.addedModelIds);
      setIsModalOpen(false);
    } else {
      console.error('❌ 扩容失败:', result.error);
    }
  };

  return (
    <>
      {/* 魔法按钮 */}
      {showButton && (
        <div className="fixed bottom-6 right-6 z-30">
          <MagicButton
            onClick={() => setIsModalOpen(true)}
            disabled={isExpanding || !sessionId}
            themeMode="light"
          />
        </div>
      )}

      {/* 模型选择器 */}
      <ModelSelector
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onConfirm={handleConfirm}
        availableModels={availableModels}
        excludedModelIds={excludedIds}
        themeMode="light"
        maxSelection={10}
      />

      {/* 错误提示 */}
      {error && (
        <div className="fixed top-6 right-6 bg-red-500 text-white px-6 py-4 rounded-lg">
          {error}
        </div>
      )}
    </>
  );
}
```

## API 参考

### MagicButton

召唤多方验证的魔法按钮。

```typescript
interface MagicButtonProps {
  onClick: () => void;
  disabled?: boolean;
  className?: string;
  themeMode?: 'light' | 'dark';
}
```

**示例**:
```typescript
<MagicButton
  onClick={() => setIsModalOpen(true)}
  disabled={false}
  themeMode="light"
/>
```

---

### ModelSelector

模型选择器 Modal 弹窗。

```typescript
interface ModelSelectorProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (selectedModelIds: string[]) => void;
  availableModels: SelectableModel[];
  excludedModelIds?: string[];
  themeMode?: 'light' | 'dark';
  maxSelection?: number;
}

interface SelectableModel {
  id: string;
  name: string;
  vendor: string;
  status: 'healthy' | 'degraded' | 'unavailable';
  description?: string;
  latency?: number;
}
```

**示例**:
```typescript
<ModelSelector
  isOpen={isModalOpen}
  onClose={() => setIsModalOpen(false)}
  onConfirm={(ids) => console.log('选择了:', ids)}
  availableModels={[
    {
      id: 'gpt-4',
      name: 'GPT-4',
      vendor: 'OpenAI',
      status: 'healthy',
      description: '最强大的 GPT 模型'
    }
  ]}
  excludedModelIds={['gpt-3.5-turbo']}
  themeMode="light"
  maxSelection={10}
/>
```

---

### useExpand Hook

扩容事件触发器 Hook。

```typescript
interface UseExpandReturn {
  status: 'idle' | 'requesting' | 'confirmed' | 'error';
  isExpanding: boolean;
  error: string | null;
  requestExpand: (modelIds: string[]) => Promise<ExpandResult>;
  reset: () => void;
}

interface ExpandResult {
  success: boolean;
  addedModelIds: string[];
  error?: string;
}
```

**示例**:
```typescript
const {
  status,
  isExpanding,
  error,
  requestExpand,
  reset
} = useExpand(sessionId, '/api');

// 发送扩容请求
const result = await requestExpand(['gpt-4', 'claude-3-opus']);

if (result.success) {
  console.log('成功添加:', result.addedModelIds);
} else {
  console.error('失败:', result.error);
}

// 重置状态
reset();
```

---

### ExpandFeature

完整的扩容功能组件（包含所有交互）。

```typescript
interface ExpandFeatureProps {
  themeMode?: 'light' | 'dark';
  apiBaseUrl?: string;
}
```

**示例**:
```typescript
<ExpandFeature
  themeMode="dark"
  apiBaseUrl="https://api.example.com"
/>
```

## 类型定义

所有类型定义都在 `src/types/expansion.ts` 中：

```typescript
import type {
  ModelHealthStatus,
  ExpandStatus,
  SelectableModel,
  ExpandConfig,
  ExpandResult,
  ModelSelectorProps,
  MagicButtonProps,
  UseExpandReturn
} from './types/expansion';
```

## 状态管理

扩容功能使用 Zustand 的 `StreamState` Store：

```typescript
import { useStreamState } from './stores/streamState';

const {
  systemState,      // 系统状态
  sessionId,        // 会话 ID
  getAllModelStates // 获取所有模型状态
} = useStreamState();
```

## 后端 API 集成

### 扩容请求

**端点**: `POST /api/session/{sessionId}/expand`

**请求体**:
```json
{
  "modelIds": ["gpt-4", "claude-3-opus"],
  "timestamp": 1710584320000
}
```

**响应体**:
```json
{
  "addedModelIds": ["gpt-4", "claude-3-opus"]
}
```

### SSE 事件

扩容成功后，后端会通过 SSE 发送以下事件：

```
event: expand:confirm
data: {"addedModelIds":["gpt-4","claude-3-opus"],"timestamp":1710584320000}

event: state:change
data: {"from":"single_gen","to":"multi_gen"}

event: model:stream:start
data: {"modelId":"gpt-4"}

event: model:stream:start
data: {"modelId":"claude-3-opus"}
```

## 样式定制

### 自定义魔法按钮样式

```typescript
<MagicButton
  onClick={handleClick}
  className="custom-magic-button"
  themeMode="dark"
/>
```

```css
.custom-magic-button {
  /* 自定义样式 */
}
```

### 自定义模型选择器主题

通过 `themeMode` 属性切换深色/浅色主题：

```typescript
<ModelSelector
  themeMode="dark"
  // ... 其他 props
/>
```

## 常见问题

### Q: 如何获取可用模型列表？

A: 从后端 API 获取：

```typescript
useEffect(() => {
  fetch('/api/models/available')
    .then(res => res.json())
    .then(models => setAvailableModels(models));
}, []);
```

### Q: 如何限制最大选择数量？

A: 使用 `maxSelection` 属性：

```typescript
<ModelSelector
  maxSelection={5}
  // ... 其他 props
/>
```

### Q: 如何处理扩容失败？

A: 监听 `error` 状态并显示提示：

```typescript
const { error, reset } = useExpand(sessionId);

{error && (
  <div className="error-toast">
    {error}
    <button onClick={reset}>关闭</button>
  </div>
)}
```

### Q: 如何在扩容后触发自定义逻辑？

A: 在 `onConfirm` 回调中处理：

```typescript
const handleConfirm = async (selectedIds: string[]) => {
  const result = await requestExpand(selectedIds);

  if (result.success) {
    // 自定义逻辑
    console.log('扩容成功，执行自定义操作');
    trackEvent('expansion_success', { modelIds: result.addedModelIds });
  }
};
```

## 性能优化

### 1. 虚拟滚动（模型列表很长时）

```typescript
// TODO: 未来版本支持
import { VirtualList } from './components/VirtualList';
```

### 2. 懒加载模型 Logo

```typescript
<img
  src={model.logo}
  loading="lazy"
  alt={model.name}
/>
```

### 3. 防抖处理

```typescript
import { debounce } from 'lodash';

const debouncedExpand = debounce(requestExpand, 300);
```

## 测试

### 运行测试

```bash
npm test epic3.4.test.ts
```

### 测试覆盖

- ✅ useExpand Hook 功能测试
- ✅ 模型选择逻辑测试
- ✅ 扩容流程集成测试
- ✅ 性能测试
- ✅ 边界条件测试

## 相关文档

- [Epic 3.4 实现总结](./EPIC_3.4_SUMMARY.md)
- [API 契约文档](../contracts/api/API.contract.yaml)
- [事件类型定义](../contracts/types/EventTypes.ts)

## 支持

如有问题，请查看：
- [GitHub Issues](https://github.com/your-repo/issues)
- [文档网站](https://docs.example.com)
