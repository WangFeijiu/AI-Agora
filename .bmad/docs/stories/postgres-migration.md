---
id: story-postgres-migration
title: PostgreSQL Session Persistence
type: feature
priority: P2
status: backlog
owner: backend-dev, devops-engineer
---

# Story: PostgreSQL Session Persistence

## 背景

当前使用 Python dict (`sessions: Dict[str, dict]`) 存储会话状态。
这导致：
- 服务重启后所有会话丢失
- 无法水平扩展（多实例间状态不共享）
- 内存占用随会话数增长无上限

## 目标

将会话状态从内存迁移到 PostgreSQL，保留现有接口不变。

## 验收标准

### AC1: 数据模型设计
- `sessions` 表：session_id (PK), question, mode, state, summary, created_at, updated_at
- `model_outputs` 表：id, session_id (FK), model_id, content, token_count, latency_ms
- `debate_rounds` 表：id, session_id (FK), round_number, rebuttals (JSONB)
- 使用 SQLAlchemy 2.0 ORM 定义模型

### AC2: 会话持久化
- `POST /api/session` 创建数据库记录
- SSE 流式输出实时更新 `model_outputs` 表
- 辩论轮次写入 `debate_rounds` 表
- 汇总报告更新 `sessions.summary` 字段

### AC3: 向后兼容
- 所有现有 API 接口行为不变
- SSE 事件格式不变
- 前端无需修改

### AC4: 性能要求
- 数据库查询延迟 < 10ms（单条记录）
- 支持连接池（默认 10 连接）

## 技术方案

### 依赖
```
SQLAlchemy==2.0.0
asyncpg==0.29.0
alembic==1.13.0
```

### 架构变更
```
Before:
  main.py → sessions: dict[str, dict]

After:
  main.py → SessionRepository → PostgreSQL
           → (fallback) InMemoryRepository
```

### Repository Pattern
```python
class SessionRepository(ABC):
    @abstractmethod
    async def create(self, question: str, model_ids: list[str]) -> str: ...
    @abstractmethod
    async def get(self, session_id: str) -> Session | None: ...
    @abstractmethod
    async def update_state(self, session_id: str, state: SystemState): ...
    @abstractmethod
    async def append_output(self, session_id: str, model_id: str, chunk: str): ...
```

## 迁移计划

1. **Phase 1**: 添加 Repository 抽象层，InMemoryRepository 实现（接口适配）
2. **Phase 2**: 添加 PostgreSQLRepository + SQLAlchemy 模型
3. **Phase 3**: Alembic 迁移脚本 + Docker Compose 集成
4. **Phase 4**: 切换默认实现为 PostgreSQL，保留内存模式作为 fallback

## 文件规划

```
backend/
├── db/
│   ├── __init__.py
│   ├── engine.py          # 连接池与引擎
│   ├── models.py          # SQLAlchemy ORM 模型
│   └── repository.py      # SessionRepository 实现
├── alembic/
│   └── versions/          # 迁移脚本
└── repositories/
    ├── __init__.py
    ├── base.py            # 抽象接口
    ├── memory.py          # 内存实现（当前行为）
    └── postgres.py        # PostgreSQL 实现
```

## 预估工作量

- 数据模型设计: 2h
- Repository 抽象 + 内存实现: 3h
- PostgreSQL 实现: 4h
- Alembic 迁移: 2h
- 集成测试: 3h
- **总计: ~14h**
