# End-to-End Testing Suite

## 概述

本目录包含 AI 决策与辩论协作系统的端到端测试套件，使用 Playwright 框架实现。

## 测试覆盖

### Epic 6.2.1: 单模型→多模型扩容流程 (`e2e-expand.spec.ts`)

测试动态扩容功能的完整流程：

- ✅ 从单模型会话启动
- ✅ 动态添加多个新模型
- ✅ 验证布局平滑切换（单列→多列）
- ✅ 验证新模型在 5 秒内启动
- ✅ 验证原模型输出不中断
- ✅ 验证 60fps 动画性能
- ✅ 错误处理和取消操作

### Epic 6.2.2: 辩论触发→人工中断流程 (`e2e-debate.spec.ts`)

测试辩论功能的完整流程：

- ✅ 多模型会话启动
- ✅ 辩论按钮仅在多模型完成后显示
- ✅ 支持顺序流和并发流模式
- ✅ 辩论时间轴正确显示
- ✅ 引用卡片正确挂载
- ✅ 人工中断响应时间 < 500ms
- ✅ 已完成内容正确保存
- ✅ 单模型时禁用辩论功能

### Epic 6.2.3: 汇总报告生成流程 (`e2e-summary.spec.ts`)

测试 Meta-Model 汇总功能：

- ✅ 完整辩论流程后触发汇总
- ✅ 报告包含四个必需部分：
  - 共识点（Consensus Points）
  - 冲突点（Conflict Points）
  - 风险提示（Risk Warnings）
  - 推荐方案（Recommendations）
- ✅ 冲突点高亮显示
- ✅ PDF 导出功能
- ✅ Markdown 导出功能
- ✅ 无辩论时的基础汇总
- ✅ 模型引用来源追踪

## 安装依赖

```bash
cd tests/e2e
npm install
```

## 安装 Playwright 浏览器

```bash
npx playwright install
```

## 运行测试

### 运行所有测试

```bash
npm test
```

### 运行特定测试文件

```bash
# 扩容测试
npm run test:expand

# 辩论测试
npm run test:debate

# 汇总测试
npm run test:summary
```

### 调试模式

```bash
npm run test:debug
```

### UI 模式（交互式）

```bash
npm run test:ui
```

### 有头模式（显示浏览器）

```bash
npm run test:headed
```

## 查看测试报告

```bash
npm run test:report
```

报告将在浏览器中打开，包含：
- 测试执行时间
- 通过/失败统计
- 失败截图
- 执行视频（失败时）
- 网络请求追踪

## 测试配置

### 环境变量

- `BASE_URL`: 前端应用 URL（默认: `http://localhost:5173`）
- `CI`: CI 环境标志（影响重试次数和并行度）

### 浏览器支持

- ✅ Chromium（Chrome/Edge）
- ✅ Firefox
- ✅ WebKit（Safari）
- ✅ Mobile Chrome（Pixel 5 模拟）

## 测试数据约定

### Data-testid 属性

所有测试依赖 `data-testid` 属性进行元素定位，确保前端组件包含以下标识：

#### 通用组件
- `grid-layout`: 模型矩阵布局容器
- `model-card`: 模型卡片
- `model-card-{modelId}`: 特定模型卡片
- `model-content`: 模型输出内容
- `stream-complete`: 流式输出完成标记
- `error-indicator`: 错误指示器

#### 扩容功能
- `magic-button`: 召唤多方验证按钮
- `model-selector-modal`: 模型选择器弹窗
- `model-checkbox-{modelId}`: 模型复选框
- `selected-count`: 已选择模型数量
- `confirm-expand`: 确认扩容按钮
- `cancel-expand`: 取消扩容按钮

#### 辩论功能
- `debate-trigger`: 开启辩论按钮
- `debate-config-panel`: 辩论配置面板
- `debate-mode-sequential`: 顺序流模式
- `debate-mode-concurrent`: 并发流模式
- `debate-rounds-input`: 辩论轮次输入
- `start-debate`: 开始辩论按钮
- `debate-stop`: 停止辩论按钮
- `debate-timeline`: 辩论时间轴
- `debate-round-{n}`: 第 N 轮标记
- `rebuttal-card`: 反驳卡片
- `quoted-text`: 引用文本
- `rebuttal-content`: 反驳内容
- `connection-line`: 引用连接线
- `debate-stopped-indicator`: 停止状态标记

#### 汇总功能
- `summary-trigger`: 生成汇总按钮
- `summary-loading`: 汇总加载状态
- `analysis-drawer`: 分析面板抽屉
- `analysis-content`: 分析内容容器
- `section-consensus`: 共识点部分
- `section-conflict`: 冲突点部分
- `section-risk`: 风险提示部分
- `section-recommendation`: 推荐方案部分
- `conflict-highlight`: 冲突高亮标记
- `export-button`: 导出按钮
- `export-format-pdf`: PDF 格式选项
- `export-format-markdown`: Markdown 格式选项
- `confirm-export`: 确认导出按钮
- `citation`: 引用标记
- `close-drawer`: 关闭抽屉按钮
- `reopen-analysis`: 重新打开分析按钮

## 性能基准

### 响应时间要求

- 扩容布局切换: < 500ms
- 人工中断响应: < 500ms
- 新模型启动: < 5s
- 报告生成: < 90s

### 动画性能

- 布局切换帧率: ≥ 55 FPS（允许 5fps 误差）
- 流式渲染: 无明显卡顿

## 故障排查

### 测试超时

如果测试频繁超时，检查：
1. 后端 API 是否正常运行
2. 模型 API 密钥是否配置正确
3. 网络连接是否稳定
4. 增加 `timeout` 配置值

### 元素定位失败

如果元素定位失败，检查：
1. 前端组件是否包含正确的 `data-testid`
2. 组件渲染时机是否正确
3. 使用 `--debug` 模式逐步调试

### 下载测试失败

如果导出测试失败，检查：
1. 浏览器下载权限
2. 文件系统写入权限
3. 导出功能是否正确实现

## CI/CD 集成

### GitHub Actions 示例

```yaml
name: E2E Tests

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: '18'
      - name: Install dependencies
        run: |
          cd tests/e2e
          npm install
          npx playwright install --with-deps
      - name: Run tests
        run: |
          cd tests/e2e
          npm test
        env:
          CI: true
      - name: Upload test results
        if: always()
        uses: actions/upload-artifact@v3
        with:
          name: playwright-report
          path: tests/e2e/playwright-report/
```

## 最佳实践

1. **独立性**: 每个测试应该独立运行，不依赖其他测试的状态
2. **清理**: 使用 `beforeEach` 和 `afterEach` 确保测试环境干净
3. **等待**: 使用 Playwright 的自动等待机制，避免硬编码 `waitForTimeout`
4. **断言**: 使用明确的断言消息，便于定位问题
5. **截图**: 失败时自动截图，保留现场证据
6. **重试**: CI 环境启用重试机制，减少偶发性失败

## 维护指南

### 添加新测试

1. 在对应的 `.spec.ts` 文件中添加新的 `test()` 块
2. 遵循现有的测试结构和命名约定
3. 添加清晰的注释说明测试目的
4. 更新本 README 的测试覆盖部分

### 更新测试

1. 当前端组件变更时，同步更新 `data-testid`
2. 当 API 契约变更时，更新请求拦截逻辑
3. 当性能要求变更时，更新断言阈值

## 联系方式

如有问题或建议，请联系 End-to-End Tester Agent 或提交 Issue。

---

**最后更新**: 2026-03-16
**版本**: 1.0
**状态**: 已完成
