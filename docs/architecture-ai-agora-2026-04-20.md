# System Architecture: AI Agora

**Date:** 2026-04-20
**Architect:** joe
**Version:** 2.0
**Project Type:** Web Application
**Project Level:** 2
**Status:** Draft

---

## Document Overview

本文档基于 AI Agora 代码库实际分析（86 文件, 21,674 LOC），定义系统架构现状、目标架构和迁移路径。

**Related Documents:**
- PRD v2.0: `docs/prd-ai-agora-2026-04-20.md`

---

## Executive Summary

AI Agora 采用**分层模块化单体架构**（Layered Modular Monolith），后端 FastAPI + 前端 React。模块设计优秀但存在严重的集成断裂 — main.py (1048行) 和 App.tsx (1100行) 绕过了所有已实现的模块，手动内联实现。

**核心架构问题：** 代码库中有 6 个完整实现的后端模块（streaming/summary/admin/expansion/health/role）和 14 个前端组件完全闲置。这不是"缺少功能"，而是"功能未接入"。

**目标：** 通过依赖注入和路由重构，将 main.py 缩减至 <300 行路由层，将 App.tsx 缩减至 <200 行编排层，业务逻辑委托给已有模块。

---

## Architectural Drivers

| Driver | NFR | 影响范围 |
|--------|-----|---------|
| 模块解耦 | NFR-005 | main.py/App.tsx 重构 |
| API Key 隔离 | NFR-003 | 安全架构 |
| 首字延迟 < 3s | NFR-001 | SSE 流式传输 |
| 10 模型并发 | NFR-002 | 异步调度 |
| 降级容错 | NFR-006 | 错误处理策略 |

---

## System Overview

### High-Level Architecture

**目标架构（修复后）：**

```
┌─────────────────────────────────────────────────────────┐
│                   Frontend (React + Vite)                 │
│                                                          │
│  App.tsx (<200行，纯编排)                                  │
│  ├── QuestionForm         (提问 + 模型选择)                │
│  ├── ModelCardGrid        (使用 GridLayout + ModelCard)    │
│  ├── DebateSection        (使用 DebateTimeline + Controls) │
│  ├── SummaryDrawer        (使用 AnalysisDrawer + Report)   │
│  ├── ExpandButton         (使用 MagicButton + Selector)    │
│  └── AdminPanel           (使用 ModelConfig + PromptEditor)│
│                                                          │
│  Zustand Store ← useSSE Hook ← EventSource                │
└────────────────────────┬────────────────────────────────┘
                         │ SSE (EventSource)
┌────────────────────────┼────────────────────────────────┐
│                Backend (FastAPI)                          │
│                                                          │
│  main.py (<300行，纯路由)              ← 重构目标          │
│  ├── /api/session        → SessionService                 │
│  ├── /api/session/{id}/stream → StreamingService          │
│  ├── /api/session/{id}/debate → DebateService             │
│  ├── /api/session/{id}/summary → SummaryService           │
│  ├── /api/session/{id}/expand → ExpansionService          │
│  └── /api/admin/*       → AdminService                    │
│                                                          │
│  ┌────────────────────────────────────────────────────┐   │
│  │              Service Layer (新增)                    │   │
│  │  SessionService  StreamingService  DebateService    │   │
│  │  SummaryService  ExpansionService  AdminService     │   │
│  └────────────────────┬───────────────────────────────┘   │
│                       │ 调用                              │
│  ┌────────────────────┼───────────────────────────────┐   │
│  │         已有模块（直接复用）                          │   │
│  │  SSEStream+Mux   ConcurrentScheduler               │   │
│  │  SummaryAggregator StructuredParser                 │   │
│  │  DebateController ContextBuilder                    │   │
│  │  InterruptHandler  ExpansionHandler                 │   │
│  │  HealthChecker    RoleAssigner    SecretManager     │   │
│  └────────────────────┬───────────────────────────────┘   │
│                       │ 适配器接口                         │
│  ┌────────────────────┼───────────────────────────────┐   │
│  │              Adapter Layer                          │   │
│  │  OpenAIAdapter  AnthropicAdapter  GoogleAdapter     │   │
│  │  GLMAdapter     MiniMaxAdapter     KimiAdapter      │   │
│  └────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────┘
```

