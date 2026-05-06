# Architecture Decision Record (ADR)
# AI Agora - System Architecture
# Version: 1.0 | Status: Approved

---

## 1. System Overview

AI Agora uses a **layered architecture** with clear separation between protocol, backend engine, and frontend presentation. All inter-layer communication happens through well-defined contracts.

```
┌─────────────────────────────────────────────────────────────┐
│                        Frontend (React)                      │
│  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────────────┐   │
│  │ Model   │ │ Debate  │ │ Analysis│ │   Admin Panel   │   │
│  │ Grid    │ │ Timeline│ │ Panel   │ │                 │   │
│  └────┬────┘ └────┬────┘ └────┬────┘ └─────────────────┘   │
│       └─────────────┴─────────┘                              │
│                    Zustand Store                             │
│                         │                                    │
│                   useSSE Hook                                │
└─────────────────────────┬────────────────────────────────────┘
                          │ SSE (EventSource)
┌─────────────────────────┼────────────────────────────────────┐
│                     FastAPI Backend                          │
│                         │                                    │
│  ┌──────────────────────┼────────────────────────────────┐   │
│  │              API Layer (REST + SSE)                     │   │
│  │  /api/session  /api/session/{id}/stream                 │   │
│  │  /api/session/{id}/debate  /api/session/{id}/summary    │   │
│  └──────────────────────┼────────────────────────────────┘   │
│                         │                                    │
│  ┌──────────────────────┼────────────────────────────────┐   │
│  │              Core Engine Layer                          │   │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐    │   │
│  │  │ Concurrent  │  │   Debate    │  │   Summary   │    │   │
│  │  │ Scheduler   │  │ Controller  │  │ Aggregator  │    │   │
│  │  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘    │   │
│  │         └─────────────────┴─────────────────┘          │   │
│  │                         │                              │   │
│  │                   Dynamic Scaler                       │   │
│  └──────────────────────┼────────────────────────────────┘   │
│                         │                                    │
│  ┌──────────────────────┼────────────────────────────────┐   │
│  │              Adapter Layer (IModelAdapter)               │   │
│  │  ┌─────┐ ┌─────┐ ┌─────┐ ┌─────┐ ┌─────┐ ┌─────┐     │   │
│  │  │OpenAI│ │Anthro│ │ GLM │ │Mini │ │Kimi │ │Google│    │   │
│  │  │      │ │pic   │ │     │ │Max  │ │     │ │      │    │   │
│  │  └─────┘ └─────┘ └─────┘ └─────┘ └─────┘ └─────┘     │   │
│  └────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

---

## 2. Key Architectural Decisions

### ADR-001: Adapter Pattern for Model Integration
**Decision**: Use a unified `IModelAdapter` interface with provider-specific implementations.
**Rationale**: Each provider (OpenAI, Anthropic, GLM, etc.) has different API formats, auth methods, and streaming protocols. The adapter pattern encapsulates these differences behind a common interface (`stream_generate`, `generate`, `health_check`).
**Tradeoffs**: + Clean abstraction, easy to add new providers. - Some providers need format conversion (e.g., Anthropic messages vs OpenAI chat.completions).

### ADR-002: SSE for All Streaming
**Decision**: Use Server-Sent Events (not WebSockets) for model output streaming.
**Rationale**: SSE is simpler (HTTP-based), auto-reconnects, works through most proxies, and is one-way (server→client) which matches our use case. WebSocket is overkill for one-way streaming.
**Tradeoffs**: + Simplicity, proxy-friendly, auto-reconnect. - No native client→server push (we use HTTP POST for control commands).

### ADR-003: In-Memory Session State
**Decision**: Store session state in a Python dict (`sessions: Dict[str, dict]`) rather than a database.
**Rationale**: For MVP, sessions are ephemeral (no persistence requirement). A dict provides O(1) lookup and no external dependency. Can migrate to Redis/PostgreSQL later.
**Tradeoffs**: + Zero config, fast. - No persistence across restarts, not horizontally scalable.

### ADR-004: Markdown as Universal Output Format
**Decision**: Enforce Markdown output from all models.
**Rationale**: Frontend uses `react-markdown` to render. Markdown provides structure (headers, lists, tables) without HTML injection risks. System prompt enforces this.
**Tradeoffs**: + Structured, safe, frontend-ready. - Some models may not follow the instruction perfectly.

### ADR-005: Proxy Pattern for External APIs
**Decision**: All model API calls go through backend proxy, frontend never sees API keys.
**Rationale**: Security. API keys are stored in `.env` and encrypted at rest. Frontend only receives SSE streams.
**Tradeoffs**: + Secure, key rotation easy. - Backend is a single point of failure/bottleneck.

---

## 3. State Machine

```
                    ┌──────────────┐
                    │    IDLE      │
                    └──────┬───────┘
                           │ User asks question
              ┌────────────┼────────────┐
              │            │            │
              ▼            ▼            ▼
    ┌─────────────────┐ ┌─────────────────┐
    │ SINGLE_GENERATING│ │ MULTI_GENERATING │
    └────────┬────────┘ └────────┬────────┘
             │                   │
             │ User clicks       │ User clicks
             │ "召唤多方验证"      │ "开启辩论"
             │                   │
             ▼                   ▼
    ┌─────────────────┐  ┌─────────────────┐
    │ MULTI_GENERATING │  │    DEBATING     │
    └─────────────────┘  └────────┬────────┘
                                  │
                    ┌─────────────┼─────────────┐
                    │             │             │
                    ▼             ▼             ▼
            ┌──────────┐  ┌──────────┐  ┌──────────┐
            │ SUMMARIZING│  │ SUMMARIZING│  │ COMPLETED │
            │ (round end)│  │ (user stop)│  │ (user end)│
            └─────┬─────┘  └─────┬─────┘  └──────────┘
                  │              │
                  └──────┬───────┘
                         ▼
                  ┌──────────────┐
                  │   COMPLETED  │
                  └──────────────┘

    Any state ──error──▶ ERROR ──reset──▶ IDLE
