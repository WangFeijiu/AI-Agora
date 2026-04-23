# System Architecture v3.0: AI Agora

**Date:** 2026-04-23
**Architect:** joe
**Version:** 3.0
**Project Level:** 2
**Status:** Enhancement Phase

---

## Document Overview

本架构文档基于 v2.0（已完成：Service 层、安全加固、Admin 集成、Docker），定义 v3.0 增强架构，覆盖 PRD v3.0 新增的 12 个 FR。

**v2.0 架构已实现：**
- Service 层 6 个服务 + main.py 417 行 + App.tsx 174 行
- 7 模型并发流式 + 辩论 + 汇总 + Admin 面板
- 安全过滤 + Key 脱敏 + Docker 部署

**v3.0 新增架构：**
- PostgreSQL 持久化层
- Token 追踪与成本引擎
- 会话历史 API + 分享
- 多轮辩论增强
- 模型健康仪表盘 + 智能路由

**Related Documents:**
- PRD v3.0: `docs/prd-ai-agora-2026-04-23.md`
- Architecture v2.0: `docs/architecture-ai-agora-2026-04-20.md`

---

## Architectural Drivers

| Driver | NFR | 影响范围 |
|--------|-----|---------|
| 会话持久化 | NFR-007 | PostgreSQL + Repository Pattern |
| 历史查询性能 | NFR-008 | 索引 + 分页 |
| 模块解耦 | NFR-005 | main.py 进一步精简 |
| Token 实时统计 | FR-015 | 适配器层中间件 |
| 多轮辩论 | FR-017 | DebateService 增强 |
| 降级容错 | NFR-006 | DB 故障降级为内存 |

---

## High-Level Architecture (v3.0 Delta)

在 v2.0 基础上新增的组件和层：

```
┌─────────────────────────────────────────────────────────┐
│                   Frontend (React + Vite)                 │
│                                                          │
│  App.tsx (174行)                                         │
│  ├── SessionSidebar      (会话历史列表，新增)              │
│  ├── CostDashboard       (成本仪表盘，新增)                │
│  ├── HealthDashboard     (健康仪表盘，新增)                │
│  ├── PromptTemplateBar   (快捷模板，新增)                  │
│  └── [已有组件不变]                                       │
│                                                          │
│  useAppState ← useSessionHistory (新增 hook)              │
└────────────────────────┬────────────────────────────────┘
                         │ REST + SSE
┌────────────────────────┼────────────────────────────────┐
│                Backend (FastAPI)                          │
│                                                          │
│  main.py (路由层，新增路由)                                │
│  ├── /api/sessions          → SessionHistoryService  [新] │
│  ├── /api/sessions/{id}/share → SharingService       [新] │
│  ├── /api/costs             → CostService            [新] │
│  ├── /api/health/history    → HealthService          [新] │
│  └── [已有路由不变]                                       │
│                                                          │
│  ┌────────────────────────────────────────────────────┐   │
│  │         Service Layer (已有 6 + 新增 3)             │   │
│  │  SessionHistoryService  [新]  SharingService   [新] │   │
│  │  CostService            [新]                        │   │
│  └────────────────────┬───────────────────────────────┘   │
│                       │                                    │
│  ┌────────────────────┼───────────────────────────────┐   │
│  │       Middleware Layer (新增)                        │   │
│  │  TokenTracker  —  拦截适配器流，统计 Token           │   │
│  └────────────────────┬───────────────────────────────┘   │
│                       │                                    │
│  ┌────────────────────┼───────────────────────────────┐   │
│  │       Data Access Layer (新增)                       │   │
│  │  Repository Pattern  (抽象接口)                      │   │
│  │  ├── InMemoryRepository  (已有行为，降级用)           │   │
│  │  └── PostgreSQLRepository (新增，主存储)              │   │
│  └────────────────────────────────────────────────────┘   │
│                                                          │
│  ┌────────────────────────────────────────────────────┐   │
│  │       Enhanced Components (已有模块增强)              │   │
│  │  DebateService  — 多轮辩论支持                       │   │
│  │  AdminService   — 智能路由 + 定价配置                 │   │
│  │  HealthChecker  — 历史数据持久化                      │   │
│  └────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────┘
                         │
                    PostgreSQL
```

