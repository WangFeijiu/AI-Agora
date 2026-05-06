---
id: story-e2e-testing
title: E2E Testing with Playwright
priority: P0
status: backlog
owner: qa-engineer
---

# Story: E2E Testing with Playwright

## 背景

MVP 阶段已完成后端 7 模型并发和前端基础界面。当前仅依赖手动测试验证功能。
需要建立自动化 E2E 测试覆盖核心用户流程，防止回归。

## 目标

使用 Playwright 实现 5 个核心用户路径的端到端自动化测试。

## 验收标准

### AC1: 单模型提问流程
- 用户输入问题
- 选择单个模型（如 GPT-5.4）
- 点击提交
- 验证 SSE 连接建立
- 验证流式文本渲染到模型卡片
- 验证状态从 `idle` → `single_gen` → `completed`

### AC2: 多模型扩容流程
- 完成单模型回答
- 点击 MagicButton「召唤多方验证」
- 选择 2-3 个额外模型
- 验证新模型卡片动态加入网格
- 验证所有模型并发输出
- 验证状态从 `single_gen` → `multi_gen`

### AC3: 辩论触发与停止流程
- 多模型回答完成后
- 点击「开启辩论」
- 验证状态变为 `debating`
- 验证辩论轮次输出到时间轴
- 点击「停止辩论」
- 验证状态变为 `summarizing` → `completed`

### AC4: 汇总报告生成
- 辩论停止后
- 验证汇总面板自动展开
- 验证报告包含：共识点、冲突点、风险提示、推荐方案
- 验证 Markdown 导出功能可用

### AC5: 错误降级流程
- 触发一个会失败的模型（如无效 API Key）
- 验证错误信息在对应模型卡片显示
- 验证其他模型不受影响继续输出
- 验证会话状态不进入 `error`

## 技术方案

- Playwright + TypeScript
- 使用 `test.step()` 分割测试步骤
- 后端 API 使用 Mock 或测试环境（避免消耗真实 API 额度）
- 测试数据隔离：每个测试用例独立 session

## 文件规划

```
tests/e2e/
├── fixtures/
│   └── mock-responses.ts
├── specs/
│   ├── single-model.spec.ts
│   ├── expand-flow.spec.ts
│   ├── debate-flow.spec.ts
│   ├── summary-report.spec.ts
│   └── error-handling.spec.ts
└── playwright.config.ts
```

## 依赖

- 前端组件需添加 `data-testid` 属性便于定位
- 后端需提供测试模式（可选 Mock 适配器）

## 预估工作量

- 环境搭建: 2h
- AC1-AC2: 4h
- AC3-AC4: 4h
- AC5: 2h
- CI 集成: 2h
- **总计: ~14h**