### Current vs Target

| 层 | 当前状态 | 目标状态 |
|----|---------|---------|
| main.py | 1048行单体，手动拼SSE | <300行路由层，委托Service |
| App.tsx | 1100行单体，内联所有UI | <200行编排层，使用组件库 |
| Streaming | 手动 `yield f"event:..."` | SSEStream + StreamMux |
| Summary | 硬编码 prompt + MiniMax | SummaryAggregator + Parser + PromptInjector |
| Admin | SecretManager 占位 | 完整 CRUD API + 前端组件 |
| Health | HealthChecker 未接入 | 定时检查 + 状态路由 |

### Architecture Pattern

**Pattern:** Layered Modular Monolith (分层模块化单体)

**Rationale:**
- Level 2 项目不需要微服务
- 单人开发，单体部署最简单
- 模块边界清晰（已有），只需正确连接
- 异步 FastAPI 足以满足并发需求

---

## Technology Stack

### Frontend

**Choice:** React 18 + TypeScript + Vite 5 + Tailwind CSS 3

| 技术 | 用途 | 理由 |
|------|------|------|
| React 18 | UI 框架 | 组件库已全部用 React 实现 |
| TypeScript | 类型安全 | 已有完整类型定义（5个文件） |
| Vite 5 | 构建工具 | 快速 HMR，已配置 |
| Tailwind CSS | 样式 | 已使用，响应式网格 |
| Zustand | 状态管理 | 已实现 store + SSE dispatcher |
| Framer Motion | 动画 | 已用于 DebateTimeline/AnalysisDrawer |
| react-markdown | Markdown 渲染 | 已用于 ModelCard/AnalysisReport |
| jspdf | PDF 导出 | 已实现，需加 CJK 字体 |

### Backend

**Choice:** FastAPI (Python 3.11+) + asyncio + httpx

| 技术 | 用途 | 理由 |
|------|------|------|
| FastAPI | Web 框架 | 原生 async，SSE 支持 |
| httpx | HTTP 客户端 | 异步流式，所有适配器已用 |
| pydantic | 数据验证 | 已用于 request models |
| cryptography | Key 加密 | SecretManager 已用 Fernet |
| uvicorn | ASGI 运行时 | 已配置 |

### Database (Phase 2)

**Choice:** PostgreSQL 15 + SQLAlchemy 2.0 + asyncpg

| 技术 | 用途 | 理由 |
|------|------|------|
| PostgreSQL | 会话持久化 | 结构化数据，JSONB 支持 |
| SQLAlchemy 2.0 | ORM | 异步支持，类型安全 |
| asyncpg | 异步驱动 | 配合 FastAPI async |
| alembic | 迁移 | 数据模型版本管理 |

**Current:** 内存 dict (`sessions: Dict[str, dict]`)
**Target:** Repository Pattern + PostgreSQL

### Infrastructure

| 技术 | 用途 | 阶段 |
|------|------|------|
| Docker | 容器化 | Phase 1 |
| Nginx | 反向代理 + 静态资源 | Phase 1 |
| .env | 环境变量管理 | 当前 |

---

## System Components

### Component 1: Router Layer (main.py)

**Purpose:** HTTP 路由定义 + 依赖注入，不包含业务逻辑

**Responsibilities:**
- FastAPI app 初始化
- CORS 中间件配置
- 路由端点定义
- Service 实例注入（通过 FastAPI Depends）
- SSE StreamingResponse 包装

**Target:** <300 行

**Dependencies:** 所有 Service 层组件

**FRs:** FR-001 ~ FR-012（路由入口）

---

### Component 2: Streaming Service

**Purpose:** 管理 SSE 流的生命周期

**Responsibilities:**
- 使用 SSEStream 创建 SSE 连接
- 使用 StreamMux 多路复用模型流
- 使用 StreamResume 支持断点续传
- 心跳保持连接