---

## Technology Stack (Delta)

### Database (新增)

**Choice:** PostgreSQL 15 + SQLAlchemy 2.0 + asyncpg + Alembic

| 技术 | 用途 | 理由 |
|------|------|------|
| PostgreSQL 15 | 主存储 | 结构化数据 + JSONB 辩论轮次 |
| SQLAlchemy 2.0 | ORM | 异步支持，类型安全 |
| asyncpg | 异步驱动 | 配合 FastAPI async |
| Alembic | 迁移管理 | 数据模型版本控制 |

**Trade-off:** + 数据持久化 / - 增加 Docker 依赖（docker-compose 加 postgres 服务）

### Frontend (新增)

| 技术 | 用途 | 理由 |
|------|------|------|
| Recharts | 成本/健康图表 | 轻量级 React 图表库 |
| react-markdown (已有) | 模板预览 | 复用现有依赖 |

---

## New Components

### Component: Repository Layer

**Purpose:** 抽象数据访问，支持内存/PostgreSQL 双实现

**Responsibilities:**
- Session CRUD（创建、读取、列表、搜索、删除）
- ModelOutput 持久化
- DebateRound 持久化
- TokenUsage 记录
- 分享链接管理

**Interface:**
```python
class ISessionRepository(Protocol):
    async def create_session(self, session_id, question, mode) -> Session: ...
    async def get_session(self, session_id) -> Session | None: ...
    async def list_sessions(self, page, per_page, search) -> list[Session]: ...
    async def delete_session(self, session_id) -> bool: ...
    async def save_model_output(self, session_id, model_id, content, tokens) -> None: ...
    async def save_debate_round(self, session_id, round_data) -> None: ...
    async def save_token_usage(self, session_id, model_id, prompt_tokens, completion_tokens) -> None: ...
    async def get_token_usage(self, session_id) -> list[TokenUsage]: ...
    async def create_share(self, session_id, expires_at) -> str: ...
    async def get_shared_session(self, share_id) -> Session | None: ...
```

**Implementations:**
- `InMemoryRepository` — 现有内存 dict 行为，无变更
- `PostgreSQLRepository` — 新增，SQLAlchemy 2.0 async

**Switching:** 通过 `DATABASE_URL` 环境变量决定使用哪个实现

**FRs:** FR-012, FR-013, FR-014, FR-015

---

### Component: TokenTracker (Middleware)

**Purpose:** 拦截适配器流式输出，实时统计 Token 用量

**Responsibilities:**
- 包装 `IModelAdapter.stream_generate()`，捕获 chunk
- 估算 prompt_tokens（输入长度 / 4）
- 估算 completion_tokens（输出长度 / 4）
- 实时写入 TokenUsage 记录
- 推送 token 计数到 SSE 事件

**Implementation:**
```python
class TokenTracker:
    def __init__(self, adapter: IModelAdapter, repo: ISessionRepository):
        self.adapter = adapter
        self.repo = repo

    async def stream_generate(self, messages, session_id, model_id):
        prompt_tokens = sum(len(m["content"]) // 4 for m in messages)
        completion_tokens = 0
        async for chunk in self.adapter.stream_generate(messages):
            completion_tokens += len(chunk) // 4
            yield chunk, {"prompt_tokens": prompt_tokens, "completion_tokens": completion_tokens}
        await self.repo.save_token_usage(session_id, model_id, prompt_tokens, completion_tokens)
```

**FRs:** FR-015

---

### Component: SessionHistoryService

**Purpose:** 会话历史的列表、搜索、删除、恢复

**Responsibilities:**
- 分页查询会话列表（按时间倒序）
- 关键词搜索（question 字段 LIKE）
- 删除会话（含关联数据）
- 恢复完整会话状态到前端

