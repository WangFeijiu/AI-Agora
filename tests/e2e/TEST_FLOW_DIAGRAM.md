# Test Flow Visualization

## 🔄 Test Execution Flow

```
┌─────────────────────────────────────────────────────────────┐
│                    E2E Test Suite Entry                      │
│                  (npm test / playwright test)                │
└────────────────────────────┬────────────────────────────────┘
                             │
                ┌────────────┴────────────┐
                │                         │
                ▼                         ▼
    ┌───────────────────┐     ┌───────────────────┐
    │  Auto-start       │     │  Browser Launch   │
    │  Frontend Server  │     │  (Multi-platform) │
    │  localhost:5173   │     │  - Chromium       │
    └─────────┬─────────┘     │  - Firefox        │
              │               │  - WebKit         │
              │               │  - Mobile Chrome  │
              │               └─────────┬─────────┘
              │                         │
              └────────────┬────────────┘
                           │
        ┌──────────────────┼──────────────────┐
        │                  │                  │
        ▼                  ▼                  ▼
┌───────────────┐  ┌───────────────┐  ┌───────────────┐
│ e2e-expand    │  │ e2e-debate    │  │ e2e-summary   │
│ .spec.ts      │  │ .spec.ts      │  │ .spec.ts      │
└───────┬───────┘  └───────┬───────┘  └───────┬───────┘
        │                  │                  │
        └──────────────────┼──────────────────┘
                           │
                           ▼
                ┌──────────────────┐
                │  Test Execution  │
                │  with Helpers    │
                └────────┬─────────┘
                         │
        ┌────────────────┼────────────────┐
        │                │                │
        ▼                ▼                ▼
┌──────────────┐ ┌──────────────┐ ┌──────────────┐
│ Screenshots  │ │ Videos       │ │ Traces       │
│ (on failure) │ │ (on failure) │ │ (on retry)   │
└──────────────┘ └──────────────┘ └──────────────┘
                         │
                         ▼
                ┌──────────────────┐
                │  Test Reports    │
                │  - HTML Report   │
                │  - JSON Results  │
                │  - Console Log   │
                └──────────────────┘
```

## 📊 Test Case Flow

### Epic 6.2.1: Expansion Flow

```
Start
  │
  ├─► Launch single model session
  │     │
  │     ├─► Wait for output
  │     │
  │     └─► Click "召唤多方验证"
  │           │
  │           ├─► Select 3 new models
  │           │
  │           ├─► Confirm expansion
  │           │
  │           ├─► Verify layout transition (1→4 columns)
  │           │
  │           ├─► Verify new models start < 5s
  │           │
  │           └─► Verify original model continues
  │
  ├─► Test expansion failure scenario
  │     │
  │     └─► Mock network error → Verify error toast
  │
  └─► Test cancel expansion
        │
        └─► Cancel modal → Verify no changes
```

### Epic 6.2.2: Debate Flow

```
Start
  │
  ├─► Launch multi-model session (3 models)
  │     │
  │     ├─► Wait for all models complete
  │     │
  │     ├─► Click "开启辩论"
  │     │
  │     ├─► Select concurrent mode + 2 rounds
  │     │
  │     ├─► Start debate
  │     │
  │     ├─► Wait for Round 1
  │     │
  │     ├─► Verify rebuttal cards
  │     │
  │     ├─► Click "停止辩论"
  │     │
  │     └─► Verify stop < 500ms + content preserved
  │
  ├─► Test sequential mode
  │
  ├─► Test single model restriction
  │
  └─► Test model error handling
```

### Epic 6.2.3: Summary Flow

