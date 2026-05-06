# Sprint Plan: AI Agora v2

**Date:** 2026-04-21
**Scrum Master:** BMAD
**Project Level:** 2
**Total Stories:** 12
**Total Points:** 32
**Planned Sprints:** 2

---

## Executive Summary

AI Agora MVP 功能可用但存在严重集成断裂。本 Sprint Plan 聚焦于修复核心架构问题：将已实现但闲置的模块（streaming/summary/admin）正确接入主流程，重构 main.py 和 App.tsx 为薄路由/编排层，然后补齐安全和部署能力。

**Key Metrics:**
- Total Stories: 12
- Total Points: 32
- Sprints: 2
- Team Capacity: 20 points/sprint
- Target Completion: 2026-05-04

---

## Story Inventory

### STORY-001: 后端 Service 层搭建
**Epic:** EPIC-001 集成缝合
**Priority:** Must Have
**Points:** 3

**User Story:**
As a developer, I want a Service layer between routes and modules, so that main.py becomes a thin routing layer.

**Acceptance Criteria:**
- [ ] 创建 `backend/services/` 目录
- [ ] 实现 `StreamingService` 封装 SSEStream + StreamMux
- [ ] 实现 `SummaryService` 封装 Aggregator + Parser + PromptInjector
- [ ] 实现 `SessionService` 封装 DynamicScaler + Scheduler
- [ ] Service 不导入 FastAPI，纯 Python 可独立测试

**Technical Notes:**
- 新建 `backend/services/` 目录
- 6 个 Service 文件：session.py, streaming.py, debate.py, summary.py, expansion.py, admin.py
- 每个 Service 接收已初始化的模块实例（依赖注入）

**Dependencies:** 无

---

### STORY-002: 重构 main.py — 路由 + 依赖注入
**Epic:** EPIC-001 集成缝合
**Priority:** Must Have
**Points:** 5

**User Story:**
As a developer, I want main.py < 300 lines with only route definitions, so that the codebase is maintainable.

**Acceptance Criteria:**
- [ ] main.py < 300 行
- [ ] 每个路由函数 < 30 行
- [ ] 路由通过 FastAPI Depends 注入 Service
- [ ] 所有 SSE 流使用 SSEStream（替换手动字符串拼接）
- [ ] 汇总使用 SummaryService（替换硬编码 prompt）
- [ ] 扩容使用 ExpansionEventHandler
- [ ] 删除全局 `scheduler` 变量重复定义
- [ ] 删除 `window.debugDebate` 等调试代码

**Technical Notes:**
- 使用 `app.state` 或 Depends 管理 Service 实例
- SSE 路由返回 `StreamingResponse(StreamingService.stream_session())`
- Summary 路由调用 `SummaryService.generate_summary()`
- 消除 inline imports（uuid/time/logging 移到文件顶部）

**Dependencies:** STORY-001

---

### STORY-003: 修复 HealthChecker 接口不匹配
**Epic:** EPIC-001 集成缝合
**Priority:** Must Have
**Points:** 1

**User Story:**
As a developer, I want HealthChecker to work with real adapters, so that model health monitoring is functional.

**Acceptance Criteria:**
- [ ] HealthChecker Protocol 使用 `stream_generate` 而非 `generate_stream`
- [ ] `/api/health` 返回各模型真实健康状态
- [ ] 健康检查结果缓存在 Service 层

**Technical Notes:**
- 修改 `admin/health_checker.py` 中的 Protocol 定义
- 在 AdminService 中注册所有适配器

**Dependencies:** STORY-001

---

### STORY-004: 重构 App.tsx — 使用组件库
**Epic:** EPIC-001 集成缝合
**Priority:** Must Have
**Points:** 8

**User Story:**
As a user, I want a polished UI using the component library, so that the interface is consistent and maintainable.