```

**State Transitions**:
- Must be sequential (no jumping from SINGLE_GENERATING to SUMMARIZING)
- Debate must be manually triggered
- Summary must be manually triggered
- User can interrupt any time

---

## 4. Data Flow

### 4.1 Single Model Flow
```
User Question
    │
    ▼
POST /api/session (modelIds=["gpt-5.4"])
    │
    ▼
Create Session → scaler.create_session()
    │
    ▼
GET /api/session/{id}/stream
    │
    ▼
event_generator()
    │
    ├── yield state:change (idle → multi_gen)
    │
    ├── scheduler.schedule_stream()
    │   │
    │   └── OpenAIAdapter.stream_generate()
    │       │
    │       └── httpx.stream() → OpenAI API
    │           │
    │           └── yield StreamChunk (chunk by chunk)
    │
    ├── yield model:stream:chunk (per chunk)
    │
    └── yield state:change (multi_gen → completed)
```

### 4.2 Multi-Model Concurrent Flow
```
User Question
    │
    ▼
POST /api/session (modelIds=["glm-4-flash", "gpt-5.4", "claude-opus-4-6", ...])
    │
    ▼
scheduler.schedule_stream(adapters=[...])
    │
    ├── asyncio.gather(run_task(adapter1), run_task(adapter2), ...)
    │   │
    │   ├── GLMAdapter.stream_generate() ──▶ SSE chunks
    │   ├── OpenAIAdapter.stream_generate() ──▶ SSE chunks
    │   ├── KimiAdapter.stream_generate() ──▶ SSE chunks
    │   └── ... (all in parallel)
    │
    └── All chunks interleaved into single SSE stream
```

---

## 5. Error Handling Strategy

| Layer | Error Type | Strategy |
|-------|-----------|----------|
| Adapter | HTTP 429/503 | Retry 3x with exponential backoff |
| Adapter | Timeout | Cancel, yield error event, continue others |
| Adapter | Auth Failure | Immediate error, no retry |
| Scheduler | Task Exception | Yield error event, mark task FAILED |
| SSE Stream | Client Disconnect | Continue generation (fire-and-forget) |
| API | Invalid Session | 404 with clear message |

---

## 6. Security Architecture

| Concern | Mitigation |
|---------|-----------|
| API Key Exposure | Keys only in backend `.env`, encrypted |
| Prompt Injection | Input filtering + prompt isolation |
| XSS | Markdown-only output (no HTML), react-markdown sanitizes |
| CSRF | CORS restricted to frontend origin |
| Rate Limiting | Per-model timeout + max concurrent limit |

---

## 7. Performance Considerations

- **Memory**: Streaming chunks are yielded immediately, not buffered. Full output stored in session dict for debate/summary phases.
- **CPU**: Async/await throughout, no blocking calls. httpx for concurrent HTTP.
- **Network**: SSE over HTTP/1.1 (keep-alive). Each model stream is independent.
- **Scaling Bottleneck**: Session dict in memory limits horizontal scaling. Solution: migrate to Redis.

---

## 8. Technology Decisions Summary

| Decision | Choice | Alternatives Rejected |
|----------|--------|----------------------|
| Backend Framework | FastAPI | Flask (less async-native), Django (too heavy) |
| Frontend Framework | React + Vite | Next.js (SSR unnecessary), Vue (preference) |
| State Management | Zustand | Redux (too verbose), Context (performance) |
| Streaming Protocol | SSE | WebSocket (overkill), Long Polling (inefficient) |
| HTTP Client | httpx | requests (blocking), aiohttp (heavier) |
| CSS Framework | Tailwind | Bootstrap (opinionated), CSS-in-JS (runtime cost) |

---

*Last Updated: 2026-04-20*
*Architect: BMAD Architect Agent*
