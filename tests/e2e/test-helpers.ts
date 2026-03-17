import { Page, expect } from '@playwright/test';

/**
 * 测试辅助工具函数
 * 提供可复用的测试操作和断言
 */

/**
 * 启动单模型会话
 */
export async function startSingleModelSession(
  page: Page,
  question: string,
  modelId: string = 'gpt-4'
) {
  const questionInput = page.locator('input[placeholder*="问题"], textarea[placeholder*="问题"]');
  await expect(questionInput).toBeVisible({ timeout: 10000 });
  await questionInput.fill(question);

  const modelSelector = page.locator('[data-testid="model-selector"]').first();
  if (await modelSelector.isVisible()) {
    await modelSelector.click();
    await page.locator(`[data-testid="model-option-${modelId}"]`).click();
  }

  const submitButton = page.locator('button[type="submit"], button:has-text("提交")');
  await submitButton.click();
}

/**
 * 启动多模型会话
 */
export async function startMultiModelSession(
  page: Page,
  question: string,
  modelIds: string[] = ['gpt-4', 'claude-3', 'gemini-pro']
) {
  const questionInput = page.locator('input[placeholder*="问题"], textarea[placeholder*="问题"]');
  await expect(questionInput).toBeVisible({ timeout: 10000 });
  await questionInput.fill(question);

  const modelSelector = page.locator('[data-testid="model-selector"]');
  await modelSelector.click();

  for (const modelId of modelIds) {
    await page.locator(`[data-testid="model-checkbox-${modelId}"]`).check();
  }

  const confirmButton = page.locator('[data-testid="confirm-models"]');
  await confirmButton.click();

  const submitButton = page.locator('button[type="submit"]');
  await submitButton.click();
}

/**
 * 等待所有模型完成输出
 */
export async function waitForAllModelsComplete(
  page: Page,
  modelIds: string[],
  timeout: number = 90000
) {
  for (const modelId of modelIds) {
    await page.waitForFunction(
      (id) => {
        const card = document.querySelector(`[data-testid="model-card-${id}"]`);
        const completeIndicator = card?.querySelector('[data-testid="stream-complete"]');
        return completeIndicator !== null;
      },
      modelId,
      { timeout }
    );
  }
}

/**
 * 触发扩容操作
 */
export async function triggerExpansion(
  page: Page,
  newModelIds: string[]
) {
  const magicButton = page.locator('[data-testid="magic-button"], button:has-text("召唤")');
  await expect(magicButton).toBeVisible({ timeout: 5000 });
  await magicButton.click();

  const modelSelectorModal = page.locator('[data-testid="model-selector-modal"]');
  await expect(modelSelectorModal).toBeVisible({ timeout: 3000 });

  for (const modelId of newModelIds) {
    await page.locator(`[data-testid="model-checkbox-${modelId}"]`).check();
  }

  const confirmButton = page.locator('[data-testid="confirm-expand"], button:has-text("确认")');
  await confirmButton.click();

  await expect(modelSelectorModal).not.toBeVisible({ timeout: 3000 });
}

/**
 * 启动辩论
 */
export async function startDebate(
  page: Page,
  mode: 'sequential' | 'concurrent' = 'concurrent',
  rounds: number = 2
) {
  const debateButton = page.locator('[data-testid="debate-trigger"], button:has-text("开启辩论")');
  await expect(debateButton).toBeVisible({ timeout: 5000 });
  await debateButton.click();

  const debateConfig = page.locator('[data-testid="debate-config-panel"]');
  await expect(debateConfig).toBeVisible({ timeout: 3000 });

  const modeSelector = page.locator(`[data-testid="debate-mode-${mode}"]`);
  await modeSelector.check();

  const roundsInput = page.locator('[data-testid="debate-rounds-input"]');
  await roundsInput.fill(rounds.toString());

  const startButton = page.locator('[data-testid="start-debate"], button:has-text("开始")');
  await startButton.click();

  await expect(debateConfig).not.toBeVisible({ timeout: 3000 });
}

/**
 * 停止辩论
 */
export async function stopDebate(page: Page) {
  const stopButton = page.locator('[data-testid="debate-stop"], button:has-text("停止")');
  await expect(stopButton).toBeVisible();
  await stopButton.click();

  await page.waitForFunction(
    () => {
      const timeline = document.querySelector('[data-testid="debate-timeline"]');
      return timeline?.getAttribute('data-status') === 'stopped';
    },
    { timeout: 1000 }
  );
}

/**
 * 触发汇总生成
 */
