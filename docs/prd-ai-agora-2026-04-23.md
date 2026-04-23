# Product Requirements Document: AI Agora

**Date:** 2026-04-23
**Author:** joe
**Version:** 3.0
**Project Type:** Web Application
**Project Level:** 2
**Status:** Enhancement Phase (Core Complete)

---

## Document Overview

本 PRD 反映 AI Agora 完成 Service 层重构、安全加固、Admin 集成和 Docker 容器化后的产品状态，并定义下一阶段增强需求。

**v2.0 → v3.0 变更摘要：**
- 11/12 原有 FR 已完成（仅剩 FR-012 会话持久化）
- 新增 11 个 FR，聚焦：会话历史、Token 计费、多轮辩论、模型管理
- 产品定位明确为**个人研究助手**

---

## Executive Summary

AI Agora 是一个多模型协作决策平台，让多个大语言模型并发回答同一个问题，进行可控辩论，最终由 Meta-Model 汇总生成结构化决策建议。

**当前状态：** 核心功能完整。7 模型并发流式输出、辩论、汇总、Admin 管理、安全过滤、Docker 部署均已上线。Service 层架构清晰（main.py 417 行, App.tsx 174 行）。

**下一阶段目标：** 从单次会话工具升级为个人研究助手 — 支持会话历史回顾、Token 成本追踪、多轮深度辩论、精细模型路由。

---

## Product Goals

### Business Objectives

1. **个人研究助手** — 帮助研究者对复杂问题获取多角度分析，形成决策
2. **成本可控** — 可视化 Token 用量和 API 成本，避免意外支出
3. **深度分析** — 多轮辩论 + 策略配置，让 AI 之间的碰撞更有价值
4. **知识积累** — 会话历史持久化，研究成果可回溯、可分享

### Success Metrics

- 完整会话（提问→辩论→汇总→导出）可在 5 分钟内完成
- 会话历史保存率 100%，重启不丢失
- Token 用量实时可见，成本追踪误差 < 5%
- 多轮辩论（2-3 轮）后报告质量评分 > 单轮辩论

---

## Functional Requirements — 已完成（v2.0 遗留）

### FR-001: 多模型并发回答 ✓
**Priority:** Must Have | **Status:** 完成
**Description:** 用户提问后，7 个模型同时流式输出回答。
**Acceptance Criteria:**
- [x] 7 模型并发流式输出（GLM-4-Flash, MiniMax, Kimi, Claude x3, GPT-5.4）
- [x] SSE 事件包含 model:stream:start/chunk/end 三种类型
- [x] 单模型超时 30s 自动取消，不影响其他模型

### FR-002: 流式 SSE 传输 ✓
**Priority:** Must Have | **Status:** 完成
**Description:** 所有模型输出通过 Server-Sent Events 实时推送。
**Acceptance Criteria:**
- [x] SSE 通道复用，单连接多路传输
- [x] 状态变更事件推送
- [x] 错误事件包含 modelId 和错误详情

### FR-003: 辩论模式 ✓
**Priority:** Must Have | **Status:** 完成
**Description:** 模型之间基于彼此的回答进行辩论反驳。
**Acceptance Criteria:**
- [x] 顺序辩论模式（Sequential）
- [x] 并发辩论模式（Concurrent）
- [x] 上下文注入：所有模型看到所有先前的输出
- [x] 用户可随时中断辩论

### FR-004: Meta-Model 汇总 ✓
**Priority:** Must Have | **Status:** 完成
**Description:** 辩论结束后，由一个模型汇总所有观点，生成结构化报告。
**Acceptance Criteria:**
- [x] 汇总报告包含：共识点、冲突点、风险提示、推荐方案
- [x] SummaryService 管线集成
- [x] 汇总模型由 RoleAssigner 决定

### FR-005: 动态扩容 ✓
**Priority:** Should Have | **Status:** 完成
**Description:** 用户可在单模型回答后，动态添加更多模型。
**Acceptance Criteria:**
- [x] MagicButton 触发扩容
- [x] 新模型自动注入已有上下文

### FR-006: 报告展示与导出 ✓
**Priority:** Must Have | **Status:** 完成
**Description:** 汇总结果以结构化面板展示，支持导出。
**Acceptance Criteria:**
- [x] 右侧抽屉式面板展示 Markdown 报告
- [x] PDF 导出（html2canvas 方式，支持中文）
- [x] 剪贴板复制