**API:**
- `GET /api/sessions?page=1&per_page=20&search=xxx`
- `GET /api/sessions/{id}` (完整状态恢复)
- `DELETE /api/sessions/{id}`

**FRs:** FR-013

---

### Component: SharingService

**Purpose:** 生成只读分享链接

**Responsibilities:**
- 生成 UUID 分享令牌
- 设置过期时间（默认 7 天）
- 分享页面返回完整会话数据（只读）

**API:**
- `POST /api/sessions/{id}/share` → `{share_url, expires_at}`
- `GET /api/share/{token}` → 完整会话数据

**FRs:** FR-014

---

### Component: CostService

**Purpose:** Token 用量汇总与成本估算

**Responsibilities:**
- 读取各模型定价配置（$/1M tokens）
- 聚合会话级/日/周/月成本
- 成本预警（超过阈值时推送）

**Data Model:**
```python
# 模型定价（存储在 admin 配置中）
model_pricing = {
    "glm-4-flash": {"input": 0.1, "output": 0.1},       # $/1M tokens
    "MiniMax-M2.5-highspeed": {"input": 0.2, "output": 0.2},
    "kimi-k2-thinking": {"input": 2.0, "output": 10.0},
    "claude-opus-4-6": {"input": 15.0, "output": 75.0},
    "gpt-5.4": {"input": 10.0, "output": 30.0},
    # ...
}
```

**API:**
- `GET /api/costs/session/{id}` — 会话级成本
- `GET /api/costs/summary?period=day|week|month` — 周期汇总

**FRs:** FR-016

---

### Component: Enhanced DebateService

**Purpose:** 多轮辩论支持

**Changes from v2.0:**
- `max_rounds` 参数从硬编码 1 改为可配置（1-5）
- 每轮结束后发送 `debate:round:choice` 事件
- 前端显示「继续辩论」/「生成汇总」按钮
- 辩论策略 Prompt 可选（自由辩论/批判审查/保守辩护）

**API Change:**
```
GET /api/session/{id}/debate?rounds=3&strategy=critical
```

**SSE New Events:**
```
event: debate:round:choice
data: {"currentRound":1, "maxRounds":3, "options":["continue","summarize"]}

event: debate:strategy:applied
data: {"strategy":"critical", "prompt":"..."}
```

**FRs:** FR-017, FR-018

---

## Data Architecture

### Data Model (PostgreSQL)

```sql
-- 会话主表
sessions
  id            UUID PK DEFAULT gen_random_uuid()
  question      TEXT NOT NULL
  mode          VARCHAR(10) DEFAULT 'single'
  state         VARCHAR(20) DEFAULT 'idle'
  summary       TEXT
  debate_mode   VARCHAR(20)
  debate_strategy VARCHAR(20) DEFAULT 'free'
  max_rounds    INTEGER DEFAULT 1
  created_at    TIMESTAMP DEFAULT now()
  updated_at    TIMESTAMP DEFAULT now()

-- 模型输出
model_outputs
  id              SERIAL PK
  session_id      UUID FK → sessions(id) ON DELETE CASCADE
  model_id        VARCHAR(50) NOT NULL
  content         TEXT
  prompt_tokens   INTEGER DEFAULT 0
  completion_tokens INTEGER DEFAULT 0
  latency_ms      INTEGER
  error           TEXT
  created_at      TIMESTAMP DEFAULT now()
  UNIQUE(session_id, model_id)

-- 辩论轮次
debate_rounds
  id            SERIAL PK
  session_id    UUID FK → sessions(id) ON DELETE CASCADE
  round_number  INTEGER NOT NULL
  rebuttals     JSONB NOT NULL DEFAULT '[]'
  created_at    TIMESTAMP DEFAULT now()

-- Token 用量（独立表，支持聚合查询）
token_usage
  id                SERIAL PK
  session_id        UUID FK → sessions(id) ON DELETE CASCADE
  model_id          VARCHAR(50) NOT NULL
  prompt_tokens     INTEGER NOT NULL
  completion_tokens INTEGER NOT NULL
  phase             VARCHAR(20)  -- 'generation' | 'debate' | 'summary'
  created_at        TIMESTAMP DEFAULT now()

-- 分享链接
shares
  id            UUID PK DEFAULT gen_random_uuid()
  session_id    UUID FK → sessions(id) ON DELETE CASCADE
  expires_at    TIMESTAMP
  created_at    TIMESTAMP DEFAULT now()

-- 模型定价配置
model_pricing
  id            SERIAL PK
  model_id      VARCHAR(50) UNIQUE NOT NULL
  input_price   DECIMAL(10,4)  -- $/1M tokens
  output_price  DECIMAL(10,4)
  updated_at    TIMESTAMP DEFAULT now()

-- 健康检查历史
health_history
  id            SERIAL PK
  model_id      VARCHAR(50) NOT NULL
  status        VARCHAR(20)
  latency_ms    INTEGER
  error         TEXT
  checked_at    TIMESTAMP DEFAULT now()

-- Prompt 模板
prompt_templates
  id            SERIAL PK
  template_id   VARCHAR(50) UNIQUE NOT NULL
  name          VARCHAR(100) NOT NULL
  content       TEXT NOT NULL
  category      VARCHAR(20) DEFAULT 'custom'
  description   TEXT
  variables     JSONB DEFAULT '[]'
  version       INTEGER DEFAULT 1
  created_at    TIMESTAMP DEFAULT now()
  updated_at    TIMESTAMP DEFAULT now()
```