export async function triggerSummary(page: Page) {
  const summaryButton = page.locator('[data-testid="summary-trigger"], button:has-text("生成汇总")');
  await expect(summaryButton).toBeVisible({ timeout: 5000 });
  await summaryButton.click();

  const analysisDrawer = page.locator('[data-testid="analysis-drawer"]');
  await expect(analysisDrawer).toBeVisible({ timeout: 60000 });

  await page.waitForFunction(
    () => {
      const drawer = document.querySelector('[data-testid="analysis-drawer"]');
      const content = drawer?.querySelector('[data-testid="analysis-content"]');
      return content && content.textContent && content.textContent.length > 100;
    },
    { timeout: 90000 }
  );
}

/**
 * 验证报告结构完整性
 */
export async function validateReportStructure(page: Page) {
  const analysisContent = page.locator('[data-testid="analysis-content"]');

  const sections = [
    { testId: 'section-consensus', keywords: ['共识', 'Consensus'] },
    { testId: 'section-conflict', keywords: ['冲突', 'Conflict'] },
    { testId: 'section-risk', keywords: ['风险', 'Risk'] },
    { testId: 'section-recommendation', keywords: ['推荐', '建议', 'Recommendation'] }
  ];

  for (const section of sections) {
    const sectionElement = analysisContent.locator(`[data-testid="${section.testId}"]`);
    await expect(sectionElement).toBeVisible();
    await expect(sectionElement).not.toBeEmpty();

    const heading = sectionElement.locator('h2, h3');
    const headingText = await heading.textContent();
    const hasKeyword = section.keywords.some(keyword =>
      headingText?.includes(keyword)
    );
    expect(hasKeyword).toBeTruthy();
  }
}

/**
 * 导出报告
 */
export async function exportReport(
  page: Page,
  format: 'pdf' | 'markdown'
): Promise<string> {
  const exportButton = page.locator('[data-testid="export-button"]');
  await expect(exportButton).toBeVisible();
  await exportButton.click();

  const formatOption = page.locator(`[data-testid="export-format-${format}"]`);
  await formatOption.click();

  const downloadPromise = page.waitForEvent('download', { timeout: 30000 });

  const confirmButton = page.locator('[data-testid="confirm-export"]');
  await confirmButton.click();

  const download = await downloadPromise;
  const fileName = download.suggestedFilename();

  const expectedExtension = format === 'pdf' ? '.pdf' : '.md';
  expect(fileName).toMatch(new RegExp(`\\${expectedExtension}$`, 'i'));

  const path = await download.path();
  expect(path).toBeTruthy();

  return path || '';
}

/**
 * 测量帧率
 */
export async function measureFPS(page: Page, duration: number = 1000): Promise<number> {
  return await page.evaluate((ms) => {
    return new Promise<number>((resolve) => {
      let lastTime = performance.now();
      let frames = 0;
      const checkFrame = () => {
        frames++;
        const currentTime = performance.now();
        if (currentTime - lastTime >= ms) {
          resolve(frames);
        } else {
          requestAnimationFrame(checkFrame);
        }
      };
      requestAnimationFrame(checkFrame);
    });
  }, duration);
}

/**
 * 检查控制台错误
 */
export function setupConsoleErrorTracking(page: Page): string[] {
  const consoleErrors: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });

  return consoleErrors;
}

/**
 * 验证无 JavaScript 错误
 */
export function assertNoConsoleErrors(errors: string[]) {
  if (errors.length > 0) {
    console.error('Console errors detected:', errors);
  }
  expect(errors).toHaveLength(0);
}

/**
 * 等待网络空闲
 */
export async function waitForNetworkIdle(page: Page, timeout: number = 5000) {
  await page.waitForLoadState('networkidle', { timeout });
}

/**
 * 模拟网络错误
 */
export async function mockNetworkError(
  page: Page,
  urlPattern: string,
  errorMessage: string = 'Internal Server Error'
) {
  await page.route(urlPattern, (route) => {
    route.fulfill({
      status: 500,
      body: JSON.stringify({ error: errorMessage }),
    });
  });
}

/**
 * 验证元素可见性和内容
 */
export async function assertElementVisible(
  page: Page,
  selector: string,
  expectedText?: string
) {
  const element = page.locator(selector);
  await expect(element).toBeVisible({ timeout: 5000 });

  if (expectedText) {
    await expect(element).toContainText(expectedText);
  }
}

/**
 * 测量响应时间
 */
export async function measureResponseTime(
  action: () => Promise<void>,
  condition: () => Promise<boolean>,
  maxTime: number = 1000
): Promise<number> {
  const startTime = Date.now();
  await action();

  while (!(await condition())) {
    if (Date.now() - startTime > maxTime) {
      throw new Error(`Response time exceeded ${maxTime}ms`);
    }
    await new Promise(resolve => setTimeout(resolve, 50));
  }

  return Date.now() - startTime;
}