### FR-007: 前端组件集成 ✓
**Priority:** Must Have | **Status:** 完成
**Description:** App.tsx 使用组件化架构。
**Acceptance Criteria:**
- [x] App.tsx < 200 行（当前 174 行）
- [x] useAppState hook 封装所有状态
- [x] ResponseGrid、DebateSection、SummaryDrawer 独立组件

### FR-008: 后端 Service 层 ✓
**Priority:** Must Have | **Status:** 完成
**Description:** main.py 委托 Service 层处理业务逻辑。
**Acceptance Criteria:**
- [x] 6 个 Service（Session/Streaming/Debate/Summary/Admin/Expansion）
- [x] app.state 依赖注入
- [x] HealthChecker Protocol 修复

### FR-009: Admin 管理面板 ✓
**Priority:** Should Have | **Status:** 完成
**Description:** 管理员可配置模型、编辑模板、查看路由。
**Acceptance Criteria:**
- [x] ModelConfigPanel: 模型列表 + Key 更新 + 健康检查
- [x] PromptEditor: 模板列表 + 编辑 + 保存
- [x] RoutingConfig: 角色分配概览 + 统计
- [x] Admin API 端点

### FR-010: 安全防护 ✓
**Priority:** Must Have | **Status:** 完成
**Description:** 输入过滤、Key 隔离、输出审查。
**Acceptance Criteria:**
- [x] InputFilter: 10 种注入模式检测
- [x] 用户输入 `<user_input>` 标签隔离
- [x] API Key 日志脱敏 + 错误信息清洗
- [x] 汇总输出 sanitize_output

### FR-011: 容器化部署 ✓
**Priority:** Should Have | **Status:** 完成
**Description:** Docker 容器化一键启动。
**Acceptance Criteria:**
- [x] backend/Dockerfile + frontend/Dockerfile
- [x] docker-compose.yml（生产 + 开发模式）
- [x] Nginx SSE 反向代理

---

## Functional Requirements — 待实现（v2.0 遗留）

### FR-012: 会话持久化
**Priority:** Could Have | **Status:** 未开始
**Description:** 会话状态从内存 dict 迁移到 PostgreSQL，重启不丢失。
**Acceptance Criteria:**
- [ ] Repository Pattern 抽象层（InMemory + PostgreSQL 双实现）
- [ ] SQLAlchemy 2.0 ORM 数据模型
- [ ] Alembic 迁移脚本
- [ ] 向后兼容（切换实现无需改 API）

---

## Functional Requirements — 新增（v3.0）

### FR-013: 会话历史列表
**Priority:** Must Have
**Description:** 用户可浏览所有历史会话，查看标题、时间、参与模型。
**Acceptance Criteria:**
- [ ] 左侧边栏显示会话列表（按时间倒序）
- [ ] 每条显示：问题摘要、时间、模型数量、是否有辩论/汇总
- [ ] 点击切换到历史会话，完整恢复状态
- [ ] 支持删除会话
- [ ] 搜索历史会话（按关键词）

### FR-014: 会话分享
**Priority:** Should Have
**Description:** 生成分享链接，让其他人查看会话结果（只读）。
**Acceptance Criteria:**
- [ ] 生成 UUID 分享链接
- [ ] 分享页面展示完整会话（问题 + 模型回答 + 辩论 + 汇总）
- [ ] 分享链接可设置过期时间
- [ ] 无需登录即可查看

### FR-015: Token 用量统计
**Priority:** Must Have
**Description:** 实时统计每个模型、每个会话的 Token 消耗。
**Acceptance Criteria:**
- [ ] 每次模型调用记录 prompt_tokens 和 completion_tokens
- [ ] 模型卡片底部显示 Token 用量
- [ ] 会话级别汇总：总 Token、各模型占比
- [ ] Token 计数实时更新（流式输出中）

### FR-016: API 成本追踪
**Priority:** Should Have
**Description:** 根据 Token 用量和模型定价，估算 API 调用成本。
**Acceptance Criteria:**
- [ ] 可配置每个模型的单价（$/1M tokens）
- [ ] 实时显示当前会话累计成本
- [ ] 成本仪表盘：日/周/月维度汇总
- [ ] 成本预警：单会话超过阈值时提醒