**Acceptance Criteria:**
- [ ] App.tsx < 200 行
- [ ] 使用 ModelCard 替换内联 ReactMarkdown
- [ ] 使用 DebateTimeline + RebuttalCard 替换内联辩论渲染
- [ ] 使用 DebateControls 替换内联按钮
- [ ] 使用 AnalysisDrawer + AnalysisReport + ExportButton 替换内联汇总
- [ ] 使用 MagicButton + ModelSelector 替换内联扩容
- [ ] 删除所有 `alert()` 调用
- [ ] 删除 `window.debugDebate`
- [ ] 修复 `generateSummary()` 硬编码 localhost URL
- [ ] GridLayout 的 `<style jsx>` 替换为 Tailwind 或 CSS Module

**Technical Notes:**
- App.tsx 只做：状态管理 + 组件编排 + 事件传递
- 所有业务逻辑留在 hooks/stores
- API URL 使用 `VITE_API_URL` 环境变量
- 这是最大但最重要的重构 — 4841 行组件代码等待被使用

**Dependencies:** 无（可与 STORY-001 并行）

---

### STORY-005: Summary 管线集成
**Epic:** EPIC-001 集成缝合
**Priority:** Must Have
**Points:** 3

**User Story:**
As a user, I want the summary to be generated using the full pipeline, so that reports are properly structured and parsed.

**Acceptance Criteria:**
- [ ] SummaryAggregator 收集所有模型输出（含辩论轮次）
- [ ] SummaryPromptInjector 生成结构化 Prompt（4 个必需章节）
- [ ] StructuredParser 解析输出为结构化报告
- [ ] 汇总模型由 RoleAssigner 决定（不再硬编码 MiniMax）
- [ ] 前端 AnalysisReport 正确渲染结构化数据

**Technical Notes:**
- SummaryService 内部调用链：Aggregator → PromptInjector → Adapter.generate() → Parser
- 结果通过 SSE 或 JSON 返回前端
- Parser 的质量评分（0-10）记录在会话元数据中

**Dependencies:** STORY-002

---

### STORY-006: Admin 后端 API
**Epic:** EPIC-003 Admin 管理
**Priority:** Should Have
**Points:** 3

**User Story:**
As an admin, I want backend CRUD APIs for model config and prompt templates, so that I can manage the system without editing code.

**Acceptance Criteria:**
- [ ] `GET /api/admin/models` — 模型列表 + 健康状态
- [ ] `PUT /api/admin/models/{id}/key` — 更新 API Key（加密存储）
- [ ] `GET /api/admin/templates` — Prompt 模板列表
- [ ] `PUT /api/admin/templates/{id}` — 更新模板（版本记录）
- [ ] `GET /api/admin/routing` — 路由策略
- [ ] `PUT /api/admin/routing` — 更新路由（角色分配）
- [ ] Key 更新后对应 Adapter 自动重载

**Technical Notes:**
- AdminService 封装 SecretManager + HealthChecker + PromptTemplateAPI + RoleAssigner
- API Key 更新触发 Adapter 重建
- 模板更新记录版本历史

**Dependencies:** STORY-001

---

### STORY-007: Admin 前端集成
**Epic:** EPIC-003 Admin 管理
**Priority:** Should Have
**Points:** 3

**User Story:**
As an admin, I want a functional admin panel in the UI, so that I can configure models, templates, and routing visually.

**Acceptance Criteria:**
- [ ] App.tsx Admin Modal 使用 ModelConfigPanel 组件
- [ ] 使用 PromptEditor（Monaco 编辑器）组件
- [ ] 使用 RoutingConfig（拖拽排序）组件
- [ ] 替换当前硬编码的 Admin stub
- [ ] API 调用连接到后端 Admin API

**Technical Notes:**
- 需要安装 monaco-editor 和 react-beautiful-dnd 依赖
- Admin Modal 使用 Tab 切换三个面板

**Dependencies:** STORY-004, STORY-006

---

### STORY-008: 输入安全过滤
**Epic:** EPIC-002 安全加固
**Priority:** Must Have
**Points:** 2

**User Story:**
As a system admin, I want input filtering and prompt isolation, so that prompt injection attacks are blocked.

