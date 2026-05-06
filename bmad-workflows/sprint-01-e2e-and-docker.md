---
name: Sprint 01 - E2E Testing & Docker Deployment
version: 1.0
start_date: 2026-04-21
end_date: 2026-04-28
---

# Sprint 01: E2E Testing & Docker Deployment

## 目标

完成 Playwright E2E 测试覆盖核心用户路径，并实现 Docker 容器化部署。

## 涉及 Story

- [story-e2e-testing](../.bmad/docs/stories/e2e-testing.md)
- [story-docker-deployment](../.bmad/docs/stories/docker-deployment.md)

## 涉及 Agent

- `qa-engineer` - E2E 测试实现
- `devops-engineer` - Docker 容器化
- `frontend-dev` - 添加测试属性支持
- `backend-dev` - 提供测试模式支持

## 任务拆分

### Day 1-2: E2E 测试环境搭建
- [ ] 安装 Playwright 并配置 `playwright.config.ts`
- [ ] 前端组件添加 `data-testid`
- [ ] 创建 Mock 适配器或测试环境配置
- [ ] 实现 AC1: 单模型提问流程

### Day 3-4: E2E 核心流程测试
- [ ] 实现 AC2: 多模型扩容流程
- [ ] 实现 AC3: 辩论触发与停止流程
- [ ] 实现 AC4: 汇总报告生成

### Day 5: E2E 收尾 + Docker 开始
- [ ] 实现 AC5: 错误降级流程
- [ ] 编写 `backend/Dockerfile`
- [ ] 编写 `frontend/Dockerfile`

### Day 6-7: Docker Compose 与集成
- [ ] 编写 `docker-compose.yml`
- [ ] Nginx 配置（SPA 路由 + 反向代理）
- [ ] 一键启动验证
- [ ] CI 工作流草稿

## 每日站会检查项

1. 昨日完成了什么？
2. 今日计划做什么？
3. 有什么阻塞？

## 退出标准

- [ ] 5 个 E2E 测试用例全部通过
- [ ] `docker-compose up` 一键启动成功
- [ ] 所有 7 个模型在容器内健康检查通过
- [ ] 代码通过 Code Review

## 风险

| 风险 | 影响 | 缓解措施 |
|------|------|----------|
| Playwright 与 SSE 流式测试不稳定 | 高 | 使用 `expect.poll` 等待动态内容 |
| Docker 内 API Key 注入 | 中 | 使用 `.env` + docker secrets |
| Windows 路径兼容性问题 | 低 | 在 Git Bash / WSL 中测试 |
