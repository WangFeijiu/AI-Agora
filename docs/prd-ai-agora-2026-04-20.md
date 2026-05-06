# Product Requirements Document: AI Agora

**Date:** 2026-04-20
**Author:** joe
**Version:** 2.0
**Project Type:** Web Application
**Project Level:** 2
**Status:** In Progress (MVP Complete, Enhancement Phase)

---

## Document Overview

本 PRD 基于 AI Agora 代码库实际分析结果（86 文件, 21,674 LOC），反映产品真实状态与增强方向。

---

## Executive Summary

AI Agora 是一个多模型协作决策平台，让多个大语言模型并发回答同一个问题，进行可控辩论，最终由 Meta-Model 汇总生成结构化决策建议。

**当前状态：** MVP 功能可用（7 模型并发流式输出、辩论、汇总），但存在严重的集成断裂问题 — 后端 streaming/summary/admin 模块和前端 14 个组件已完整实现但未接入主流程。

**核心目标：** 消除集成断裂，将已有模块正确接入，使系统达到生产就绪状态。

---

## Product Goals

### Business Objectives

1. **多视角决策** — 将"问一个 AI"升级为"召开 AI 委员会"，获取多样化观点
2. **冲突可视化** — 暴露模型间的分歧与共识，辅助用户做出明智决策
3. **结构化输出** — 自动生成包含共识/冲突/风险/建议的分析报告

### Success Metrics

- 用户能在 3 秒内看到首个模型输出
- 7 个模型同时并发无阻塞
- 辩论流程端到端可用（触发→辩论→汇总→导出）
- 单次完整会话（提问→辩论→汇总）< 5 分钟

---

## Functional Requirements

### FR-001: 多模型并发回答
**Priority:** Must Have (已实现)
**Description:** 用户提问后，7 个模型同时流式输出回答。
**Acceptance Criteria:**
- [x] 7 个模型（GLM-4-Flash, MiniMax, Kimi, Claude x3, GPT-5.4）并发流式输出
- [x] 每个 ModelAdapter 实现 stream_generate、generate、health_check
- [x] SSE 事件包含 model:stream:start/chunk/end 三种类型
- [x] 单模型超时 30s 自动取消，不影响其他模型
**Current Status:** main.py 中直接实现，未使用 ConcurrentScheduler 模块

### FR-002: 流式 SSE 传输
**Priority:** Must Have (已实现)
**Description:** 所有模型输出通过 Server-Sent Events 实时推送到前端。
**Acceptance Criteria:**
- [x] SSE 通道复用，单连接多路传输
- [x] 状态变更事件（idle→multi_gen→debating→summarizing→completed）
- [x] 错误事件包含 modelId 和错误详情
- [x] 心跳保持连接活跃
**Current Status:** main.py 手动拼 SSE 字符串。SSEStream/StreamMux/StreamResume 模块已完整实现（264+269+329 行）但未接入。

### FR-003: 辩论模式
**Priority:** Must Have (已实现)
**Description:** 模型之间基于彼此的回答进行辩论反驳。
**Acceptance Criteria:**
- [x] 支持顺序辩论模式（Sequential）
- [x] 支持并发辩论模式（Concurrent）
- [x] 上下文注入：所有模型看到所有先前的输出
- [x] 用户可随时中断辩论
- [x] 辩论轮次可视化展示
**Current Status:** DebateController + ContextBuilder + InterruptHandler 完整实现（618+321+281 行），已接入 main.py。

### FR-004: Meta-Model 汇总
**Priority:** Must Have (部分实现)
**Description:** 辩论结束后，由一个模型汇总所有观点，生成结构化报告。
**Acceptance Criteria:**
- [x] 汇总报告包含：共识点、冲突点、风险提示、推荐方案
- [x] 报告以 Markdown 格式输出
- [ ] 使用 SummaryAggregator 收集所有模型输出
- [ ] 使用 StructuredParser 解析结构化内容
- [ ] 使用 SummaryPromptInjector 注入汇总 Prompt
**Current Status:** /summary 端点硬编码 Prompt 和 MiniMax 模型，未使用 summary/ 模块（Aggregator 314行 + Parser 529行 + PromptInjector 273行已实现但闲置）。