### FR-017: 多轮辩论增强
**Priority:** Must Have
**Description:** 支持超过 1 轮的辩论，每轮可见前序轮次的全部内容。
**Acceptance Criteria:**
- [ ] 可配置辩论轮数（1-5 轮）
- [ ] 每轮自动注入前序所有轮次的输出
- [ ] 辩论时间轴按轮次折叠/展开
- [ ] 任意轮次可手动中断
- [ ] 每轮结束后显示「继续辩论」/「生成汇总」选择

### FR-018: 辩论策略配置
**Priority:** Should Have
**Description:** 可配置辩论的 Prompt 策略和模型行为。
**Acceptance Criteria:**
- [ ] 预设策略：自由辩论、批判性审查、保守辩护
- [ ] 可选：指定某模型为「主持人」，引导辩论方向
- [ ] 可选：指定某模型只做反驳，不输出初始回答
- [ ] 辩论策略保存到会话配置

### FR-019: 模型对比视图
**Priority:** Could Have
**Description:** 将多个模型对同一问题的回答并排对比，高亮差异。
**Acceptance Criteria:**
- [ ] 左右分栏对比两个模型的回答
- [ ] 差异部分高亮标记（新增/删除/修改观点）
- [ ] 支持单题多模型表格化对比（观点提取 + 评分）

### FR-020: 路由策略高级配置
**Priority:** Should Have
**Description:** 基于问题类型自动选择合适的模型组合。
**Acceptance Criteria:**
- [ ] 问题分类（技术/商业/创意/学术）
- [ ] 每类问题配置推荐模型组合
- [ ] 一键应用推荐组合
- [ ] 自定义规则：关键词 → 模型组合

### FR-021: 模型健康仪表盘
**Priority:** Should Have
**Description:** 实时展示各模型可用性、延迟、成功率趋势。
**Acceptance Criteria:**
- [ ] 仪表盘展示 7 个模型健康状态
- [ ] 延迟趋势图（最近 24 小时）
- [ ] 成功率统计（成功/超时/错误比例）
- [ ] 异常模型自动降级提示

### FR-022: 批量问答
**Priority:** Could Have
**Description:** 支持上传问题列表，批量执行多模型分析。
**Acceptance Criteria:**
- [ ] 支持上传 CSV/JSON 文件（问题列表）
- [ ] 串行执行每个问题，保存完整结果
- [ ] 导出批量报告（每个问题的汇总合并）

### FR-023: 快捷 Prompt 模板
**Priority:** Should Have
**Description:** 预设常用研究问题的 Prompt 模板，一键填充。
**Acceptance Criteria:**
- [ ] 模板列表：SWOT 分析、利弊对比、方案评估、趋势预测等
- [ ] 点击模板自动填充问题输入框
- [ ] 支持自定义模板并保存
- [ ] 模板可包含变量占位符（如 `{topic}`）

---

## Non-Functional Requirements

### NFR-001: Performance - 首字延迟
**Priority:** Must Have
**Description:** 用户提问后，首个模型的首个 token 在 3 秒内到达。
**Acceptance Criteria:**
- [ ] P95 首字延迟 < 3s
**Rationale:** 用户等待体验的关键指标

### NFR-002: Performance - 并发容量
**Priority:** Must Have
**Description:** 系统支持 7 个模型同时并发流式输出，无阻塞。
**Acceptance Criteria:**
- [ ] 7 模型并发无阻塞
- [ ] 10 模型并发无阻塞（扩容上限）
- [ ] 内存占用 < 4GB

### NFR-003: Security - API Key 隔离 ✓
**Priority:** Must Have | **Status:** 完成
**Description:** API Key 永远不暴露给前端。
**Acceptance Criteria:**
- [x] 前端网络面板看不到任何 API Key
- [x] 日志中 API Key 显示为脱敏格式
- [x] 错误响应不包含 Key 信息

### NFR-004: Compatibility - 浏览器支持
**Priority:** Should Have
**Description:** 支持主流现代浏览器。
**Acceptance Criteria:**
- [ ] Chrome 90+ / Firefox 90+ / Edge 90+ / Safari 15+

### NFR-005: Maintainability - 模块解耦 ✓
**Priority:** Must Have | **Status:** 基本完成
**Description:** 后端入口文件 < 300 行，前端入口文件 < 200 行。
**Acceptance Criteria:**
- [x] App.tsx 职责仅为布局和组件编排（174 行）
- [x] Service 层封装业务逻辑
- [ ] main.py < 300 行（当前 417 行，待进一步精简）

