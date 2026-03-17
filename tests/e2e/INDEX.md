# 📚 E2E Test Suite - File Index

## 🎯 Quick Navigation

### 🚀 Getting Started
- **[QUICKSTART.md](./QUICKSTART.md)** - 5-minute quick start guide
- **[README.md](./README.md)** - Comprehensive documentation

### 📊 Reports & Documentation
- **[E2E_REPORT.md](./E2E_REPORT.md)** - Detailed test report with metrics
- **[IMPLEMENTATION_SUMMARY.md](./IMPLEMENTATION_SUMMARY.md)** - Deliverables summary
- **[TEST_FLOW_DIAGRAM.md](./TEST_FLOW_DIAGRAM.md)** - Visual flow diagrams

### 🧪 Test Specifications
- **[e2e-expand.spec.ts](./e2e-expand.spec.ts)** - Task 6.2.1: Expansion flow tests
- **[e2e-debate.spec.ts](./e2e-debate.spec.ts)** - Task 6.2.2: Debate flow tests
- **[e2e-summary.spec.ts](./e2e-summary.spec.ts)** - Task 6.2.3: Summary flow tests

### 🔧 Configuration & Utilities
- **[playwright.config.ts](./playwright.config.ts)** - Playwright configuration
- **[test-helpers.ts](./test-helpers.ts)** - Reusable test utilities
- **[package.json](./package.json)** - Dependencies and scripts
- **[tsconfig.json](./tsconfig.json)** - TypeScript configuration
- **[.gitignore](./.gitignore)** - Git ignore rules

---

## 📁 File Details

### Core Test Files

#### e2e-expand.spec.ts
**Purpose**: Test single model → multi-model expansion flow
**Test Cases**: 3
- ✅ 应该成功从单模型扩容到多模型
- ✅ 应该处理扩容失败场景
- ✅ 应该支持取消扩容操作

**Key Validations**:
- Layout transition (1→4 columns)
- New models start < 5s
- Original model continues
- Animation ≥ 55 FPS

---

#### e2e-debate.spec.ts
**Purpose**: Test debate trigger and manual interruption flow
**Test Cases**: 4
- ✅ 应该成功触发辩论并支持人工中断
- ✅ 应该支持顺序流模式辩论
- ✅ 应该在单模型时禁用辩论按钮
- ✅ 应该处理辩论过程中的模型错误

**Key Validations**:
- Debate button only visible with multiple models
- Stop button response < 500ms
- Rebuttal cards display correctly
- Content preservation on interrupt

---

#### e2e-summary.spec.ts
**Purpose**: Test summary report generation flow
**Test Cases**: 5
- ✅ 应该成功生成完整的汇总报告
- ✅ 应该处理汇总生成失败场景
- ✅ 应该支持关闭和重新打开分析面板
- ✅ 应该在没有辩论时生成基础汇总
- ✅ 应该正确显示模型引用来源

**Key Validations**:
- Report contains 4 sections (consensus, conflict, risk, recommendations)
- Conflict highlighting works
- PDF export functional
- Markdown export functional

---

### Configuration Files

#### playwright.config.ts
**Purpose**: Playwright test framework configuration
**Key Settings**:
- Timeout: 60s per test
- Retries: 2 on CI, 0 locally
- Browsers: Chromium, Firefox, WebKit, Mobile Chrome
- Auto-start web server
- Reports: HTML, JSON, List

---

#### test-helpers.ts
**Purpose**: Reusable test utility functions
**Functions** (15+):
- `startSingleModelSession()` - Launch single model
- `startMultiModelSession()` - Launch multiple models
- `waitForAllModelsComplete()` - Wait for completion
- `triggerExpansion()` - Expand to more models
- `startDebate()` - Start debate flow
- `stopDebate()` - Stop debate
- `triggerSummary()` - Generate summary
- `validateReportStructure()` - Check report sections
- `exportReport()` - Export to PDF/Markdown
- `measureFPS()` - Measure frame rate
- `setupConsoleErrorTracking()` - Track errors
- And more...

---

#### package.json
**Purpose**: NPM package configuration
**Scripts**:
- `test` - Run all tests
- `test:expand` - Run expansion tests
- `test:debate` - Run debate tests
- `test:summary` - Run summary tests
- `test:headed` - Run with visible browser
- `test:debug` - Debug mode
- `test:ui` - Interactive UI mode
- `test:report` - View HTML report

