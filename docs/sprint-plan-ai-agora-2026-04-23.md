# Sprint Plan: AI Agora v3.0

**Date:** 2026-04-23
**Scrum Master:** BMAD
**Project Level:** 2
**Total Stories:** 15
**Total Points:** 46
**Planned Sprints:** 3

---

## Executive Summary

Sprint 1-2 已完成 11/12 FR，核心系统功能完整。Sprint 3-5 聚焦 v3.0 增强需求：PostgreSQL 持久化、Token 计费、多轮辩论、会话历史、模型智能路由。

**Key Metrics:**
- Total Stories: 15
- Total Points: 46
- Sprints: 3
- Team Capacity: 20 points/sprint
- Target Completion: 2026-05-14

---

## Story Inventory

### STORY-101: PostgreSQL 数据层搭建
**Epic:** EPIC-005 会话历史与持久化
**Priority:** Must Have
**Points:** 5

**User Story:**
As a developer, I want a PostgreSQL data layer with Repository Pattern, so that session data persists across restarts.

**Acceptance Criteria:**
- [ ] `backend/repositories/base.py` — ISessionRepository 抽象接口
- [ ] `backend/repositories/memory.py` — InMemoryRepository（封装现有行为）
- [ ] `backend/repositories/postgresql.py` — PostgreSQLRepository（SQLAlchemy 2.0 async）
- [ ] `backend/models/` — ORM 模型（sessions, model_outputs, debate_rounds, token_usage, shares）
- [ ] Alembic 迁移脚本（初始 schema）
- [ ] `DATABASE_URL` 环境变量控制实现切换
- [ ] docker-compose.yml 添加 PostgreSQL 服务

**Technical Notes:**
- SQLAlchemy 2.0 async engine + asyncpg
- `DATABASE_URL` 有值时用 PostgreSQL，无值时降级为内存
- 需新增依赖：sqlalchemy[asyncio], asyncpg, alembic

**Dependencies:** 无

---

### STORY-102: Repository 接入 Service 层
**Epic:** EPIC-005 会话历史与持久化
**Priority:** Must Have
**Points:** 3

**User Story:**
As a developer, I want all Services to use the Repository for data access, so that persistence is transparent.

**Acceptance Criteria:**
- [ ] SessionService 通过 Repository 创建/获取会话
- [ ] StreamingService 完成后调用 Repository 保存 model_output
- [ ] DebateService 每轮结束调用 Repository 保存 debate_round
- [ ] SummaryService 完成后调用 Repository 更新 summary
- [ ] 启动时 Repository 注入到所有 Service（lifespan 中）

**Technical Notes:**
- 在 lifespan 中初始化 Repository 并注入到各 Service
- 保持现有 API 行为不变

**Dependencies:** STORY-101

---

### STORY-103: 会话历史 API + 前端侧边栏
**Epic:** EPIC-005 会话历史与持久化
**Priority:** Must Have
**Points:** 5

**User Story:**
As a researcher, I want to browse my session history in a sidebar, so that I can revisit previous analyses.

**Acceptance Criteria:**
- [ ] `GET /api/sessions?page=1&per_page=20&search=xxx` — 分页 + 搜索
- [ ] `GET /api/sessions/{id}` — 完整会话恢复
- [ ] `DELETE /api/sessions/{id}` — 删除会话
- [ ] 前端左侧 SessionSidebar 组件（可折叠）
- [ ] 点击历史会话恢复完整状态到主界面
- [ ] 搜索框实时过滤

**Technical Notes:**
- 后端：SessionHistoryService 调用 Repository
- 前端：useSessionHistory hook + SessionSidebar 组件
- 列表只返回摘要字段（id, question 截断, 模型数, 时间）

**Dependencies:** STORY-102

---

### STORY-104: 会话分享
**Epic:** EPIC-005 会话历史与持久化
**Priority:** Should Have
**Points:** 3

**User Story:**
As a researcher, I want to share my session via a link, so that colleagues can view my analysis.

**Acceptance Criteria:**
- [ ] `POST /api/sessions/{id}/share` → 生成 UUID 分享链接
- [ ] `GET /api/share/{token}` → 返回只读完整会话
- [ ] 分享链接默认 7 天过期
- [ ] 前端「分享」按钮 + 链接复制

**Technical Notes:**
- shares 表存储 token + session_id + expires_at
- 分享页面为独立路由 `/share/{token}`，只读无操作按钮

**Dependencies:** STORY-102

---

### STORY-105: Token 追踪中间件
**Epic:** EPIC-006 Token 计费与成本
**Priority:** Must Have
**Points:** 3

**User Story:**
As a researcher, I want to see real-time token counts on each model card, so that I understand my API usage.

