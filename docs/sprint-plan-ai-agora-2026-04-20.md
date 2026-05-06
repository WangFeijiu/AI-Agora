# Sprint Plan: AI Agora

**Date:** 2026-04-20
**Scrum Master:** BMAD
**Project Level:** 2
**Total Stories:** 5
**Total Points:** 26
**Planned Sprints:** 2

---

## Executive Summary

AI Agora MVP 已完成（7 模型并发、SSE 流式、辩论 + 汇总）。本 Sprint Plan 规划从 MVP 到生产就绪的增强阶段，重点覆盖 E2E 测试、安全审计、Docker 部署、负载测试和数据库持久化。

**Key Metrics:**
- Total Stories: 5
- Total Points: 26
- Sprints: 2
- Team Capacity: 30 points per sprint
- Target Completion: 2026-05-04

---

## Story Inventory

### STORY-001: E2E Testing with Playwright
**Epic:** Testing & Quality
**Priority:** Must Have
**Points:** 5

**User Story:**
As a developer
I want automated E2E tests covering core user flows
So that regressions are caught before deployment

**Acceptance Criteria:**
- [ ] AC1: 单模型提问流程端到端通过
- [ ] AC2: 多模型扩容流程端到端通过
- [ ] AC3: 辩论触发与停止流程端到端通过
- [ ] AC4: 汇总报告生成端到端通过
- [ ] AC5: 错误降级流程端到端通过

**Technical Notes:**
- Playwright + TypeScript
- 前端组件需添加 `data-testid`
- 后端需提供 Mock 适配器模式
- 测试数据隔离：每个用例独立 session

**Dependencies:**
- 前端组件稳定（已有）
- 后端 SSE 协议稳定（已有）

---

### STORY-002: Security Audit & Prompt Injection Defense
**Epic:** Security & Compliance
**Priority:** Must Have
**Points:** 5

**User Story:**
As a system admin
I want defense against prompt injection and API key exposure
So that the system is secure for production use

**Acceptance Criteria:**
- [ ] AC1: 输入过滤检测高风险关键词
- [ ] AC2: Prompt 隔离模板包裹用户输入
- [ ] AC3: 输出审查过滤系统级敏感信息
- [ ] AC4: API Key 日志脱敏

**Technical Notes:**
- `backend/security/input_filter.py`
- `backend/security/output_sanitizer.py`
- `backend/security/key_manager.py`
- 100 个越狱 Prompt 测试用例

**Dependencies:**
- 无（可在任何时候并行开发）

---

### STORY-003: Docker Containerization
**Epic:** Deployment & Infrastructure
**Priority:** Should Have
**Points:** 3

**User Story:**
As a DevOps engineer
I want Docker 容器化部署
So that开发和生产环境一致

**Acceptance Criteria:**
- [ ] AC1: 后端 Dockerfile (Python 3.11 slim, <500MB)
- [ ] AC2: 前端 Dockerfile (Node + Nginx, <50MB)
- [ ] AC3: docker-compose.yml 一键启动
- [ ] AC4: 容器内 7 模型健康检查全部通过

**Technical Notes:**
- 多阶段构建
- Nginx SPA 路由回退
- `.env` 注入环境变量
- 支持开发热重载（volume 挂载）

**Dependencies:**
- 无

---

### STORY-004: Load & Concurrency Testing
**Epic:** Testing & Quality
**Priority:** Should Have
**Points:** 5

**User Story:**
As a performance engineer
I want负载测试基准
So that系统满足 10 模型并发、100 会话的 NFR

**Acceptance Criteria:**
- [ ] AC1: 10 模型同时流式输出无阻塞
- [ ] AC2: 100 并发会话内存 < 4GB
- [ ] AC3: 5 轮辩论内存增长 < 500MB
- [ ] AC4: 50% 模型超时降级正常

**Technical Notes:**
- Locust 负载测试
- Chrome DevTools Memory Profiler
- `tracemalloc` 后端内存分析

**Dependencies:**
- STORY-003 Docker（便于测试环境标准化）

---

### STORY-005: PostgreSQL Session Persistence
**Epic:** Data & Persistence
**Priority:** Could Have
**Points:** 8

**User Story:**
As a system architect
I want会话状态持久化到 PostgreSQL
So that服务重启不丢数据、支持水平扩展

