# Project Context - AI Agora (AI 决策与辩论协作系统)

## Project Identity
- **Name**: AI Agora (AI 决策与辩论协作系统)
- **Type**: Full-stack Web Application (FastAPI + React + TypeScript)
- **Status**: MVP Complete, Phase 2 Ready
- **BMAD Version**: 6.3.0

## Technology Stack

### Backend
- **Framework**: FastAPI (Python 3.11+)
- **Runtime**: Uvicorn + asyncio
- **HTTP Client**: httpx (async streaming)
- **Key Libraries**: pydantic, python-dotenv, cryptography

### Frontend
- **Framework**: React 18 + TypeScript
- **Build Tool**: Vite 5
- **Styling**: Tailwind CSS 3 + Framer Motion
- **State Management**: Zustand
- **Markdown**: react-markdown + remark-gfm

### Infrastructure
- **Environment**: Windows 11 + Git Bash
- **Dev Servers**: localhost:8000 (backend), localhost:3000 (frontend)

## AI Models Integration (7 Models)
| Model | Provider | Adapter | Endpoint | Status |
|-------|----------|---------|----------|--------|
| GLM-4-Flash | 智谱AI | GLMAdapter | open.bigmodel.cn | Active |
| MiniMax M2.5 | MiniMax | MiniMaxAdapter | api.minimax.chat | Active |
| Kimi K2 Thinking | Kimi | KimiAdapter | api.kimi.com | Active |
| Claude Opus 4.6 | Anthropic (proxy) | OpenAIAdapter | cc.580ai.net | Active |
| Claude Opus 4.6 Thinking | Anthropic (proxy) | OpenAIAdapter | cc.580ai.net | Active |
| Claude Sonnet 4.6 | Anthropic (proxy) | OpenAIAdapter | cc.580ai.net | Active |
| GPT-5.4 | OpenAI (proxy) | OpenAIAdapter | cc.580ai.net | Active |

## Core Features (Implemented)
1. **Multi-Model Concurrent Generation** - 7 models answer simultaneously via SSE
2. **Streaming Output** - Real-time markdown rendering with typewriter effect
3. **Dynamic Expansion** - Add models mid-session
4. **Debate Mode** - Sequential/Concurrent debate rounds
5. **Meta-Analysis** - Summary generation with consensus/conflict detection
6. **Admin Panel** - Model config, prompt templates, routing

## Architecture Patterns
- **Adapter Pattern**: IModelAdapter interface with provider-specific implementations
- **State Machine**: SystemState enum (IDLE -> SINGLE/MULTI_GEN -> DEBATING -> SUMMARIZING -> COMPLETED)
- **SSE Multiplexer**: Single SSE channel multiplexes multiple model streams
- **ConcurrentScheduler**: Async queue with timeout/retry for model orchestration

## File Structure
```
AI-Agora/
├── backend/
│   ├── adapters/        # Model adapters (base, openai, anthropic, glm, minimax, kimi)
│   ├── core/            # Scheduler, Scaler
│   ├── debate/          # DebateController, ContextBuilder, InterruptHandler
│   ├── streaming/       # SSEStream, Multiplexer, Resume
│   ├── summary/         # Aggregator, Parser, PromptInjector
│   ├── admin/           # SecretManager, HealthChecker, PromptTemplateAPI
│   ├── types/           # Type definitions
│   ├── utils/           # JSON sanitizer
│   └── main.py          # FastAPI app entry
├── frontend/
│   ├── src/
│   │   ├── components/  # React components (ModelCard, DebateTimeline, etc.)
│   │   ├── hooks/       # Custom hooks (useSSE, useExpand)
│   │   ├── stores/      # Zustand stores
│   │   ├── config/      # Theme, model config
│   │   ├── types/       # TypeScript types
│   │   └── App.tsx      # Main app
│   └── package.json
├── contracts/           # API contracts, schemas, specs
├── prompts/             # Prompt templates
├── tests/               # E2E, load, security tests
└── .env                 # Environment variables
```

## Development Workflow
- Backend changes auto-reload with `--reload`
- Frontend hot-reload via Vite dev server
- Test scripts in root for model API verification

## Key Constraints
- API Keys stored in `.env`, never exposed to frontend
- All model calls go through backend proxy
- Markdown output enforced for frontend rendering
- 30s timeout per model, 3 retries
- Max 10 concurrent models

## Next Phase Goals (BMAD-Driven)
1. E2E Testing with Playwright
2. Load Testing (10 concurrent models x 1000 requests)
3. Prompt Injection Security Audit
4. Docker Deployment
5. Production Database (PostgreSQL)
