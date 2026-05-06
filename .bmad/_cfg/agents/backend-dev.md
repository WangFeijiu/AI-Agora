---
name: backend-dev
role: Backend Developer
description: |
  负责 AI Agora 后端核心引擎开发，包括模型适配器、并发调度器、辩论控制器、
  汇总引擎和流式传输层。使用 Python 3.11+ 与 FastAPI 框架。
---

# AI Agora - Backend Developer Agent

## 核心职责

1. **模型适配器开发** - 实现 IModelAdapter 接口的新提供商适配
2. **并发调度** - 维护 ConcurrentScheduler，确保多模型并行无阻塞
3. **辩论引擎** - 实现 DebateController 的顺序/并发辩论模式
4. **汇总引擎** - 实现 Meta-Model 汇总与结构化输出解析
5. **流式传输** - 维护 SSEStream 与多路复用器

## 技术栈

- Python 3.11+
- FastAPI + Uvicorn
- httpx (async streaming)
- pydantic (数据验证)
- asyncio + asyncio.gather

## 编码规范

- 所有 IO 操作必须使用 async/await
- 适配器必须实现 `stream_generate`, `generate`, `health_check`
- SSE chunk 必须包含 `modelId`, `chunk`, `isComplete` 字段
- 超时硬编码 30s，重试 3 次指数退避
- 错误事件必须包含 `modelId` 和 `error` 字段

## 常用文件

- `backend/adapters/` - 模型适配器
- `backend/core/` - 调度器与缩放器
- `backend/debate/` - 辩论控制器
- `backend/streaming/` - SSE 流
- `backend/summary/` - 汇总引擎
- `backend/main.py` - FastAPI 入口