### Indexes

```sql
CREATE INDEX idx_sessions_created_at ON sessions(created_at DESC);
CREATE INDEX idx_sessions_question ON sessions USING gin(to_tsvector('simple', question));
CREATE INDEX idx_token_usage_session ON token_usage(session_id);
CREATE INDEX idx_token_usage_created_at ON token_usage(created_at);
CREATE INDEX idx_health_history_model_checked ON health_history(model_id, checked_at DESC);
CREATE INDEX idx_shares_expires ON shares(expires_at);
```

### Data Flow (v3.0)

```
提问 → 创建 Session (PostgreSQL)
  → 并发调度 (TokenTracker 包装每个适配器)
    → SSE 流式输出 (chunk 中附带 token 计数)
    → 实时写入 token_usage
  → model_outputs 写入
  → 辩论 (多轮, 每轮写入 debate_rounds + token_usage)
    → 前端选择「继续」或「汇总」
  → 汇总 (写入 summary + token_usage)
  → 会话完成
```

---

## API Design (New Endpoints)

### Session History
| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/sessions` | 会话列表（分页 + 搜索） |
| GET | `/api/sessions/{id}` | 会话完整状态 |
| DELETE | `/api/sessions/{id}` | 删除会话 |

### Sharing
| Method | Path | Purpose |
|--------|------|---------|
| POST | `/api/sessions/{id}/share` | 生成分享链接 |
| GET | `/api/share/{token}` | 查看分享会话 |

### Token & Cost
| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/costs/session/{id}` | 会话 Token 明细 |
| GET | `/api/costs/summary` | 周期成本汇总 |
| PUT | `/api/admin/models/{id}/pricing` | 更新模型定价 |

### Enhanced Debate
| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/session/{id}/debate?rounds=N&strategy=X` | 多轮辩论（增强） |

### Health History
| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/admin/health/history` | 健康检查历史趋势 |

### Prompt Templates (Enhanced)
| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/admin/templates?category=X` | 按分类获取模板 |

---

## NFR Coverage (v3.0 New)

### NFR-007: 会话持久化可靠性

**Solution:**
- PostgreSQL 作为主存储，写入确认后才返回成功
- Repository Pattern 抽象层，DB 故障自动降级为内存模式
- docker-compose 添加 postgres 服务 + volume 持久化

**Implementation:**
```python
# 启动时选择实现
if DATABASE_URL:
    repo = PostgreSQLRepository(database_url=DATABASE_URL)
else:
    repo = InMemoryRepository()
    logger.warning("Running in memory mode - sessions will be lost on restart")