**已实现模块（直接复用）：**
- `streaming/sse_stream.py` (264行) — SSEStream
- `streaming/multiplexer.py` (269行) — StreamMux
- `streaming/resume.py` (329行) — MessageCache + StreamResume

**Current Issue:** main.py 手动 `yield f"event: {event}\ndata: {json}"` 拼接

**Target:** `StreamingService.stream_session()` 内部调用 SSEStream + StreamMux

**FRs:** FR-002

---

### Component 3: Debate Service

**Purpose:** 编排辩论流程

**Responsibilities:**
- 调用 DebateController 启动辩论
- 调用 ContextBuilder 构建辩论上下文
- 管理 InterruptHandler 中断信号
- 流式输出辩论轮次

**已实现模块（已接入）：**
- `debate/controller.py` (618行) — DebateController
- `debate/context_builder.py` (321行) — ContextBuilder
- `debate/interrupt.py` (281行) — InterruptHandler

**Status:** 已正确接入 main.py，是唯一完整集成的模块

**FRs:** FR-003

---

### Component 4: Summary Service

**Purpose:** Meta-Model 汇总管线

**Responsibilities:**
- 使用 SummaryAggregator 收集所有模型输出
- 使用 SummaryPromptInjector 生成结构化 Prompt
- 使用 StructuredParser 解析输出为结构化报告
- 质量评分（0-10）

**已实现模块（未接入）：**
- `summary/aggregator.py` (314行) — SummaryAggregator
- `summary/prompt_injector.py` (273行) — SummaryPromptInjector
- `summary/parser.py` (529行) — StructuredParser

**Current Issue:** `/summary` 端点硬编码 prompt，只用 MiniMax，不经过解析

**FRs:** FR-004

---

### Component 5: Session Service

**Purpose:** 会话生命周期管理

**Responsibilities:**
- 调用 DynamicScaler 创建/管理会话
- 使用 ExpansionEventHandler 处理扩容
- 会话状态查询
- 使用 RoleAssigner 路由模型角色

**已实现模块（部分接入）：**
- `core/scaler.py` (340行) — DynamicScaler
- `core/scheduler.py` (258行) — ConcurrentScheduler
- `core/expansion.py` (299行) — ExpansionEventHandler
- `admin/role_assigner.py` (312行) — RoleAssigner

**Current Issue:** DynamicScaler 已接入，但 ExpansionEventHandler 和 RoleAssigner 未使用

**FRs:** FR-001, FR-005

---

### Component 6: Admin Service

**Purpose:** 后台管理 API

**Responsibilities:**
- API Key 加密 CRUD（SecretManager）
- 模型健康检查（HealthChecker）
- Prompt 模板管理（PromptTemplateAPI + TemplateVersioning）
- 模型角色路由（RoleAssigner）

**已实现模块（未接入）：**
- `admin/secret_manager.py` (216行)
- `admin/health_checker.py` (218行) — **需修复接口不匹配**
- `admin/prompt_template_api.py` (266行)
- `admin/template_versioning.py` (277行)
- `admin/role_assigner.py` (312行)

**Critical Fix:** HealthChecker 的 Protocol 定义 `generate_stream()` 应改为 `stream_generate()` 以匹配适配器接口

**FRs:** FR-009

---

### Component 7: Security Layer

**Purpose:** 输入输出安全防护

**Responsibilities:**
- 输入过滤（高风险关键词检测）
- Prompt 隔离（`<user_input>` 标签包裹）
- 输出审查（过滤系统级敏感信息）
- API Key 日志脱敏

**Status:** 新增模块，需要实现

**Location:** `backend/security/` (input_filter.py, output_sanitizer.py, key_manager.py)

**FRs:** FR-010

---

### Component 8: Frontend Component Library

**Purpose:** 可复用 UI 组件集

**已实现组件（14个，未接入 App.tsx）：**