### NFR-006: Reliability - 降级容错
**Priority:** Should Have
**Description:** 单个模型失败不影响整体会话。
**Acceptance Criteria:**
- [ ] 模型超时自动跳过
- [ ] 错误在对应模型卡片显示
- [ ] 会话不因单模型失败而中断

### NFR-007: Data - 会话持久化可靠性
**Priority:** Must Have
**Description:** 会话数据持久化后，服务重启不丢失。
**Acceptance Criteria:**
- [ ] PostgreSQL 写入确认后才返回成功
- [ ] 重启后 100% 恢复最近 1000 条会话
- [ ] 数据库连接失败时降级为内存模式并提示

### NFR-008: Performance - 历史查询
**Priority:** Should Have
**Description:** 会话历史列表加载时间 < 500ms，支持分页。
**Acceptance Criteria:**
- [ ] 首页加载 < 500ms（分页 20 条）
- [ ] 搜索响应 < 1s
- [ ] 会话详情加载 < 1s

---

## Epics

### EPIC-001: 集成缝合 ✓ (v2.0)
**Status:** 完成
**Description:** 将已实现但闲置的模块正确接入主流程。
**Functional Requirements:** FR-002, FR-004, FR-007, FR-008
**Story Count:** 8 stories (all completed)

### EPIC-002: 安全加固 ✓ (v2.0)
**Status:** 完成
**Description:** 输入过滤、Key 隔离、输出审查。
**Functional Requirements:** FR-010
**Story Count:** 2 stories (all completed)

### EPIC-003: Admin 管理 ✓ (v2.0)
**Status:** 完成
**Description:** Admin 面板接入 + 后端 API。
**Functional Requirements:** FR-009
**Story Count:** 2 stories (all completed)

### EPIC-004: 部署 (v2.0)
**Status:** 部分完成
**Description:** Docker 容器化 + PostgreSQL 持久化。
**Functional Requirements:** FR-011, FR-012
**Story Count Estimate:** 2 stories (1 completed, 1 remaining)

### EPIC-005: 会话历史与持久化 (v3.0 NEW)
**Description:** 将 AI Agora 从单次会话工具升级为可持续的研究助手。
**Functional Requirements:** FR-012, FR-013, FR-014
**Story Count Estimate:** 6-8 stories
**Priority:** Must Have
**Business Value:** 研究成果可回溯、可分享，是个人研究助手的核心能力。

### EPIC-006: Token 计费与成本追踪 (v3.0 NEW)
**Description:** 可视化 Token 用量和 API 成本。
**Functional Requirements:** FR-015, FR-016
**Story Count Estimate:** 4-5 stories
**Priority:** Must Have
**Business Value:** 用户掌握 API 开支，避免意外账单。对个人使用者尤其重要。

### EPIC-007: 多轮辩论增强 (v3.0 NEW)
**Description:** 支持多轮辩论、策略配置、对比视图。
**Functional Requirements:** FR-017, FR-018, FR-019
**Story Count Estimate:** 5-7 stories
**Priority:** Must Have
**Business Value:** 多轮辩论是产品核心差异点，直接提升决策质量。

### EPIC-008: 模型管理与路由 (v3.0 NEW)
**Description:** 智能模型路由、健康仪表盘、快捷模板。
**Functional Requirements:** FR-020, FR-021, FR-023
**Story Count Estimate:** 4-6 stories
**Priority:** Should Have
**Business Value:** 降低使用门槛，自动化模型选择。

### EPIC-009: 批量处理 (v3.0 NEW)
**Description:** 批量问答和导出。
**Functional Requirements:** FR-022
**Story Count Estimate:** 2-3 stories
**Priority:** Could Have
**Business Value:** 研究场景中常需要批量分析多个问题。

---

## User Personas

### Persona 1: 研究者（Researcher）— 主要用户
- **角色:** 研究员、分析师、产品经理
- **需求:** 对复杂问题获取多角度分析，追踪研究成本
- **行为:** 提问 → 查看多模型回答 → 多轮辩论 → 汇总报告 → 导出/分享 → 浏览历史
- **痛点:** 记不住上次问了什么、不知道花了多少钱

