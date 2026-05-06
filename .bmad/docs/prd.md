# Product Requirements Document (PRD)
# AI Agora - Multi-Model Debate & Decision System
# Version: 2.0 | Status: MVP Complete | Phase: Enhancement

---

## 1. Executive Summary

AI Agora is a collaborative decision-making platform that orchestrates multiple large language models to debate complex questions and synthesize structured recommendations. Unlike single-model chat interfaces, AI Agora surfaces conflicting viewpoints, identifies consensus, and produces actionable decision frameworks.

**Target Users**: Researchers, analysts, product managers, and anyone needing multi-perspective analysis on complex questions.

**Value Proposition**: Turn "ask one AI" into "convene an AI council" - get diverse perspectives, exposed disagreements, and synthesized recommendations.

---

## 2. User Stories

### Epic 1: Multi-Model Generation
- **US-1.1** As a user, I want to ask a question and get answers from multiple AI models simultaneously, so I can compare different perspectives.
- **US-1.2** As a user, I want to see real-time streaming output from each model, so I don't have to wait for all responses.
- **US-1.3** As a user, I want to dynamically add more models to an existing session, so I can expand my analysis on demand.

### Epic 2: Debate Mode
- **US-2.1** As a user, I want models to debate each other's answers, so I can see where they agree and disagree.
- **US-2.2** As a user, I want to choose between sequential and concurrent debate modes, so I can control the debate flow.
- **US-2.3** As a user, I want to stop the debate at any time, so I can move to summary when satisfied.

### Epic 3: Meta-Analysis
- **US-3.1** As a user, I want a structured summary report showing consensus, conflicts, and recommendations, so I can make informed decisions.
- **US-3.2** As a user, I want to export the report as Markdown or PDF, so I can share it with others.

### Epic 4: Administration
- **US-4.1** As an admin, I want to configure API keys for different models, so I can manage costs and access.
- **US-4.2** As an admin, I want to customize prompt templates, so I can fine-tune model behavior.
- **US-4.3** As an admin, I want health checks for all models, so I know which are available.

---

## 3. Functional Requirements

### FR-1: Model Orchestration
| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| FR-1.1 | Support 7+ model providers (OpenAI, Anthropic, Google, GLM, MiniMax, Kimi, proxies) | P0 | Done |
| FR-1.2 | Concurrent streaming with independent timeouts (30s) | P0 | Done |
| FR-1.3 | Dynamic model addition mid-session | P1 | Done |
| FR-1.4 | Graceful degradation when models fail | P1 | Done |

### FR-2: Streaming Protocol
| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| FR-2.1 | SSE (Server-Sent Events) for all model output | P0 | Done |
| FR-2.2 | Standardized event types (stream:start, chunk, end, error) | P0 | Done |
| FR-2.3 | State change events (idle→generating→debating→summarizing→completed) | P0 | Done |
| FR-2.4 | Error events with model-specific details | P1 | Done |

### FR-3: Debate Engine
| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| FR-3.1 | Context injection: all models see all prior outputs | P0 | Done |
| FR-3.2 | Sequential debate mode (one model at a time) | P1 | Done |
| FR-3.3 | Concurrent debate mode (all models simultaneously) | P1 | Done |
| FR-3.4 | User interrupt at any point | P1 | Done |

### FR-4: Analysis Report
| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| FR-4.1 | Consensus point extraction | P0 | Done |
| FR-4.2 | Conflict point identification | P0 | Done |
| FR-4.3 | Risk assessment section | P1 | Done |
| FR-4.4 | Actionable recommendations | P0 | Done |
| FR-4.5 | Markdown/PDF export | P2 | Pending |

---

## 4. Non-Functional Requirements

| ID | Requirement | Target |
|----|-------------|--------|
| NFR-1 | Latency: First chunk within 3s of request | < 3s |
| NFR-2 | Concurrency: Support 10 models simultaneously | 10 |
| NFR-3 | Availability: 99.5% uptime | 99.5% |
| NFR-4 | Security: API keys never exposed to frontend | Enforced |
| NFR-5 | Scalability: Handle 100 concurrent sessions | 100 |
| NFR-6 | Data: Session data retained for 30 days | 30d |

---

## 5. UI/UX Requirements

- **Layout**: Responsive grid (1→2→3→4 columns based on model count)
- **Cards**: Each model has branded card with provider color
- **Streaming**: Typewriter effect with markdown live rendering
- **Debate Timeline**: Visual timeline showing rounds and rebuttals
- **Controls**: Clear state-aware buttons (disabled when inappropriate)
- **Mobile**: Basic responsive support (P2)

---

## 6. API Contract

See `contracts/api/API.contract.yaml` for OpenAPI 3.0 specification.

Key endpoints:
- `POST /api/session` - Create session
- `GET /api/session/{id}/stream` - SSE stream
- `POST /api/session/{id}/expand` - Add models
- `GET /api/session/{id}/debate` - Start debate (SSE)
- `POST /api/session/{id}/summary` - Generate summary
- `POST /api/session/{id}/stop` - Interrupt
- `GET /api/models` - List available models
- `GET /api/health` - Health check

---

## 7. Data Model

### Session
```
session_id: UUID
question: string
mode: "single" | "multi"
state: SystemState
model_outputs: Map<model_id, string>
debate_rounds: DebateRound[]
summary: string | null
created_at: timestamp
```

### DebateRound
```
round_number: int
rebuttals: Rebuttal[]
```

### Rebuttal
```
id: string
model_id: string
target_model_id: string | null
content: string
quoted_text: string | null
is_complete: bool
```

---

## 8. Acceptance Criteria

- [x] User can ask a question and see 7 models respond simultaneously
- [x] Each model response streams in real-time with markdown formatting
- [x] User can trigger debate mode after initial responses
- [x] Debate outputs are contextually aware of prior responses
- [x] Summary report includes consensus, conflict, risk, and recommendation sections
- [x] Failed models show error messages without breaking the session
- [x] Admin can view and configure model API keys

---

*Last Updated: 2026-04-20*
*Author: AI Planner (BMAD Agent)*