### FR-005: 动态扩容
**Priority:** Should Have (已实现)
**Description:** 用户可在单模型回答后，动态添加更多模型加入会话。
**Acceptance Criteria:**
- [x] 点击 MagicButton 触发扩容
- [x] ModelSelector 多选新模型
- [x] 新模型自动注入已有上下文
- [x] 最大支持 10 个模型并发
**Current Status:** 基本流程可用。ExpansionEventHandler（299行）已实现但未接入。

### FR-006: 分析报告展示与导出
**Priority:** Must Have (部分实现)
**Description:** 汇总结果以结构化面板展示，支持导出。
**Acceptance Criteria:**
- [x] 右侧抽屉式面板展示报告
- [x] 共识点（绿色）、冲突点（红色）、风险提示（黄色）、建议（蓝色）分区
- [x] Markdown 导出
- [x] PDF 导出
- [ ] PDF 支持中文字体
- [ ] 前端 App.tsx 使用 AnalysisDrawer/AnalysisReport/ExportButton 组件
**Current Status:** AnalysisDrawer(308行)、AnalysisReport(519行)、ExportButton(444行) 组件已完整实现但未接入 App.tsx。PDF 导出不支持中文。

### FR-007: 前端组件集成
**Priority:** Must Have (未实现)
**Description:** App.tsx (1100行) 应使用已实现的 14 个组件，而非内联重写。
**Acceptance Criteria:**
- [ ] App.tsx 使用 ModelCard 组件渲染模型输出（当前内联 ReactMarkdown）
- [ ] App.tsx 使用 DebateTimeline + RebuttalCard 渲染辩论（当前内联实现）
- [ ] App.tsx 使用 DebateControls 组件控制辩论（当前内联按钮）
- [ ] App.tsx 使用 AnalysisDrawer + AnalysisReport + ExportButton 展示报告
- [ ] App.tsx 使用 ModelSelector 组件选择模型
- [ ] App.tsx 使用 MagicButton 组件触发扩容
- [ ] 消除 debug 代码（window.debugDebate）
- [ ] 消除 alert() 调用，使用 Toast 通知
**Current Status:** 14 个组件全部可用，但 App.tsx 全部内联重写。

### FR-008: 后端模块集成
**Priority:** Must Have (未实现)
**Description:** main.py 应使用 streaming/summary/admin 模块，而非手动实现。
**Acceptance Criteria:**
- [ ] SSE 流使用 SSEStream + StreamMux（替换手动拼字符串）
- [ ] 汇总使用 SummaryAggregator + StructuredParser + SummaryPromptInjector
- [ ] 健康检查使用 HealthChecker 模块
- [ ] API Key 管理使用 SecretManager（加密存储）
- [ ] 模型路由使用 RoleAssigner
- [ ] 扩容使用 ExpansionEventHandler
- [ ] 修复 HealthChecker 接口不匹配（generate_stream → stream_generate）
**Current Status:** 6 个模块完整实现但闲置。main.py 是 1048 行的单体文件。

### FR-009: Admin 管理面板
**Priority:** Should Have (组件已实现，未接入)
**Description:** 管理员可配置 API Key、编辑 Prompt 模板、设置模型路由策略。
**Acceptance Criteria:**
- [x] ModelConfigPanel: 模型 API Key CRUD + 健康状态展示
- [x] PromptEditor: Monaco 编辑器 + 模板版本管理
- [x] RoutingConfig: 拖拽排序 + 角色分配（generator/summarizer/both）
- [ ] App.tsx 的 Admin Modal 使用这三个组件（当前是硬编码 stub）
- [ ] 后端 API 端点支持 Admin CRUD 操作
**Current Status:** 前端三个组件完整（302+343+384 行），后端 admin 模块完整，但两端均未接入主流程。

