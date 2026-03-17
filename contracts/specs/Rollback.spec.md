# 状态回退机制规范

## 概述

本文档定义了系统状态回退（Rollback）的触发条件、执行流程和数据恢复策略。

---

## 触发场景

### 1. 人工中断（USER_INTERRUPT）

**触发条件**: 用户在任意阶段点击「停止」或「中断」按钮

**支持的状态**:
- `SINGLE_GENERATING` → 立即终止当前模型调用，返回 `IDLE`
- `MULTI_GENERATING` → 终止所有进行中的模型调用，保留已完成的输出，进入 `COMPLETED`
- `DEBATING` → 立即终止当前辩论轮，保留已完成的辩论，进入 `SUMMARIZING`
- `SUMMARIZING` → 终止汇总调用，返回 `MULTI_GENERATING` 或 `DEBATING`（取决于来源状态）

**回退流程**:
```
1. 接收 USER_INTERRUPT 事件
2. 取消所有进行中的 API 调用（使用 AbortController）
3. 保存当前会话状态快照
4. 清理流式连接
5. 转换到目标状态
6. 通知前端更新 UI
```

---

### 2. 模型调用失败

**触发条件**: 模型 API 调用失败且重试次数达到上限（默认 3 次）

**失败类型**:
- **网络错误**: 超时、连接中断
- **API 错误**: 401（认证失败）、429（限流）、500（服务器错误）
- **业务错误**: 模型返回空内容、格式错误

**回退策略**:

| 当前状态 | 失败模型数 | 回退行为 |
|---------|-----------|---------|
| SINGLE_GENERATING | 1（唯一） | 转到 `ERROR`，提示用户重试 |
| MULTI_GENERATING | < 50% | 标记失败模型，其他继续执行 |
| MULTI_GENERATING | >= 50% | 转到 `ERROR`，终止会话 |
| DEBATING | 任意 | 跳过失败模型的当前轮，继续辩论 |
| SUMMARIZING | 1（Meta-Model） | 转到 `ERROR`，允许用户重试 |

---

### 3. 会话超时

**触发条件**: 用户无操作且系统空闲超过阈值

**超时配置**:
```typescript
{
  IDLE: 600000,              // 10 分钟
  SINGLE_GENERATING: 无超时,  // 流式输出期间不超时
  MULTI_GENERATING: 无超时,
  DEBATING: 无超时,
  SUMMARIZING: 无超时,
  COMPLETED: 1800000         // 30 分钟后自动清理会话
}
```

**回退行为**:
- `IDLE` 超时 → 清理会话，释放资源
- `COMPLETED` 超时 → 归档会话数据，清理内存

---

### 4. 用户主动回退

**触发条件**: 用户点击「返回上一步」按钮

**支持的回退路径**:

```
MULTI_GENERATING → IDLE
  - 清空所有模型输出
  - 保留原始问题，允许修改

DEBATING → MULTI_GENERATING
  - 保留首轮输出
  - 清空辩论历史
  - 允许重新触发辩论或修改模型选择

SUMMARIZING → DEBATING
  - 清空汇总报告
  - 返回辩论界面
  - 允许继续辩论或修改辩论参数

COMPLETED → SUMMARIZING
  - 清空「完成」标记
  - 重新进入汇总界面
  - 允许重新生成报告
```

**禁止的回退**:
- ❌ 不允许从 `DEBATING` 直接回到 `IDLE`（必须先回到 `MULTI_GENERATING`）
- ❌ 不允许从 `ERROR` 直接回到非 `IDLE` 状态（必须先重置）

---

## 数据保留策略

### 完全保留

回退时**必须保留**的数据：
- ✅ 用户原始问题
- ✅ 已完成的模型输出（除非用户明确清空）
- ✅ 会话配置（选择的模型、Prompt 模板等）
- ✅ 状态转换历史（用于审计）

### 选择性保留

回退时**根据场景决定是否保留**：
- ⚠️ 进行中的流式数据（人工中断时保留部分，失败时丢弃）
- ⚠️ 辩论历史（回退到 `MULTI_GENERATING` 时清空）
- ⚠️ 汇总报告（回退到 `DEBATING` 时清空）

### 必须清空

回退时**必须清空**的数据：
- ❌ 未完成的 API 调用
- ❌ 打开的 SSE 连接
- ❌ 前端流式渲染缓存

---

## 实现要点

### 后端实现

```python
class RollbackHandler:
    async def handle_user_interrupt(self, session_id: str):
        """处理用户中断"""
        session = await self.get_session(session_id)

        # 1. 取消所有进行中的任务
        for task in session.active_tasks:
            task.cancel()

        # 2. 创建快照
        snapshot = self.create_snapshot(session)
        await self.save_snapshot(snapshot)

        # 3. 清理流式连接
        await self.close_sse_connections(session_id)

        # 4. 状态转换
        new_state = self.determine_rollback_state(session.state)
        await self.transition_state(session, new_state)

        # 5. 通知前端
        await self.emit_event({
            "type": "state:change",
            "from": session.state,
            "to": new_state,
            "reason": "user_interrupt"
        })
```

### 前端实现

```typescript
class RollbackManager {
  async rollback(targetState: SystemState): Promise<void> {
    // 1. 显示确认对话框
    const confirmed = await this.confirmRollback(targetState);
    if (!confirmed) return;

    // 2. 关闭所有 SSE 连接
    this.sseManager.closeAll();

    // 3. 清理前端状态
    this.clearRenderCache();

    // 4. 发送回退请求
    await this.api.rollback(this.sessionId, targetState);

    // 5. 重新渲染 UI
    this.renderState(targetState);
  }
}
```

---

## 回退日志

每次回退操作必须记录以下信息：

```json
{
  "type": "rollback",
  "sessionId": "uuid-v4",
  "timestamp": 1710584320000,
  "trigger": "user_interrupt | model_failure | timeout | user_manual",
  "fromState": "debating",
  "toState": "multi_gen",
  "dataRetained": {
    "modelOutputs": 3,
    "debateRounds": 0,
    "summaryReport": false
  },
  "reason": "用户点击停止按钮"
}
```

---

## 测试用例

### 测试 1: 辩论中断后回退

```
Given: 系统处于 DEBATING 状态，第 2 轮辩论进行中
When: 用户点击「停止」按钮
Then:
  - 立即取消所有进行中的模型调用
  - 保留前 1 轮完整辩论数据
  - 转换到 SUMMARIZING 状态
  - 前端显示「已中断，正在生成汇总报告...」
```

### 测试 2: 多模型调用半数失败

```
Given: 4 个模型并发调用，其中 2 个失败
When: 失败率 = 50%
Then:
  - 标记失败的 2 个模型
  - 其他 2 个模型继续执行
  - 前端显示失败提示
  - 完成后仅基于成功的 2 个模型进行辩论
```

### 测试 3: 用户手动回退到上一步

```
Given: 系统处于 SUMMARIZING 状态
When: 用户点击「返回上一步」
Then:
  - 清空汇总报告
  - 返回 DEBATING 状态
  - 保留所有辩论历史
  - 允许用户继续辩论或修改参数
```

---

## 边界情况处理

| 场景 | 处理方式 |
|------|---------|
| 回退过程中再次触发回退 | 忽略新请求，等待当前回退完成 |
| 回退目标状态不合法 | 拒绝回退，返回错误提示 |
| 快照保存失败 | 记录错误日志，继续回退（降级处理） |
| SSE 连接已关闭 | 忽略关闭操作，继续后续流程 |

---

**最后更新**: 2026-03-16
**版本**: 1.0
**负责人**: BE-Architect + BE-Model-Orchestrator