```
Start
  │
  ├─► Complete full debate flow
  │     │
  │     ├─► Trigger summary
  │     │
  │     ├─► Wait for Meta-Model generation
  │     │
  │     ├─► Verify 4 sections:
  │     │     ├─► Consensus Points
  │     │     ├─► Conflict Points
  │     │     ├─► Risk Warnings
  │     │     └─► Recommendations
  │     │
  │     ├─► Verify conflict highlighting
  │     │
  │     ├─► Test PDF export
  │     │
  │     └─► Test Markdown export
  │
  ├─► Test summary failure
  │
  ├─► Test panel open/close
  │
  ├─► Test no-debate summary
  │
  └─► Test citation tracking
```

## 🔧 Helper Functions Flow

```
test-helpers.ts
  │
  ├─► startSingleModelSession()
  │     └─► Fill question → Select model → Submit
  │
  ├─► startMultiModelSession()
  │     └─► Fill question → Select models → Submit
  │
  ├─► waitForAllModelsComplete()
  │     └─► Poll for completion indicators
  │
  ├─► triggerExpansion()
  │     └─► Click button → Select models → Confirm
  │
  ├─► startDebate()
  │     └─► Open config → Set mode/rounds → Start
  │
  ├─► stopDebate()
  │     └─► Click stop → Wait for status change
  │
  ├─► triggerSummary()
  │     └─► Click button → Wait for drawer → Wait for content
  │
  ├─► validateReportStructure()
  │     └─► Check 4 sections → Verify headings
  │
  ├─► exportReport()
  │     └─► Select format → Confirm → Wait for download
  │
  ├─► measureFPS()
  │     └─► Use Performance API → Count frames
  │
  └─► setupConsoleErrorTracking()
        └─► Listen to console → Collect errors
```

## 🎯 Data Flow

```
User Action
    │
    ▼
Frontend UI
    │
    ├─► data-testid attributes
    │     │
    │     └─► Playwright locators
    │           │
    │           └─► Test assertions
    │
    ├─► SSE Events
    │     │
    │     └─► Event monitoring
    │           │
    │           └─► State validation
    │
    └─► HTTP API
          │
          ├─► Request interception (mocking)
          │
          └─► Response validation
```

## 📈 Performance Monitoring Flow

```
Test Execution
    │
    ├─► FPS Measurement
    │     │
    │     └─► requestAnimationFrame loop
    │           │
    │           └─► Assert ≥ 55 FPS
    │
    ├─► Response Time
    │     │
    │     ├─► Record start timestamp
    │     ├─► Execute action
    │     ├─► Wait for condition
    │     └─► Calculate duration
    │           │
    │           └─► Assert < threshold
    │
    └─► Network Monitoring
          │
          ├─► Track SSE connections
          ├─► Monitor API calls
          └─► Detect timeouts
```

## 🔍 Error Detection Flow

```
Test Execution
    │
    ├─► Console Error Tracking
    │     │
    │     └─► page.on('console') listener
    │           │
    │           └─► Collect error messages
    │                 │
    │                 └─► Assert zero errors
    │
    ├─► Network Error Simulation
    │     │
    │     └─► page.route() interception
    │           │
    │           └─► Return 500 status
    │                 │
    │                 └─► Verify error handling
    │
    └─► Element Validation
          │
          ├─► Check visibility
          ├─► Check content
          └─► Check attributes
                │
                └─► Fail with screenshot on error
```

## 🎬 CI/CD Integration Flow

```
Git Push
    │
    ▼
GitHub Actions Trigger
    │
    ├─► Checkout code
    │
    ├─► Setup Node.js
    │
    ├─► Install dependencies
    │     │
    │     └─► npm install
    │           │
    │           └─► npx playwright install --with-deps
    │
    ├─► Run tests
    │     │
    │     └─► npm test (with CI=true)
    │           │
    │           ├─► Retries: 2
    │           ├─► Workers: 1
    │           └─► Generate reports
    │
    └─► Upload artifacts
          │
          ├─► playwright-report/
          ├─► test-results/
          └─► screenshots/
```

---

**Legend**:
- `│` : Sequential flow
- `├─►` : Branch/parallel flow
- `└─►` : Final step in branch
- `▼` : Downward flow

**Last Updated**: 2026-03-16