**Dependencies**:
- @playwright/test: ^1.42.0
- typescript: ^5.3.3
- @types/node: ^20.11.0

---

### Documentation Files

#### README.md (6,876 bytes)
**Sections**:
1. Overview
2. Test Coverage (detailed)
3. Installation
4. Running Tests
5. Configuration
6. Data-testid Conventions
7. Performance Benchmarks
8. Troubleshooting
9. CI/CD Integration
10. Best Practices
11. Maintenance Guide

---

#### E2E_REPORT.md (15,828 bytes)
**Sections**:
1. Executive Summary
2. Test Objectives
3. Test Coverage Summary (all 3 tasks)
4. Test Infrastructure
5. Test Metrics
6. Test Scenarios (happy path, errors, edge cases)
7. Implementation Details
8. Running Instructions
9. Expected Results
10. Maintenance Guide
11. Acceptance Criteria Validation

---

#### QUICKSTART.md (1,900 bytes)
**Sections**:
1. 5-minute quick start
2. Common commands
3. Pre-flight checklist
4. Troubleshooting
5. Expected results

---

#### IMPLEMENTATION_SUMMARY.md (4,100 bytes)
**Sections**:
1. Deliverables list
2. Statistics
3. Acceptance criteria
4. Key features
5. Next steps
6. Status

---

#### TEST_FLOW_DIAGRAM.md (New!)
**Sections**:
1. Test execution flow diagram
2. Test case flow (all 3 epics)
3. Helper functions flow
4. Data flow
5. Performance monitoring flow
6. Error detection flow
7. CI/CD integration flow

---

## 📊 Statistics

| Metric | Value |
|--------|-------|
| Total Files | 12 |
| Test Spec Files | 3 |
| Configuration Files | 4 |
| Documentation Files | 5 |
| Total Lines of Code | 1,500+ |
| Test Cases | 12 |
| Assertions | 60+ |
| Helper Functions | 15+ |

---

## 🎯 Usage Paths

### For First-Time Users
1. Read **QUICKSTART.md**
2. Run `npm install && npx playwright install`
3. Run `npm test`
4. View **E2E_REPORT.md** for details

### For Developers
1. Read **README.md** for comprehensive guide
2. Check **test-helpers.ts** for reusable functions
3. Review **playwright.config.ts** for configuration
4. Add new tests following existing patterns

### For Maintainers
1. Review **IMPLEMENTATION_SUMMARY.md** for overview
2. Check **TEST_FLOW_DIAGRAM.md** for architecture
3. Update tests when frontend changes
4. Keep documentation in sync

### For CI/CD Integration
1. Use **playwright.config.ts** settings
2. Set `CI=true` environment variable
3. Collect artifacts from `playwright-report/`
4. Parse `test-results.json` for metrics

---

## 🔗 Related Files

### Frontend Components (Required)
Components must include these `data-testid` attributes:
- `grid-layout`, `model-card`, `model-content`
- `magic-button`, `model-selector-modal`
- `debate-trigger`, `debate-timeline`, `rebuttal-card`
- `analysis-drawer`, `section-consensus`, `export-button`

See **README.md** for complete list.

### Backend APIs (Required)
Tests expect these endpoints:
- `POST /api/session` - Create session
- `POST /api/session/{id}/expand` - Expand models
- `POST /api/session/{id}/debate` - Start debate
- `POST /api/session/{id}/summary` - Generate summary
- `GET /api/session/{id}/stream` - SSE stream

---

## 🆘 Need Help?

1. **Quick issues**: Check **QUICKSTART.md** troubleshooting
2. **Detailed issues**: Check **README.md** troubleshooting section
3. **Understanding tests**: Read **TEST_FLOW_DIAGRAM.md**
4. **Test results**: Review **E2E_REPORT.md**
5. **Implementation details**: See **IMPLEMENTATION_SUMMARY.md**

---

## ✅ Checklist for Running Tests

- [ ] Frontend running on `http://localhost:5173`
- [ ] Backend API accessible
- [ ] Model API keys configured
- [ ] Dependencies installed (`npm install`)
- [ ] Playwright browsers installed (`npx playwright install`)
- [ ] Network connection stable

---

## 📝 Version History

| Version | Date | Changes |
|---------|------|---------|
| 1.0 | 2026-03-16 | Initial implementation - All 3 tasks complete |

---

**Last Updated**: 2026-03-16
**Status**: ✅ Complete
**Agent**: End-to-End Tester
**Project**: AI 决策与辩论协作系统