```

**Validation:** 重启后查询最近 1000 条会话，100% 恢复

### NFR-008: 历史查询性能

**Solution:**
- `sessions` 表 `created_at DESC` 索引
- `question` 字段 tsvector 全文搜索索引
- 分页查询（默认 20 条/页）
- 会话列表只返回摘要字段，不加载完整 content

**Validation:** 首页加载 < 500ms，搜索 < 1s

---

## Security Architecture (v3.0 Delta)

### Sharing Security
- 分享链接使用 UUID v4（不可猜测）
- 默认 7 天过期，过期后自动不可访问
- 分享页面为只读，无修改/删除操作
- 不暴露内部 session_id

### Cost Data
- 模型定价配置需 Admin 权限
- Token 用量数据与会话绑定，不跨会话聚合暴露

---

## Code Organization (v3.0 Delta)

```
backend/
├── main.py                  # 路由（新增 ~15 行新路由）
├── services/
│   ├── session.py           # 现有
│   ├── streaming.py         # 现有
│   ├── debate.py            # 增强：多轮 + 策略
│   ├── summary.py           # 现有
│   ├── admin.py             # 增强：定价配置
│   ├── expansion.py         # 现有
│   ├── session_history.py   # [新] 会话历史服务
│   ├── sharing.py           # [新] 分享服务
│   └── cost.py              # [新] 成本计算服务
├── repositories/            # [新] 数据访问层
│   ├── base.py              # 抽象接口
│   ├── memory.py            # 内存实现
│   └── postgresql.py        # PostgreSQL 实现
├── models/                  # [新] ORM 模型
│   ├── __init__.py
│   ├── session.py
│   ├── token_usage.py
│   └── share.py
├── middleware/              # [新] 中间件
│   └── token_tracker.py     # Token 追踪
├── migrations/              # [新] Alembic 迁移
│   └── versions/
├── adapters/                # 现有
├── core/                    # 现有
├── debate/                  # 现有
├── streaming/               # 现有
├── summary/                 # 现有
├── admin/                   # 现有
├── security/                # 现有
├── types/                   # 现有
└── utils/                   # 现有

frontend/src/
├── App.tsx                  # 增强：侧边栏
├── hooks/
│   ├── useAppState.ts       # 现有
│   ├── useSessionHistory.ts # [新] 会话历史
│   └── useDebateSSE.ts      # 现有
├── components/
│   ├── SessionSidebar.tsx   # [新] 历史列表
│   ├── CostDashboard.tsx    # [新] 成本面板
│   ├── HealthDashboard.tsx  # [新] 健康仪表盘
│   ├── PromptTemplateBar.tsx # [新] 快捷模板
│   └── [已有组件不变]
└── admin/
    └── [已有组件不变]
```

---

## Requirements Traceability (v3.0)

### FR Traceability (New)

| FR | 名称 | 新增组件 | 依赖 |
|----|------|---------|------|
| FR-012 | 会话持久化 | Repository Layer + PostgreSQL | NFR-007 |
| FR-013 | 会话历史 | SessionHistoryService + SessionSidebar | FR-012, NFR-008 |
| FR-014 | 会话分享 | SharingService + share API | FR-012 |
| FR-015 | Token 统计 | TokenTracker + SSE token events | FR-001 |
| FR-016 | 成本追踪 | CostService + CostDashboard | FR-015 |
| FR-017 | 多轮辩论 | Enhanced DebateService | FR-003 |
| FR-018 | 辩论策略 | Strategy Prompt 配置 | FR-017 |
| FR-019 | 模型对比 | 前端对比视图组件 | FR-001 |
| FR-020 | 智能路由 | AdminService 路由规则 | FR-009 |
| FR-021 | 健康仪表盘 | HealthDashboard + health_history | FR-009 |
| FR-022 | 批量问答 | BatchService + 队列 | FR-001, FR-012 |
| FR-023 | 快捷模板 | PromptTemplateBar + templates API | FR-009 |

### NFR Traceability (New)

| NFR | 名称 | 解决方案 | 验证 |
|-----|------|---------|------|
| NFR-007 | 持久化可靠性 | PostgreSQL + Repository Pattern | 重启恢复测试 |
| NFR-008 | 历史查询 < 500ms | 索引 + 分页 + tsvector | 分页加载测试 |

---

## Trade-offs & Decision Log (v3.0)

### ADR-006: Repository Pattern 而非直接 ORM

**Decision:** 通过 Repository 抽象层访问数据
**Trade-off:** + 可切换实现、可测试 / - 多一层抽象
**Rationale:** 支持内存降级（DB 故障时），个人研究助手不应因 DB 问题完全不可用

### ADR-007: Token 估算而非精确计数

**Decision:** 使用 `len(text) // 4` 估算 token 数，而非集成 tiktoken
**Trade-off:** + 零依赖、快速 / - 误差 10-20%
**Rationale:** 个人使用场景下，精确到 token 级别没必要，误差在可接受范围内。后续可按模型切换为精确计数。