### FR-010: 安全防护
**Priority:** Must Have (未实现)
**Description:** 防御 Prompt 注入、API Key 泄露、XSS 攻击。
**Acceptance Criteria:**
- [ ] 输入过滤：检测高风险关键词
- [ ] Prompt 隔离：用户输入包裹在 `<user_input>` 标签内
- [ ] 输出审查：过滤系统级敏感信息
- [ ] API Key 日志脱敏（sk-***abc 格式）
- [ ] react-markdown 禁止 rehypeRaw
- [ ] CORS 限制为前端 origin

### FR-011: 容器化部署
**Priority:** Should Have (未实现)
**Description:** Docker 容器化，支持一键启动全栈应用。
**Acceptance Criteria:**
- [ ] 后端 Dockerfile（Python 3.11 slim）
- [ ] 前端 Dockerfile（Nginx alpine）
- [ ] docker-compose.yml 一键启动
- [ ] .env 注入环境变量

### FR-012: 会话持久化
**Priority:** Could Have (未实现)
**Description:** 会话状态从内存 dict 迁移到 PostgreSQL。
**Acceptance Criteria:**
- [ ] Repository Pattern 抽象层
- [ ] SQLAlchemy 2.0 ORM 数据模型
- [ ] Alembic 迁移脚本
- [ ] 向后兼容（现有 API 行为不变）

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
**Description:** 系统支持 10 个模型同时并发流式输出，无阻塞。
**Acceptance Criteria:**
- [ ] 7 模型并发无阻塞
- [ ] 10 模型并发无阻塞（扩容上限）
- [ ] 内存占用 < 4GB
**Rationale:** 核心产品承诺

### NFR-003: Security - API Key 隔离
**Priority:** Must Have
**Description:** API Key 永远不暴露给前端，所有模型调用走后端代理。
**Acceptance Criteria:**
- [ ] 前端网络面板看不到任何 API Key
- [ ] 日志中 API Key 显示为脱敏格式
- [ ] 错误响应不包含 Key 信息
**Rationale:** 安全红线

### NFR-004: Compatibility - 浏览器支持
**Priority:** Should Have
**Description:** 支持主流现代浏览器。
**Acceptance Criteria:**
- [ ] Chrome 90+
- [ ] Firefox 90+
- [ ] Edge 90+
- [ ] Safari 15+
**Rationale:** SSE 在所有现代浏览器中原生支持

### NFR-005: Maintainability - 模块解耦
**Priority:** Must Have
**Description:** 后端入口文件 < 300 行，前端入口文件 < 200 行。业务逻辑委托给模块。
**Acceptance Criteria:**
- [ ] main.py 职责仅为路由定义和依赖注入
- [ ] App.tsx 职责仅为布局和组件编排
- [ ] 无跨层直接调用
**Rationale:** 当前 main.py 1048行 + App.tsx 1100行 的单体结构无法维护

### NFR-006: Reliability - 降级容错
**Priority:** Should Have
**Description:** 单个模型失败不影响整体会话。
**Acceptance Criteria:**
- [ ] 模型超时自动跳过
- [ ] 错误在对应模型卡片显示
- [ ] 会话状态不进入 ERROR
**Rationale:** 7 个外部 API 不可能 100% 可用

---

## Epics

### EPIC-001: 集成缝合（Integration Stitching）
**Description:** 将已实现但闲置的模块正确接入 main.py 和 App.tsx，消除集成断裂。
**Functional Requirements:** FR-002, FR-004, FR-007, FR-008
**Story Count Estimate:** 5-8 stories
**Priority:** Must Have
**Business Value:** 这是当前最大瓶颈。模块已全部实现，只需接入即可大幅提升系统质量。

### EPIC-002: 安全加固（Security Hardening）
**Description:** 实现 Prompt 注入防御、API Key 安全、XSS 防护。
**Functional Requirements:** FR-010
**Story Count Estimate:** 3-4 stories
**Priority:** Must Have
**Business Value:** 生产环境必须。

### EPIC-003: Admin 管理系统
**Description:** 将已实现的 Admin 组件和后端模块接入主流程。
**Functional Requirements:** FR-009
**Story Count Estimate:** 3-4 stories
**Priority:** Should Have
**Business Value:** 让管理员自助配置，无需改代码。