**Acceptance Criteria:**
- [ ] `backend/security/input_filter.py` — 检测高风险关键词
- [ ] 用户输入包裹在 `<user_input>` 标签内
- [ ] 汇总输出审查过滤系统级敏感信息
- [ ] 常见越狱 Prompt 被拦截

**Technical Notes:**
- 在 SessionService 创建会话时调用 InputFilter
- Prompt 隔离在 Adapter 调用前注入

**Dependencies:** STORY-002

---

### STORY-009: API Key 安全与 CORS
**Epic:** EPIC-002 安全加固
**Priority:** Must Have
**Points:** 2

**User Story:**
As a security admin, I want API keys never exposed and CORS properly configured, so that the system is safe for production.

**Acceptance Criteria:**
- [ ] 日志中 API Key 显示为 `sk-***abc` 格式
- [ ] 错误响应不包含 Key 片段
- [ ] CORS 限制为前端 origin（非 `*`）
- [ ] react-markdown 禁止 rehypeRaw

**Technical Notes:**
- 使用 Adapter 的 `get_masked_config()` 方法
- CORS 配置从环境变量读取 `FRONTEND_URL`
- 前端 AnalysisReport 的 ReactMarkdown 配置禁用 HTML

**Dependencies:** STORY-002

---

### STORY-010: Docker 容器化
**Epic:** EPIC-004 部署持久化
**Priority:** Should Have
**Points:** 3

**User Story:**
As a DevOps engineer, I want Docker containers for the full stack, so that deployment is reproducible.

**Acceptance Criteria:**
- [ ] `backend/Dockerfile` (Python 3.11 slim)
- [ ] `frontend/Dockerfile` (Node build + Nginx alpine)
- [ ] `docker-compose.yml` 一键启动
- [ ] Nginx 配置：SPA 路由回退 + SSE 反向代理
- [ ] `.env` 注入环境变量
- [ ] 7 模型健康检查全部通过

**Technical Notes:**
- 后端暴露 8000，前端 Nginx 暴露 80
- Nginx `/api/` 路径代理到后端
- 开发模式支持 volume 挂载热重载

**Dependencies:** STORY-002, STORY-004

---

### STORY-011: PDF 中文导出修复
**Epic:** EPIC-001 集成缝合
**Priority:** Should Have
**Points:** 2

**User Story:**
As a user, I want to export reports as PDF with proper Chinese characters, so that I can share them.

**Acceptance Criteria:**
- [ ] ExportButton PDF 导出支持中文字体
- [ ] 标题、正文、标签均正确渲染中文
- [ ] PDF 文件大小 < 2MB

**Technical Notes:**
- 方案 A：集成 CJK 字体到 jspdf（需嵌入字体文件）
- 方案 B：改用 html2canvas + jspdf（截图方案）
- 推荐方案 B，实现更简单

**Dependencies:** STORY-004

---

### STORY-012: PostgreSQL 会话持久化
**Epic:** EPIC-004 部署持久化
**Priority:** Could Have
**Points:** 5

**User Story:**
As a system architect, I want session state in PostgreSQL, so that data survives restarts.

**Acceptance Criteria:**
- [ ] Repository Pattern 抽象层（InMemory + PostgreSQL）
- [ ] SQLAlchemy 2.0 ORM 模型（sessions, model_outputs, debate_rounds）
- [ ] Alembic 迁移脚本
- [ ] 向后兼容（切换实现无需改 API）
- [ ] docker-compose 添加 PostgreSQL 服务

**Technical Notes:**
- `backend/repositories/base.py` — 抽象接口
- `backend/repositories/memory.py` — 当前行为
- `backend/repositories/postgres.py` — PostgreSQL 实现
- 通过配置切换实现

**Dependencies:** STORY-010

---

## Sprint Allocation

### Sprint 1 (2026-04-21 ~ 2026-04-27) — 17/20 points

**Goal:** 修复集成断裂，建立 Service 层 + 组件集成 + 安全基线