**Acceptance Criteria:**
- [ ] AC1: SQLAlchemy 2.0 ORM 数据模型
- [ ] AC2: 会话/输出/辩论轮次实时持久化
- [ ] AC3: 向后兼容（现有 API 行为不变）
- [ ] AC4: 查询延迟 < 10ms

**Technical Notes:**
- Repository Pattern 抽象层
- `InMemoryRepository` + `PostgreSQLRepository`
- Alembic 迁移脚本
- asyncpg 连接池

**Dependencies:**
- STORY-003 Docker（PostgreSQL 服务通过 docker-compose 提供）

---

## Sprint Allocation

### Sprint 1 (2026-04-21 ~ 2026-04-27) — 13/30 points

**Goal:** 建立测试基线 + 安全防线 + 容器化部署

**Stories:**
- STORY-001: E2E Testing (5 pts) — Must Have
- STORY-002: Security Audit (5 pts) — Must Have
- STORY-003: Docker Deployment (3 pts) — Should Have

**Total:** 13 points / 30 capacity (43% utilization，留足缓冲)

**Risks：**
- Playwright 与 SSE 流式测试可能不稳定
- Windows Docker Desktop 资源占用

**Dependencies：**
- 无外部依赖

---

### Sprint 2 (2026-04-28 ~ 2026-05-04) — 13/30 points

**Goal：** 性能基准测试 + 数据持久化

**Stories：**
- STORY-004: Load Testing (5 pts) — Should Have
- STORY-005: PostgreSQL Migration (8 pts) — Could Have

**Total：** 13 points / 30 capacity (43% utilization)

**Risks：**
- PostgreSQL 异步 ORM 可能有性能陷阱
- 负载测试消耗真实 API 额度

**Dependencies：**
- STORY-003 Docker（PostgreSQL 服务）

---

## Epic Traceability

| Epic ID | Epic Name | Stories | Total Points | Sprint |
|---------|-----------|---------|--------------|--------|
| Epic-1 | Testing & Quality | STORY-001, 004 | 10 pts | Sprint 1-2 |
| Epic-2 | Security & Compliance | STORY-002 | 5 pts | Sprint 1 |
| Epic-3 | Deployment & Infrastructure | STORY-003, 005 | 11 pts | Sprint 1-2 |

## Functional Requirements Coverage

| FR ID | FR Name | Story | Sprint |
|-------|---------|-------|--------|
| FR-4.5 | Markdown/PDF 导出 | STORY-001 | 1 |
| FR-1.4 | Graceful degradation | STORY-001, 004 | 1-2 |
| NFR-4 | API Key 安全 | STORY-002 | 1 |
| NFR-1 | 首字延迟 < 3s | STORY-004 | 2 |
| NFR-2 | 10 模型并发 | STORY-004 | 2 |
| NFR-5 | 100 并发会话 | STORY-004, 005 | 2 |
| NFR-6 | 30 天数据保留 | STORY-005 | 2 |

## Risks and Mitigation

**High：**
- API 额度消耗（Locust 负载测试）— 缓解：使用 Mock 适配器或限制并发
- PostgreSQL 异步性能 — 缓解：先跑基准测试再优化

**Medium：**
- Playwright SSE 测试不稳定 — 缓解：使用 `expect.poll` 等待动态内容
- Windows Docker 兼容性问题 — 缓解：在 Git Bash / WSL 中验证

**Low：**
- 单人开发，进度风险 — 缓解：每个 Sprint 只承诺 43% 容量，留足缓冲

## Dependencies

- Docker Desktop（Windows）— Sprint 1 需要
- PostgreSQL 镜像 — Sprint 2 需要
- Playwright 浏览器 — Sprint 1 需要

## Definition of Done

For a story to be considered complete:
- [ ] Code implemented and committed
- [ ] 单元测试通过（>=80% 覆盖率，如适用）
- [ ] 集成测试通过
- [ ] Code reviewed（自审）
- [ ] 文档更新
- [ ] 本地验证通过
- [ ] 验收标准全部满足

## Next Steps

**Immediate：** Begin Sprint 1

Run `/dev-story STORY-001` 或 `/create-story STORY-001` 开始第一个 Story。

**Sprint cadence：**
- Sprint length：1 week（单人项目，节奏快）
- Sprint planning：周一
- Sprint review：周日
- Sprint retrospective：周日

---

**This plan was created using BMAD Method v6 - Phase 4 (Implementation Planning)**