**Acceptance Criteria:**
- [ ] TokenTracker 包装适配器，统计 prompt_tokens 和 completion_tokens
- [ ] SSE 事件增加 `tokenCount` 字段（累计）
- [ ] 每次 API 调用结束后写入 token_usage 表
- [ ] 模型卡片底部显示 Token 用量
- [ ] 估算算法：`len(text) // 4`（按模型可覆盖）

**Technical Notes:**
- 在 StreamingService 中用 TokenTracker 包装 adapter 调用
- token_usage 表：session_id, model_id, prompt_tokens, completion_tokens, phase

**Dependencies:** STORY-102

---

### STORY-106: 成本追踪仪表盘
**Epic:** EPIC-006 Token 计费与成本
**Priority:** Should Have
**Points:** 5

**User Story:**
As a researcher, I want a cost dashboard showing daily/weekly/monthly spending, so that I can manage my budget.

**Acceptance Criteria:**
- [ ] model_pricing 表 + Admin 配置 API
- [ ] `GET /api/costs/session/{id}` — 会话级成本明细
- [ ] `GET /api/costs/summary?period=day|week|month` — 周期汇总
- [ ] 前端 CostDashboard 组件（Recharts 图表）
- [ ] 顶部显示当前会话累计成本
- [ ] 可配置每模型单价

**Technical Notes:**
- 默认定价硬编码在代码中（从主流模型官方价格）
- Admin 可通过 `PUT /api/admin/models/{id}/pricing` 覆盖
- 前端新增 Recharts 依赖

**Dependencies:** STORY-105

---

### STORY-107: 多轮辩论增强
**Epic:** EPIC-007 多轮辩论增强
**Priority:** Must Have
**Points:** 5

**User Story:**
As a researcher, I want 2-3 rounds of debate between models, so that deeper analysis emerges.

**Acceptance Criteria:**
- [ ] DebateService 支持 `max_rounds` 参数（1-5，默认 1）
- [ ] 每轮自动注入前序所有轮次内容
- [ ] 每轮结束发送 `debate:round:choice` SSE 事件
- [ ] 前端显示「继续辩论」/「生成汇总」选择按钮
- [ ] 辩论时间轴按轮次折叠/展开
- [ ] 任意轮次可手动中断

**Technical Notes:**
- 修改 DebateController.start_debate 的 max_rounds 参数
- 前端 DebateSection 增加轮次选择器和继续/汇总按钮
- 辩论 API：`GET /api/session/{id}/debate?rounds=3`

**Dependencies:** 无（基于现有 DebateService）

---

### STORY-108: 辩论策略配置
**Epic:** EPIC-007 多轮辩论增强
**Priority:** Should Have
**Points:** 3

**User Story:**
As a researcher, I want to choose debate strategies (free, critical, defensive), so that I can control the debate style.

**Acceptance Criteria:**
- [ ] 预设 3 种策略：free（自由辩论）、critical（批判审查）、defensive（保守辩护）
- [ ] 每种策略有不同的 Prompt 模板
- [ ] 前端辩论控制面板增加策略选择下拉框
- [ ] 辩论 API 支持 `strategy` 参数

**Technical Notes:**
- 策略 Prompt 存储在 prompt_templates 表
- DebateService 根据策略选择不同 context_builder 模板

**Dependencies:** STORY-107

---

### STORY-109: 模型对比视图
**Epic:** EPIC-007 多轮辩论增强
**Priority:** Could Have
**Points:** 5

**User Story:**
As a researcher, I want to compare two models side-by-side, so that I can spot differences in their answers.

**Acceptance Criteria:**
- [ ] 前端左右分栏对比两个模型回答
- [ ] 差异部分高亮（新增/删除观点）
- [ ] 支持选择任意两个模型进行对比
- [ ] 响应式布局（小屏上下堆叠）

**Technical Notes:**
- 纯前端组件，使用 diff 算法高亮文本差异
- 可用简单行级 diff 或观点级对比

**Dependencies:** 无（纯前端）

---

### STORY-110: 智能路由配置
**Epic:** EPIC-008 模型管理与路由
**Priority:** Should Have
**Points:** 3

**User Story:**
As a researcher, I want the system to recommend model combinations based on question type, so that I don't have to manually select models every time.

**Acceptance Criteria:**
- [ ] 问题分类（技术/商业/创意/学术）
- [ ] 每类配置推荐模型组合
- [ ] 前端「推荐组合」一键应用按钮
- [ ] Admin 可配置分类规则

**Technical Notes:**
- 简单关键词匹配分类（技术→代码/编程/架构 等）
- 路由配置存储在 admin 配置中

**Dependencies:** 无

---

### STORY-111: 健康仪表盘
**Epic:** EPIC-008 模型管理与路由
**Priority:** Should Have
**Points:** 3