### Persona 2: 系统管理员（Admin）
- **角色:** 技术运维（通常是研究者本人）
- **需求:** 配置 API Key、管理模型、监控健康状态
- **行为:** Admin 面板 → 更新 Key → 检查健康 → 调整路由

---

## User Flows

### Flow 1: 完整研究流程（核心路径）
1. 用户输入问题（或使用 Prompt 模板）
2. 选择 3-7 个模型（或使用推荐组合）
3. 点击提交，模型并发流式输出
4. 阅读各模型回答，查看 Token 用量
5. （可选）扩容更多模型
6. 点击「开启辩论」→ 第 1 轮辩论
7. 点击「继续辩论」→ 第 2 轮辩论
8. 点击「生成汇总」
9. 查看结构化报告，导出 PDF
10. 会话自动保存到历史列表

### Flow 2: 历史回顾
1. 打开左侧边栏会话列表
2. 搜索或浏览历史会话
3. 点击恢复完整会话状态
4. （可选）生成分享链接

### Flow 3: 成本管理
1. 查看顶部成本仪表盘（日/周/月）
2. 点击具体会话查看 Token 明细
3. 设置成本预警阈值

---

## Dependencies

### Internal Dependencies
- 7 个 ModelAdapter（OpenAI, Anthropic, Google, GLM, MiniMax, Kimi + Proxy）
- Service 层架构（Session/Streaming/Debate/Summary/Admin）
- PostgreSQL（新增）

### External Dependencies
- 智谱AI GLM API
- MiniMax API
- Kimi API
- 代理 API (cc.580ai.net) — Claude x3 + GPT-5.4
- 各模型 API 定价信息（用于成本计算）

---

## Assumptions

1. 个人使用，无多租户需求
2. MVP 阶段不需要用户认证（本地部署信任环境）
3. PostgreSQL 作为唯一持久化存储
4. API 定价由用户手动配置（默认使用官方公开价格）
5. 分享链接无需登录，但有有效期

---

## Out of Scope

- 用户认证与权限管理
- 多租户隔离
- 移动端原生适配
- WebSocket 降级（SSE 足够）
- 国际化（仅中文）
- 实时协作（多用户同时编辑）

---

## Open Questions

1. 是否需要「收藏」功能来标记重要会话？
2. 批量问答是否需要队列和进度显示？
3. 分享链接是否需要密码保护？
4. 成本数据是否需要导出为 CSV？

---

## Approval & Sign-off

### Stakeholders
- joe (Product Owner + Developer)

### Approval Status
- [ ] Product Owner

---

## Revision History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-03-16 | AI Planner | Initial PRD (BMAD Phase 1) |
| 2.0 | 2026-04-20 | BMAD PM | 基于代码分析的全面重写 |
| 3.0 | 2026-04-23 | BMAD PM | v2.0 Sprint 完成后更新，新增会话历史/计费/多轮辩论/模型管理 |

---

## Appendix A: Requirements Traceability Matrix

| Epic ID | Epic Name | Functional Requirements | Status |
|---------|-----------|-------------------------|--------|
| EPIC-001 | 集成缝合 | FR-002, FR-004, FR-007, FR-008 | ✓ 完成 |
| EPIC-002 | 安全加固 | FR-010 | ✓ 完成 |
| EPIC-003 | Admin 管理 | FR-009 | ✓ 完成 |
| EPIC-004 | 部署 | FR-011, FR-012 | 50% |
| EPIC-005 | 会话历史与持久化 | FR-012, FR-013, FR-014 | 新增 |
| EPIC-006 | Token 计费与成本 | FR-015, FR-016 | 新增 |
| EPIC-007 | 多轮辩论增强 | FR-017, FR-018, FR-019 | 新增 |
| EPIC-008 | 模型管理与路由 | FR-020, FR-021, FR-023 | 新增 |
| EPIC-009 | 批量处理 | FR-022 | 新增 |

## Appendix B: Prioritization Summary

| Priority | Existing FRs | New FRs | Total |
|----------|-------------|---------|-------|
| Must Have | 8 (all complete) | FR-013, FR-015, FR-017 | 11 |
| Should Have | 3 (all complete) | FR-014, FR-016, FR-018, FR-020, FR-021, FR-023 | 9 |
| Could Have | 1 (FR-012) | FR-019, FR-022 | 3 |

---

**This document was created using BMAD Method v6 - Phase 2 (Planning)**

*Next: Run `/architecture` to update architecture for v3.0 requirements.*