| 组件 | 行数 | 功能 |
|------|------|------|
| GridLayout | 156 | 响应式网格布局 |
| ModelCard | 240 | 模型输出卡片 |
| StreamRenderer | 253 | 打字机效果渲染 |
| DebateTimeline | 287 | 辩论时间轴 |
| RebuttalCard | 262 | 反驳卡片 |
| DebateControls | 412 | 辩论控制面板 |
| MagicButton | 83 | 扩容触发按钮 |
| ModelSelector | 332 | 模型选择器 |
| ExpandFeature | 256 | 扩容集成包装 |
| AnalysisDrawer | 308 | 分析面板抽屉 |
| AnalysisReport | 519 | 结构化报告展示 |
| ExportButton | 444 | PDF/MD/剪贴板导出 |
| ModelConfigPanel | 302 | 模型配置管理 |
| PromptEditor | 343 | Prompt 模板编辑 |
| RoutingConfig | 384 | 路由策略配置 |

**Total:** 4,841 行已实现组件代码

**FRs:** FR-006, FR-007, FR-009

---

## Data Architecture

### Data Model (Current)

```
Session (内存 dict)
├── session_id: UUID
├── question: string
├── mode: "single" | "multi"
├── state: SystemState
├── model_outputs: Map<model_id, string>
├── debate_rounds: DebateRound[]
├── summary: string | null
└── created_at: timestamp

DebateRound
├── round_number: int
└── rebuttals: Rebuttal[]

Rebuttal
├── id: string
├── model_id: string
├── target_model_id: string | null
├── content: string
├── quoted_text: string | null
└── is_complete: bool
```

### Data Model (Target - PostgreSQL)

```sql
sessions
  session_id  UUID PK
  question    TEXT NOT NULL
  mode        VARCHAR(10)
  state       VARCHAR(20)
  summary     TEXT
  created_at  TIMESTAMP
  updated_at  TIMESTAMP

model_outputs
  id          SERIAL PK
  session_id  UUID FK → sessions
  model_id    VARCHAR(50)
  content     TEXT
  token_count INTEGER
  latency_ms  INTEGER
  created_at  TIMESTAMP

debate_rounds
  id          SERIAL PK
  session_id  UUID FK → sessions
  round_number INTEGER
  rebuttals   JSONB
  created_at  TIMESTAMP
```

### Data Flow

```
提问 → 创建 Session → 并发调度 → SSE 流式输出
                                    ↓
                              model_outputs 实时更新
                                    ↓
                         辩论 → debate_rounds 写入
                                    ↓
                         汇总 → sessions.summary 更新
                                    ↓
                         前端 AnalysisReport 渲染
```

---

## API Design

### API Architecture

- **Protocol:** REST + SSE (HTTP/1.1 keep-alive)
- **Format:** JSON for request/response, SSE for streaming
- **Versioning:** URL prefix `/api/` (no version number for MVP)
- **Auth:** None for MVP (API Key 仅后端)

### Endpoints

#### Session Management
| Method | Path | Purpose |
|--------|------|---------|
| POST | `/api/session` | 创建会话 |
| GET | `/api/session/{id}/stream` | SSE 多模型流 |
| POST | `/api/session/{id}/expand` | 动态扩容 |
| POST | `/api/session/{id}/stop` | 中断会话 |

#### Debate
| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/session/{id}/debate` | 启动辩论（SSE） |
| GET | `/api/session/{id}/debate/status` | 辩论状态 |

#### Summary
| Method | Path | Purpose |
|--------|------|---------|
| POST | `/api/session/{id}/summary` | 生成汇总 |

#### Admin (新增)
| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/admin/models` | 模型列表 + 健康状态 |
| PUT | `/api/admin/models/{id}/key` | 更新 API Key |
| GET | `/api/admin/templates` | Prompt 模板列表 |
| PUT | `/api/admin/templates/{id}` | 更新模板 |
| GET | `/api/admin/routing` | 路由策略 |
| PUT | `/api/admin/routing` | 更新路由 |

#### System
| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/models` | 可用模型列表 |
| GET | `/api/health` | 系统健康检查 |

### SSE Event Protocol

```
event: model:stream:start
data: {"modelId":"gpt-5.4","timestamp":...}