**User Story:**
As an admin, I want a health dashboard showing model availability and latency trends, so that I can identify unstable models.

**Acceptance Criteria:**
- [ ] health_history 表持久化健康检查结果
- [ ] HealthChecker 每次检查后写入 history
- [ ] `GET /api/admin/health/history` — 历史 API
- [ ] 前端 HealthDashboard（Recharts 折线图）
- [ ] 显示 24h 延迟趋势 + 成功率

**Technical Notes:**
- Admin 面板新增第四个 Tab「健康监控」
- 复用 Recharts（STORY-106 引入）

**Dependencies:** STORY-101（PostgreSQL）

---

### STORY-112: 快捷 Prompt 模板
**Epic:** EPIC-008 模型管理与路由
**Priority:** Should Have
**Points:** 3

**User Story:**
As a researcher, I want preset prompt templates (SWOT, pros/cons, evaluation), so that I can quickly formulate common research questions.

**Acceptance Criteria:**
- [ ] 预设 5+ 模板：SWOT 分析、利弊对比、方案评估、趋势预测、风险评估
- [ ] 输入框上方模板栏，点击自动填充
- [ ] 模板支持变量占位符（如 `{topic}`）
- [ ] Admin 可添加自定义模板

**Technical Notes:**
- 前端 PromptTemplateBar 组件
- 模板通过 `/api/admin/templates?category=quick` 获取
- 变量占位符用 `{var}` 格式，前端弹窗填值

**Dependencies:** 无

---

### STORY-113: 批量问答
**Epic:** EPIC-009 批量处理
**Priority:** Could Have
**Points:** 5

**User Story:**
As a researcher, I want to upload a list of questions and run them all through multi-model analysis, so that I can batch process research topics.

**Acceptance Criteria:**
- [ ] 支持上传 CSV 文件（question 列）
- [ ] 串行执行每个问题，保存完整结果
- [ ] 进度条显示（X/Y 完成）
- [ ] 批量报告导出（所有问题汇总合并）
- [ ] 批量列表页查看所有结果

**Technical Notes:**
- 后端异步任务队列（简单的 asyncio.Queue）
- 前端上传组件 + 进度展示 + 结果列表
- 导出为合并 PDF

**Dependencies:** STORY-102（持久化）

---

### STORY-114: main.py 精简至 < 300 行
**Epic:** EPIC-004 部署
**Priority:** Should Have
**Points:** 2

**User Story:**
As a developer, I want main.py under 300 lines, so that it meets NFR-005.

**Acceptance Criteria:**
- [ ] main.py < 300 行（当前 417 行）
- [ ] 新增路由（sessions, costs, share, health/history）抽取到独立 router 模块
- [ ] 辅助函数（_sse, _safe_error, _format_debate_event）移至 utils/

**Technical Notes:**
- 创建 `backend/routers/` 目录，按领域拆分路由
- main.py 仅保留 app 创建 + lifespan + 路由注册

**Dependencies:** 无

---

### STORY-115: 前端布局重构（侧边栏 + 响应式）
**Epic:** EPIC-005 会话历史与持久化
**Priority:** Should Have
**Points:** 2

**User Story:**
As a user, I want a sidebar layout with session history, so that the app feels like a research tool rather than a single-page form.

**Acceptance Criteria:**
- [ ] 左侧可折叠 SessionSidebar（历史列表）
- [ ] 主区域自适应宽度
- [ ] 顶部工具栏：成本概览 + 快捷模板入口
- [ ] App.tsx 仍 < 250 行

**Technical Notes:**
- 在 App.tsx 外层添加 flex 布局
- 移动端侧边栏变为 overlay

**Dependencies:** STORY-103

---

## Sprint Allocation

### Sprint 3 (2026-04-24 ~ 2026-04-30) — 18/20 points

**Goal：** 数据持久化 + 会话历史 + Token 追踪

**Stories:**
| Story | Title | Points | Priority |
|-------|-------|--------|----------|
| STORY-101 | PostgreSQL 数据层 | 5 | Must Have |
| STORY-102 | Repository 接入 Service | 3 | Must Have |
| STORY-103 | 会话历史 API + 侧边栏 | 5 | Must Have |
| STORY-105 | Token 追踪中间件 | 3 | Must Have |
| STORY-114 | main.py 精简 | 2 | Should Have |

**Total:** 18 points / 20 capacity (90%)

**实施顺序：**
1. STORY-101 (PostgreSQL) — 基础，1-2 天
2. STORY-102 (Repository 接入) — 依赖 101，半天
3. STORY-114 (main.py 精简) — 与 102 并行，半天
4. STORY-105 (Token 追踪) — 依赖 102，半天
5. STORY-103 (会话历史 + 侧边栏) — 依赖 102，1-2 天