### EPIC-004: 部署与持久化
**Description:** Docker 容器化 + PostgreSQL 会话持久化。
**Functional Requirements:** FR-011, FR-012
**Story Count Estimate:** 4-6 stories
**Priority:** Should Have
**Business Value:** 从单机开发走向可部署的生产系统。

---

## User Personas

### Persona 1: 决策者（Decision Maker）
- **角色:** 研究员、分析师、产品经理
- **需求:** 对复杂问题获取多角度分析
- **行为:** 提问 → 查看多模型回答 → 触发辩论 → 阅读汇总报告 → 导出

### Persona 2: 系统管理员（Admin）
- **角色:** 技术运维
- **需求:** 配置 API Key、管理模型、调整 Prompt
- **行为:** 打开 Admin 面板 → 添加/编辑 Key → 检查健康状态 → 调整路由策略

---

## User Flows

### Flow 1: 完整决策流程（核心路径）
1. 用户输入问题
2. 选择 3-7 个模型
3. 点击提交，7 模型并发流式输出
4. 阅读各模型回答
5. （可选）点击 MagicButton 扩容更多模型
6. 点击「开启辩论」
7. 模型互相反驳（2-3 轮）
8. 点击「生成汇总」
9. 右侧面板展开结构化报告
10. 导出 PDF 或 Markdown

### Flow 2: 快速单模型查询
1. 用户输入问题
2. 选择 1 个模型
3. 查看回答后直接结束

### Flow 3: Admin 配置
1. 点击 Admin 按钮
2. 管理 API Key（增删改查）
3. 编辑 Prompt 模板
4. 调整模型路由策略

---

## Dependencies

### Internal Dependencies
- 7 个 ModelAdapter（OpenAI, Anthropic, Google, GLM, MiniMax, Kimi + Proxy）
- 代理服务 cc.580ai.net（Claude x3 + GPT-5.4）
- Zustand 状态管理
- Framer Motion 动画库

### External Dependencies
- 智谱AI GLM API (open.bigmodel.cn)
- MiniMax API (api.minimax.chat)
- Kimi API (api.kimi.com)
- 代理 API (cc.580ai.net)
- 各服务 API Key 有效性和余额

---

## Assumptions

1. 用户使用现代浏览器（Chrome/Firefox/Edge/Safari 最新版）
2. API Key 有效且有足够余额
3. 单用户使用（无多租户需求）
4. MVP 阶段不需要用户认证
5. 开发环境为 Windows 11 + Git Bash

---

## Out of Scope

- 用户认证与权限管理
- 多租户隔离
- 移动端适配（P2）
- WebSocket 降级（SSE 足够）
- 国际化（仅中文）
- 深色模式完善（基础支持）

---

## Open Questions

1. 是否需要模型输出的 Token 计费统计？
2. 是否需要会话历史浏览功能？
3. 代理服务 cc.580ai.net 的稳定性如何保障？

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

---

## Appendix A: Requirements Traceability Matrix

| Epic ID | Epic Name | Functional Requirements | Story Count (Est.) |
|---------|-----------|-------------------------|-------------------|
| EPIC-001 | 集成缝合 | FR-002, FR-004, FR-007, FR-008 | 5-8 |
| EPIC-002 | 安全加固 | FR-010 | 3-4 |
| EPIC-003 | Admin 管理 | FR-009 | 3-4 |
| EPIC-004 | 部署与持久化 | FR-011, FR-012 | 4-6 |

---

## Appendix B: Prioritization Details

| Priority | Count | FRs |
|----------|-------|-----|
| Must Have | 7 | FR-001, FR-002, FR-003, FR-004, FR-006, FR-007, FR-008, FR-010 |
| Should Have | 4 | FR-005, FR-009, FR-011 |
| Could Have | 1 | FR-012 |

---

**This document was created using BMAD Method v6 - Phase 2 (Planning)**

*Next: Run `/architecture` to design system architecture based on these requirements.*