event: model:stream:chunk
data: {"modelId":"gpt-5.4","chunk":"Hello","tokenCount":1}

event: model:stream:end
data: {"modelId":"gpt-5.4","tokenCount":150,"latencyMs":3200}

event: model:stream:error
data: {"modelId":"glm-4-flash","error":"Timeout after 30s"}

event: state:change
data: {"from":"multi_gen","to":"debating"}

event: debate:round:start
data: {"roundNumber":2,"mode":"concurrent"}

event: debate:rebuttal:start
data: {"modelId":"gpt-5.4","targetModelId":"claude-opus-4-6"}

event: heartbeat
data: {"timestamp":...}
```

---

## NFR Coverage

### NFR-001: 首字延迟 < 3s

**Solution:**
- httpx 异步流式请求，首个 chunk 即返回
- 所有模型并发（asyncio.gather），不等最慢的
- SSEStream 心跳保持连接活跃
- 流式解析，零缓冲

**Validation:** 监控 SSE `model:stream:start` 到 `model:stream:chunk` 间隔

### NFR-002: 10 模型并发

**Solution:**
- ConcurrentScheduler 使用 asyncio.gather 并发调度
- 每个模型独立超时（30s）和重试（3次指数退避）
- StreamMux 多路复用到单一 SSE 通道
- 单模型失败不阻塞其他模型

**Validation:** 7 模型同时输出 + 3 模型扩容测试

### NFR-003: API Key 隔离

**Solution:**
- Key 仅存储在 .env，通过 SecretManager 加密
- 日志使用 `get_masked_config()` 脱敏
- CORS 限制为前端 origin
- 前端永远不接触 Key

**Validation:** 前端网络面板检查、日志审计

### NFR-004: 浏览器兼容

**Solution:**
- SSE (EventSource) 在所有现代浏览器原生支持
- Tailwind CSS autoprefixer 处理前缀
- 避免使用 `<style jsx>`（Next.js 专属），改用 Tailwind 或 inline style

**Current Issue:** GridLayout 使用 `<style jsx>`，在 Vite 下不工作

**Validation:** Chrome/Firefox/Edge/Safari 测试

### NFR-005: 模块解耦

**Solution:**
- main.py 仅定义路由，通过 FastAPI Depends 注入 Service
- 每个 Service 封装一个业务领域，调用已有模块
- App.tsx 仅编排组件，不内联业务逻辑
- Service 层可独立单测

**Target Lines:** main.py < 300, App.tsx < 200

**Validation:** 代码行数检查 + 模块依赖分析

### NFR-006: 降级容错

**Solution:**
- ConcurrentScheduler 每个模型独立 try/catch
- 超时后 yield error event，继续其他模型
- 前端 `handleSSEMessage` 处理 error 事件，在对应卡片显示
- 会话状态保持稳定，不进入全局 ERROR

**Validation:** 模拟单模型超时，验证其他模型正常

---

## Security Architecture

### Input Security
- **Input Filter:** 检测高风险 Prompt 注入关键词
- **Prompt Isolation:** 用户输入包裹在 `<user_input>` 标签内，与系统 Prompt 隔离
- **Output Sanitizer:** 检测输出中的系统级敏感信息

### API Key Security
- **Storage:** `.env` 文件 + SecretManager Fernet 加密
- **Logging:** `get_masked_config()` 返回 `sk-***abc` 格式
- **Error:** 错误响应不包含 Key 片段
- **Frontend:** 永远不接触 Key，所有调用走后端代理

### XSS Prevention
- react-markdown 默认不渲染 HTML
- 禁止 rehypeRaw 插件
- 链接添加 `rel="noopener noreferrer"`

### CSRF Prevention
- CORS 限制为前端 origin（开发: localhost:3000）
- 生产环境关闭 `Access-Control-Allow-Origin: *`

---

## Integration Architecture

### External API Integration

```
AI Agora Backend
├── 智谱AI (GLM-4-Flash)     → open.bigmodel.cn/api/paas/v4
├── MiniMax (M2.5)            → api.minimax.chat/v1
├── Kimi (K2 Thinking)        → api.kimi.com/v1
├── Proxy: Claude Opus 4.6    → cc.580ai.net/v1 (OpenAI-compatible)
├── Proxy: Claude Opus 4.6 T  → cc.580ai.net/v1 (OpenAI-compatible)
├── Proxy: Claude Sonnet 4.6  → cc.580ai.net/v1 (OpenAI-compatible)
└── Proxy: GPT-5.4            → cc.580ai.net/v1 (OpenAI-compatible)
```

**Adapter Pattern:** 统一 `IModelAdapter` 接口，每个提供商一个实现

**Error Handling:** 超时 30s，重试 3 次指数退避，Auth 失败不重试

### Internal Module Integration (目标)

```
main.py (路由层)
├── SessionService
│   ├── DynamicScaler (会话管理)
│   ├── ConcurrentScheduler (并发调度)
│   └── RoleAssigner (模型角色路由)
├── StreamingService
│   ├── SSEStream (SSE 协议)
│   ├── StreamMux (多路复用)
│   └── StreamResume (断点续传)
├── DebateService
│   ├── DebateController (辩论编排)
│   ├── ContextBuilder (上下文构建)
│   └── InterruptHandler (中断管理)
├── SummaryService
│   ├── SummaryAggregator (输入聚合)
│   ├── SummaryPromptInjector (Prompt 注入)
│   └── StructuredParser (输出解析)
├── ExpansionService
│   └── ExpansionEventHandler (扩容事件)
└── AdminService
    ├── SecretManager (密钥管理)
    ├── HealthChecker (健康检查)
    ├── PromptTemplateAPI (模板管理)
    └── TemplateVersioning (版本控制)