**Risks：**
- PostgreSQL 异步驱动与现有同步代码的兼容性
- Alembic 迁移首次配置可能遇到问题

---

### Sprint 4 (2026-05-01 ~ 2026-05-07) — 20/20 points

**Goal：** 成本仪表盘 + 多轮辩论 + 分享

**Stories:**
| Story | Title | Points | Priority |
|-------|-------|--------|----------|
| STORY-106 | 成本追踪仪表盘 | 5 | Should Have |
| STORY-107 | 多轮辩论增强 | 5 | Must Have |
| STORY-104 | 会话分享 | 3 | Should Have |
| STORY-108 | 辩论策略配置 | 3 | Should Have |
| STORY-115 | 前端布局重构 | 2 | Should Have |
| STORY-112 | 快捷 Prompt 模板 | 3 | Should Have |

**Total:** 21 points / 20 capacity (105%，微超，可砍 STORY-112)

**实施顺序：**
1. STORY-107 (多轮辩论) — 核心功能，独立开发
2. STORY-106 (成本仪表盘) — 依赖 STORY-105 (Token 数据)
3. STORY-115 (布局重构) — 依赖 STORY-103 (侧边栏)
4. STORY-104 (分享) — 半天
5. STORY-108 (辩论策略) — 依赖 107
6. STORY-112 (快捷模板) — 如时间允许

**Risks：**
- Recharts 集成可能增加打包体积
- 多轮辩论的 Prompt 质量需要调优

---

### Sprint 5 (2026-05-08 ~ 2026-05-14) — 14/20 points

**Goal：** 模型管理增强 + 高级功能

**Stories:**
| Story | Title | Points | Priority |
|-------|-------|--------|----------|
| STORY-110 | 智能路由配置 | 3 | Should Have |
| STORY-111 | 健康仪表盘 | 3 | Should Have |
| STORY-109 | 模型对比视图 | 5 | Could Have |
| STORY-113 | 批量问答 | 5 | Could Have |

**Total:** 16 points / 20 capacity (80%，留缓冲)

**实施顺序：**
1. STORY-110 (智能路由) — 独立
2. STORY-111 (健康仪表盘) — 依赖 PostgreSQL
3. STORY-109 (模型对比) — 纯前端
4. STORY-113 (批量问答) — 如时间允许

**Risks：**
- 批量问答的异步队列设计需要仔细考虑
- 模型对比的 diff 算法精度

---

## Epic Traceability

| Epic ID | Epic Name | Stories | Points | Sprint |
|---------|-----------|---------|--------|--------|
| EPIC-004 | 部署 | STORY-114 | 2 | 3 |
| EPIC-005 | 会话历史 | 101, 102, 103, 104, 115 | 18 | 3-4 |
| EPIC-006 | Token 计费 | 105, 106 | 8 | 3-4 |
| EPIC-007 | 多轮辩论 | 107, 108, 109 | 13 | 4-5 |
| EPIC-008 | 模型管理 | 110, 111, 112 | 9 | 4-5 |
| EPIC-009 | 批量处理 | 113 | 5 | 5 |

## FR Coverage (v3.0 New)

| FR | Story | Sprint |
|----|-------|--------|
| FR-012 持久化 | 101, 102 | 3 |
| FR-013 会话历史 | 103 | 3 |
| FR-014 分享 | 104 | 4 |
| FR-015 Token 统计 | 105 | 3 |
| FR-016 成本追踪 | 106 | 4 |
| FR-017 多轮辩论 | 107 | 4 |
| FR-018 辩论策略 | 108 | 4 |
| FR-019 模型对比 | 109 | 5 |
| FR-020 智能路由 | 110 | 5 |
| FR-021 健康仪表盘 | 111 | 5 |
| FR-022 批量问答 | 113 | 5 |
| FR-023 快捷模板 | 112 | 4 |

## Risks

| 风险 | 严重度 | 缓解 |
|------|--------|------|
| SQLAlchemy async 兼容性 | 高 | 先写 InMemory 实现，再迁移 PostgreSQL |
| 多轮辩论 Prompt 质量 | 中 | 预设 3 种策略，可切换调优 |
| Recharts 打包体积 | 低 | 按需加载，估算 +200KB gzipped |
| 数据库迁移出错 | 中 | Alembic 支持回滚，先在 dev 测试 |

## Definition of Done

- [ ] 代码实现并提交
- [ ] 前端 vite build 通过
- [ ] 后端 python -c "import main" 通过
- [ ] docker-compose up 功能验证
- [ ] 验收标准全部满足

---

**This plan was created using BMAD Method v6 - Phase 4 (Implementation Planning)**
