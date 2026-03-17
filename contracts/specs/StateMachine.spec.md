# 系统状态机规范

## 状态定义

| 状态 | 值 | 描述 | 可进入条件 |
|------|------|------|------------|
| IDLE | `idle` | 初始状态，等待用户输入 | 系统启动 / 错误重置 |
| SINGLE_GENERATING | `single_gen` | 单模型生成中 | 用户提问 + 单模型选择 |
| MULTI_GENERATING | `multi_gen` | 多模型并发生成中 | 用户提问 + 多模型选择 / 从单模型扩容 |
| DEBATING | `debating` | 辩论阶段 | 多模型输出完成 + 用户触发辩论 |
| SUMMARIZING | `summarizing` | Meta-Model 汇总中 | 辩论完成 / 用户中断辩论 |
| COMPLETED | `completed` | 流程结束 | 汇总完成 / 单模型完成无后续 |
| ERROR | `error` | 错误状态 | 任意状态遇到不可恢复错误 |

---

## 状态转换规则

### 1. 从 IDLE 出发

```
IDLE → SINGLE_GENERATING
触发条件: 用户提问 + 选择单个模型
触发事件: USER_SUBMIT_QUESTION { mode: "single", modelId: string }
验证规则: modelId 必须在可用模型列表中
```

```
IDLE → MULTI_GENERATING
触发条件: 用户提问 + 选择多个模型
触发事件: USER_SUBMIT_QUESTION { mode: "multi", modelIds: string[] }
验证规则: modelIds.length >= 2 且所有模型可用
```

---

### 2. 从 SINGLE_GENERATING 出发

```
SINGLE_GENERATING → MULTI_GENERATING
触发条件: 用户点击「扩容」按钮
触发事件: EXPAND_REQUEST { modelIds: string[] }
验证规则:
  - 原模型流式输出未结束，新增模型自动带入上下文
  - 新增模型数量 >= 1
```

```
SINGLE_GENERATING → COMPLETED
触发条件: 模型输出完成 + 用户无后续操作
触发事件: MODEL_STREAM_END { modelId: string, isComplete: true }
验证规则: 用户 30 秒内无操作自动进入 COMPLETED
```

---

### 3. 从 MULTI_GENERATING 出发

```
MULTI_GENERATING → DEBATING
触发条件: 所有模型输出完成 + 用户点击「开启辩论」
触发事件: DEBATE_TRIGGER { mode: "sequential" | "concurrent" }
验证规则:
  - 至少 2 个模型已完成首轮输出
  - 必须人工触发，不可自动进入
```

```
MULTI_GENERATING → COMPLETED
触发条件: 所有模型输出完成 + 用户选择直接结束
触发事件: USER_FINISH_SESSION
验证规则: 无
```

---

### 4. 从 DEBATING 出发

```
DEBATING → SUMMARIZING
触发条件: 辩论轮次结束 OR 用户点击「停止」
触发事件:
  - DEBATE_ROUND_END { roundNumber: number, isComplete: true }
  - USER_INTERRUPT
验证规则: 至少完成 1 轮辩论
```

---

### 5. 从 SUMMARIZING 出发

```
SUMMARIZING → COMPLETED
触发条件: Meta-Model 汇总完成
触发事件: SUMMARY_COMPLETE { reportId: string }
验证规则: 汇总报告必须包含四个部分（共识点、冲突点、风险提示、推荐方案）
```

---

### 6. 错误处理

```
任意状态 → ERROR
触发条件:
  - 模型 API 调用失败超过重试次数
  - 网络中断超过 60 秒
  - 系统内部错误
触发事件: SYSTEM_ERROR { code: string, message: string }
```

```
ERROR → IDLE
触发条件: 用户点击「重置」或「重新开始」
触发事件: USER_RESET
验证规则: 清空当前会话所有状态
```

---

## 禁止的状态跳跃

以下状态转换是**严格禁止**的：

❌ `SINGLE_GENERATING` → `DEBATING` （必须先进入 `MULTI_GENERATING`）
❌ `SINGLE_GENERATING` → `SUMMARIZING` （必须先经过 `DEBATING`）
❌ `IDLE` → `DEBATING` （必须先有模型输出）
❌ `MULTI_GENERATING` → `SUMMARIZING` （必须先经过 `DEBATING` 或人工确认跳过）
❌ `DEBATING` → `COMPLETED` （必须先经过 `SUMMARIZING`）

---

## 状态持久化

### 日志记录

每次状态转换必须记录以下信息：

```typescript
{
  from: SystemState;
  to: SystemState;
  timestamp: number;
  trigger: string; // 触发事件类型
  sessionId: string;
  metadata: {
    userId?: string;
    modelIds?: string[];
    reason?: string;
  }
}
```

### 快照机制

以下状态必须创建快照（用于断点恢复）：

- `MULTI_GENERATING` 开始时
- `DEBATING` 每轮结束时
- `SUMMARIZING` 开始时

快照包含：
- 当前状态
- 已完成的模型输出
- 辩论历史（如有）
- 用户配置

---

## 超时处理

| 状态 | 超时时长 | 超时后行为 |
|------|----------|-----------|
| SINGLE_GENERATING | 120 秒 | 标记模型超时，显示错误提示，允许用户重试或取消 |
| MULTI_GENERATING | 150 秒（单个模型） | 超时模型自动跳过，其他模型继续 |
| DEBATING | 180 秒（单轮） | 自动结束当前轮，进入 SUMMARIZING |
| SUMMARIZING | 120 秒 | 显示错误，允许用户重试 |

---

## 状态机验证

### 单元测试要求

每个状态转换必须有对应的单元测试：

```typescript
describe('StateMachine', () => {
  it('should transition from IDLE to SINGLE_GENERATING', () => {
    // 测试逻辑
  });

  it('should reject invalid transition from SINGLE_GENERATING to DEBATING', () => {
    // 测试逻辑
  });
});
```

### 完整性检查

- [ ] 所有状态都有至少一条进入路径
- [ ] 所有状态都有至少一条退出路径（除 COMPLETED）
- [ ] 不存在孤立状态
- [ ] 不存在死循环

---

**最后更新**: 2026-03-16
**版本**: 1.0
**负责人**: Planner + BE-Architect