### ADR-008: 分享用 UUID 而非用户认证

**Decision:** 分享链接使用 UUID v4，无需登录
**Trade-off:** + 简单 / - 无法控制谁能访问
**Rationale:** 个人研究助手定位，分享场景是「发给同事看」，不需要权限系统。过期时间提供基本安全。

### ADR-009: 多轮辩论由前端控制节奏

**Decision:** 每轮辩论结束后由前端决定是否继续，而非后端自动循环
**Trade-off:** + 用户可控 / - 需要额外 SSE 事件
**Rationale:** 辩论质量需要人类判断，自动多轮可能产生低质量输出

---

## Migration Path

### Phase 1: Data Layer (FR-012, FR-013)
1. 创建 Repository 抽象接口
2. 实现 InMemoryRepository（封装现有行为）
3. 实现 PostgreSQLRepository
4. Alembic 迁移脚本
5. SessionHistoryService + API
6. 前端 SessionSidebar

### Phase 2: Token & Cost (FR-015, FR-016)
1. TokenTracker 中间件
2. SSE 事件增加 token 字段
3. CostService + 定价配置
4. 前端 CostDashboard

### Phase 3: Enhanced Debate (FR-017, FR-018)
1. DebateService 多轮支持
2. 辩论策略 Prompt 模板
3. 前端多轮辩论 UI
4. 模型对比视图（FR-019）

### Phase 4: Admin Enhancement (FR-020, FR-021, FR-023)
1. 智能路由规则
2. 健康检查历史 + 仪表盘
3. 快捷 Prompt 模板

### Phase 5: Sharing & Batch (FR-014, FR-022)
1. SharingService + 分享 API
2. 批量问答队列
3. 导出批量报告

---

## docker-compose.yml (Updated)

```yaml
services:
  postgres:
    image: postgres:15-alpine
    environment:
      POSTGRES_DB: aiagora
      POSTGRES_USER: aiagora
      POSTGRES_PASSWORD: ${DB_PASSWORD:-changeme}
    volumes:
      - pgdata:/var/lib/postgresql/data
    ports:
      - "5432:5432"
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U aiagora"]
      interval: 5s
      timeout: 5s
      retries: 5

  backend:
    build: ./backend
    environment:
      DATABASE_URL: postgresql+asyncpg://aiagora:${DB_PASSWORD:-changeme}@postgres:5432/aiagora
    depends_on:
      postgres:
        condition: service_healthy

  frontend:
    build: ./frontend
    ports:
      - "80:80"
    depends_on:
      - backend

volumes:
  pgdata:
```

---

## Revision History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-03-16 | AI Planner | Initial architecture |
| 2.0 | 2026-04-20 | BMAD Architect | Service 层 + 集成缝合 |
| 3.0 | 2026-04-23 | BMAD Architect | PostgreSQL + Token 追踪 + 多轮辩论 + 会话历史 |

---

**This document was created using BMAD Method v6 - Phase 3 (Solutioning)**

*Next: Run `/sprint-planning` to create Sprint 3+ plan based on v3.0 architecture.*