```

---

## Development Architecture

### Code Organization (Target)

```
backend/
├── main.py              # <300行，路由定义 + Service 注入
├── services/            # 新增：Service 层
│   ├── session.py       # SessionService
│   ├── streaming.py     # StreamingService
│   ├── debate.py        # DebateService
│   ├── summary.py       # SummaryService
│   ├── expansion.py     # ExpansionService
│   └── admin.py         # AdminService
├── adapters/            # 模型适配器（已有）
├── core/                # 调度器 + 缩放器（已有）
├── debate/              # 辩论引擎（已有）
├── streaming/           # SSE 流（已有，需接入）
├── summary/             # 汇总管线（已有，需接入）
├── admin/               # 管理模块（已有，需接入）
├── security/            # 安全层（新增）
├── types/               # 类型定义（已有）
└── utils/               # 工具函数（已有）

frontend/src/
├── App.tsx              # <200行，组件编排
├── components/          # 14个已实现组件（直接使用）
├── hooks/               # SSE + 扩展 Hooks（已有）
├── stores/              # Zustand Store（已有）
├── config/              # 主题配置（已有）
├── types/               # TypeScript 类型（已有）
└── admin/               # Admin 组件（已有，需接入）
```

### Key Refactoring Rules

1. **main.py 每个路由函数 < 30 行** — 只做参数校验 + 调用 Service + 返回结果
2. **App.tsx 不内联任何业务逻辑** — 所有逻辑在 hooks/stores 中
3. **Service 层不导入 FastAPI** — 纯 Python，可独立测试
4. **组件通过 props 接收数据** — 不在组件内直接调 API

---

## Requirements Traceability

### FR Traceability

| FR | 名称 | 组件 | 状态 |
|----|------|------|------|
| FR-001 | 多模型并发 | ConcurrentScheduler + Adapters | 已实现，需重构接入 |
| FR-002 | SSE 流式 | SSEStream + StreamMux | 已实现，未接入 |
| FR-003 | 辩论模式 | DebateController + ContextBuilder | 已实现，已接入 |
| FR-004 | Meta-Model 汇总 | Aggregator + Parser + PromptInjector | 已实现，未接入 |
| FR-005 | 动态扩容 | ExpansionEventHandler | 已实现，未接入 |
| FR-006 | 报告导出 | ExportButton + AnalysisReport | 已实现，未接入 |
| FR-007 | 前端组件集成 | App.tsx 重构 | 未实现 |
| FR-008 | 后端模块集成 | main.py + Service 层 | 未实现 |
| FR-009 | Admin 管理 | AdminService + Admin 组件 | 已实现，未接入 |
| FR-010 | 安全防护 | Security Layer | 未实现 |
| FR-011 | 容器化 | Dockerfile + Compose | 未实现 |
| FR-012 | 会话持久化 | Repository Pattern + PostgreSQL | 未实现 |

### NFR Traceability

| NFR | 名称 | 解决方案 | 验证方式 |
|-----|------|---------|---------|
| NFR-001 | 首字延迟 < 3s | 异步流式 + 零缓冲 | SSE 时间戳 |
| NFR-002 | 10 模型并发 | asyncio.gather + 独立超时 | 并发测试 |
| NFR-003 | Key 隔离 | .env + SecretManager + 脱敏 | 安全审计 |
| NFR-004 | 浏览器兼容 | SSE + Tailwind autoprefixer | 多浏览器测试 |
| NFR-005 | 模块解耦 | Service 层 + 依赖注入 | 代码行数 |
| NFR-006 | 降级容错 | 独立 try/catch + error event | 故障注入 |

---

## Trade-offs & Decision Log

### ADR-001: Service 层而非直接在 main.py 调用模块
**Decision:** 新增 Service 层封装已有模块
**Trade-off:** + 可测试、可维护 / - 多一层抽象
**Rationale:** main.py 1048 行证明直接调用不可持续

### ADR-002: 复用已有模块而非重写
**Decision:** 已有的 streaming/summary/admin 模块代码质量高，直接接入
**Trade-off:** + 节省大量时间 / - 需要修复少量接口不匹配
**Rationale:** 这些模块共 ~4000 行已测试代码，重写成本远高于接入

### ADR-003: SSE 而非 WebSocket
**Decision:** 保持 SSE 用于所有流式传输
**Trade-off:** + 简单、自动重连、代理友好 / - 无双向通信
**Rationale:** 模型输出是单向的，控制命令用 HTTP POST 足够

### ADR-004: 内存存储优先，PostgreSQL 后续
**Decision:** 先修复集成断裂，再迁移数据库
**Trade-off:** + 快速见效 / - 重启丢失数据
**Rationale:** 当前最大瓶颈不是持久化，而是模块未接入

### ADR-005: 前端使用已有组件库而非重写 App.tsx
**Decision:** 重构 App.tsx 使用 14 个已实现组件
**Trade-off:** + 代码量从 1100→200 行 / - 需要调整 props 传递
**Rationale:** 组件库共 4841 行精心设计的代码，重写毫无意义

---

## Open Issues & Risks

| 风险 | 严重度 | 缓解措施 |
|------|--------|---------|
| HealthChecker 接口不匹配 | 高 | 修改 Protocol 定义 |
| PDF 导出不支持中文 | 中 | 集成 CJK 字体或改用 html2canvas |
| `<style jsx>` 在 Vite 下不工作 | 中 | 替换为 Tailwind 或 CSS Module |
| 代理服务 cc.580ai.net 稳定性 | 中 | 多代理 fallback |
| Windows 环境兼容性 | 低 | Git Bash + UTF-8 reconfigure |

---

## Future Considerations

1. **Redis 缓存** — 会话状态缓存，加速查询
2. **用户认证** — JWT + 用户系统
3. **会话分享** — 生成分享链接
4. **模型自动选择** — 根据问题类型推荐模型组合
5. **实时协作** — 多用户同时观看同一会话

---

## Revision History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-03-16 | AI Planner | Initial architecture |
| 2.0 | 2026-04-20 | BMAD Architect | 基于代码分析的全面重写，修复集成断裂 |

---

**This document was created using BMAD Method v6 - Phase 3 (Solutioning)**

*Next: Run `/sprint-planning` to create implementation plan based on this architecture.*