**Stories:**
| Story | Title | Points | Priority |
|-------|-------|--------|----------|
| STORY-001 | Service 层搭建 | 3 | Must Have |
| STORY-002 | 重构 main.py | 5 | Must Have |
| STORY-004 | 重构 App.tsx | 8 | Must Have |

**Total:** 16 points / 20 capacity (80%)

**实施顺序：**
1. STORY-001（Service 层） — 后端基础，半天
2. STORY-002（main.py 重构） — 依赖 001，1天
3. STORY-004（App.tsx 重构） — 与后端并行，2天

**并行策略：** STORY-001+002 在后端，STORY-004 在前端，可同时进行。

**Risks：**
- App.tsx 重构量最大（8 pts），需仔细处理状态传递
- Service 层需要理解所有已有模块接口

---

### Sprint 2 (2026-04-28 ~ 2026-05-04) — 15/20 points

**Goal：** 完善管线集成 + 安全加固 + Admin + 容器化

**Stories:**
| Story | Title | Points | Priority |
|-------|-------|--------|----------|
| STORY-003 | HealthChecker 修复 | 1 | Must Have |
| STORY-005 | Summary 管线集成 | 3 | Must Have |
| STORY-008 | 输入安全过滤 | 2 | Must Have |
| STORY-009 | API Key 安全与 CORS | 2 | Must Have |
| STORY-006 | Admin 后端 API | 3 | Should Have |
| STORY-011 | PDF 中文导出 | 2 | Should Have |

**Total:** 13 points / 20 capacity (65%，留缓冲给 STORY-007)

**Optional (如时间允许)：**
- STORY-007: Admin 前端集成 (3 pts)
- STORY-010: Docker 容器化 (3 pts)

**Risks：**
- Admin 组件需要额外 npm 依赖（monaco-editor, react-beautiful-dnd）
- 安全过滤误报可能影响正常使用

---

## Epic Traceability

| Epic ID | Epic Name | Stories | Points | Sprint |
|---------|-----------|---------|--------|--------|
| EPIC-001 | 集成缝合 | 001, 002, 003, 004, 005, 011 | 22 | 1-2 |
| EPIC-002 | 安全加固 | 008, 009 | 4 | 2 |
| EPIC-003 | Admin 管理 | 006, 007 | 6 | 2+ |
| EPIC-004 | 部署持久化 | 010, 012 | 8 | backlog |

## FR Coverage

| FR | Story | Sprint |
|----|-------|--------|
| FR-001 多模型并发 | 001, 002 | 1 |
| FR-002 SSE 流式 | 001, 002 | 1 |
| FR-003 辩论模式 | 002 (已有) | 1 |
| FR-004 Meta-Model 汇总 | 005 | 2 |
| FR-005 动态扩容 | 002 | 1 |
| FR-006 报告导出 | 004, 011 | 1-2 |
| FR-007 前端组件集成 | 004 | 1 |
| FR-008 后端模块集成 | 001, 002, 003 | 1 |
| FR-009 Admin 管理 | 006, 007 | 2 |
| FR-010 安全防护 | 008, 009 | 2 |
| FR-011 容器化 | 010 | backlog |
| FR-012 持久化 | 012 | backlog |

## Risks

| 风险 | 严重度 | 缓解 |
|------|--------|------|
| App.tsx 重构引入回归 | 高 | 逐组件替换，每步验证 |
| Service 层接口设计偏差 | 中 | 先写 interface 再实现 |
| 安全过滤误报 | 中 | 可配置的关键词列表 |
| 代理 API 不稳定 | 低 | 降级显示，不阻塞 |

## Definition of Done

- [ ] 代码实现并提交
- [ ] 所有路由/组件功能验证通过
- [ ] 无 debug 遗留（无 alert/window.debug）
- [ ] main.py < 300 行，App.tsx < 200 行
- [ ] 验收标准全部满足

---

**This plan was created using BMAD Method v6 - Phase 4 (Implementation Planning)**
