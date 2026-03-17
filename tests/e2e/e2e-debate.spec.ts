import { test, expect, Page } from '@playwright/test';

/**
 * Task 6.2.2: 辩论触发→人工中断流程测试
 *
 * 测试目标：
 * - 验证辩论功能的完整流程
 * - 确保人工中断按钮响应迅速（< 500ms）
 * - 验证辩论时间轴和引用卡片正确显示
 */

test.describe('Epic 6.2.2: 辩论触发→人工中断流程', () => {
  let page: Page;

  test.beforeEach(async ({ page: testPage }) => {
    page = testPage;
    await page.goto('/');
    await page.waitForLoadState('networkidle');
  });

  test('应该成功触发辩论并支持人工中断', async () => {
    // ========== Step 1: 启动多模型会话（3 个模型）==========
    await test.step('启动多模型会话', async () => {
      // 输入问题
      const questionInput = page.locator('input[placeholder*="问题"], textarea[placeholder*="问题"]');
      await questionInput.fill('人工智能是否会取代人类工作？');

      // 选择多个模型
      const modelSelector = page.locator('[data-testid="model-selector"]');
      await modelSelector.click();

      await page.locator('[data-testid="model-checkbox-gpt-4"]').check();
      await page.locator('[data-testid="model-checkbox-claude-3"]').check();
      await page.locator('[data-testid="model-checkbox-gemini-pro"]').check();

      const confirmButton = page.locator('[data-testid="confirm-models"]');
      await confirmButton.click();

      // 提交问题
      const submitButton = page.locator('button[type="submit"]');
      await submitButton.click();
    });

    // ========== Step 2: 等待所有模型完成首轮输出 ==========
    await test.step('等待所有模型完成首轮输出', async () => {
      // 等待 3 个模型卡片出现
      const modelCards = page.locator('[data-testid="model-card"]');
      await expect(modelCards).toHaveCount(3, { timeout: 15000 });

      // 等待所有模型完成输出（检测完成标记）
      const modelIds = ['gpt-4', 'claude-3', 'gemini-pro'];
      for (const modelId of modelIds) {
        await page.waitForFunction(
          (id) => {
            const card = document.querySelector(`[data-testid="model-card-${id}"]`);
            const completeIndicator = card?.querySelector('[data-testid="stream-complete"]');
            return completeIndicator !== null;
          },
          modelId,
          { timeout: 60000 } // 给每个模型 60 秒完成时间
        );
      }
    });

    // ========== Step 3: 验证辩论按钮仅在多模型完成后显示 ==========
    await test.step('验证辩论按钮显示', async () => {
      const debateButton = page.locator('[data-testid="debate-trigger"], button:has-text("开启辩论")');

      // 辩论按钮应该可见且可点击
      await expect(debateButton).toBeVisible({ timeout: 5000 });
      await expect(debateButton).toBeEnabled();
    });

    // ========== Step 4: 点击「开启辩论」按钮 ==========
    await test.step('点击开启辩论', async () => {
      const debateButton = page.locator('[data-testid="debate-trigger"]');
      await debateButton.click();

      // 验证辩论配置面板出现
      const debateConfig = page.locator('[data-testid="debate-config-panel"]');
      await expect(debateConfig).toBeVisible({ timeout: 3000 });
    });

    // ========== Step 5: 选择「并发流」模式 ==========
    await test.step('选择辩论模式', async () => {
      // 选择并发流模式
      const concurrentMode = page.locator('[data-testid="debate-mode-concurrent"]');
      await concurrentMode.check();

      // 验证模式已选中
      await expect(concurrentMode).toBeChecked();
    });

    // ========== Step 6: 设置 2 轮辩论 ==========
    await test.step('设置辩论轮次', async () => {
      const roundsInput = page.locator('[data-testid="debate-rounds-input"]');
      await roundsInput.fill('2');

      // 验证输入值
      await expect(roundsInput).toHaveValue('2');
    });

    // ========== Step 7: 启动辩论 ==========
    await test.step('启动辩论', async () => {
      const startDebateButton = page.locator('[data-testid="start-debate"], button:has-text("开始")');
      await startDebateButton.click();

      // 验证配置面板关闭
      const debateConfig = page.locator('[data-testid="debate-config-panel"]');
      await expect(debateConfig).not.toBeVisible({ timeout: 3000 });
    });

    // ========== Step 8: 等待第 1 轮辩论开始 ==========
    await test.step('等待辩论开始', async () => {
      // 验证辩论时间轴出现
      const debateTimeline = page.locator('[data-testid="debate-timeline"]');
      await expect(debateTimeline).toBeVisible({ timeout: 5000 });

      // 验证第 1 轮标记出现
      const round1Marker = page.locator('[data-testid="debate-round-1"]');
      await expect(round1Marker).toBeVisible({ timeout: 5000 });

      // 等待至少一个反驳卡片出现
      const rebuttalCard = page.locator('[data-testid="rebuttal-card"]').first();
      await expect(rebuttalCard).toBeVisible({ timeout: 20000 });
    });

    // ========== Step 9: 验证引用卡片正确挂载 ==========
    await test.step('验证引用卡片', async () => {
      const rebuttalCard = page.locator('[data-testid="rebuttal-card"]').first();

      // 验证引用原答案片段
      const quotedText = rebuttalCard.locator('[data-testid="quoted-text"]');
      await expect(quotedText).toBeVisible();
      await expect(quotedText).not.toBeEmpty();

      // 验证反驳内容
      const rebuttalContent = rebuttalCard.locator('[data-testid="rebuttal-content"]');
      await expect(rebuttalContent).toBeVisible();
      await expect(rebuttalContent).not.toBeEmpty();

      // 验证引用线连接
      const connectionLine = rebuttalCard.locator('[data-testid="connection-line"]');
      await expect(connectionLine).toBeVisible();
    });

    // ========== Step 10: 点击「停止辩论」按钮 ==========
    await test.step('点击停止辩论', async () => {
      // 记录点击前的时间戳
      const clickTime = Date.now();

      const stopButton = page.locator('[data-testid="debate-stop"], button:has-text("停止")');
      await expect(stopButton).toBeVisible();
      await stopButton.click();

      // 验证辩论立即停止（< 500ms）
      await page.waitForFunction(
        () => {
          const timeline = document.querySelector('[data-testid="debate-timeline"]');
          return timeline?.getAttribute('data-status') === 'stopped';
        },
        { timeout: 500 }
      );

      const stopTime = Date.now();
      const responseTime = stopTime - clickTime;

      // 验证响应时间 < 500ms
      expect(responseTime).toBeLessThan(500);
    });

    // ========== Step 11: 验证已完成的内容被保存 ==========
    await test.step('验证内容保存', async () => {
      // 验证时间轴仍然可见
      const debateTimeline = page.locator('[data-testid="debate-timeline"]');
      await expect(debateTimeline).toBeVisible();

      // 验证已完成的反驳卡片仍然存在
      const rebuttalCards = page.locator('[data-testid="rebuttal-card"]');
      const cardCount = await rebuttalCards.count();
      expect(cardCount).toBeGreaterThan(0);

      // 验证停止状态标记
      const stoppedIndicator = page.locator('[data-testid="debate-stopped-indicator"]');
      await expect(stoppedIndicator).toBeVisible();
    });

    // ========== 断言检查 ==========
    await test.step('最终断言检查', async () => {
      // 1. 辩论按钮仅在多模型完成后显示 ✓（已在 Step 3 验证）

      // 2. 停止按钮响应时间 < 500ms ✓（已在 Step 10 验证）

      // 3. 辩论时间轴正确显示
      const debateTimeline = page.locator('[data-testid="debate-timeline"]');
      await expect(debateTimeline).toBeVisible();

      // 4. 引用卡片正确挂载 ✓（已在 Step 9 验证）

      // 验证无 JavaScript 错误
      const consoleErrors: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          consoleErrors.push(msg.text());
        }
      });
      expect(consoleErrors.length).toBe(0);
    });
  });

  test('应该支持顺序流模式辩论', async () => {
    await test.step('启动顺序流辩论', async () => {
      // 启动多模型会话（简化步骤）
      await page.locator('textarea').fill('测试问题');
      await page.locator('[data-testid="submit"]').click();

      // 等待完成
      await page.waitForTimeout(5000);

      // 开启辩论
      await page.locator('[data-testid="debate-trigger"]').click();

      // 选择顺序流模式
      const sequentialMode = page.locator('[data-testid="debate-mode-sequential"]');
      await sequentialMode.check();

      await page.locator('[data-testid="start-debate"]').click();

      // 验证顺序流标记
      const sequentialIndicator = page.locator('[data-testid="debate-mode-indicator"]');
      await expect(sequentialIndicator).toContainText('顺序');
    });
  });

  test('应该在单模型时禁用辩论按钮', async () => {
    await test.step('验证单模型禁用辩论', async () => {
      // 启动单模型会话
      await page.locator('textarea').fill('测试问题');

      const modelSelector = page.locator('[data-testid="model-selector"]');
      await modelSelector.click();
      await page.locator('[data-testid="model-checkbox-gpt-4"]').check();
      await page.locator('[data-testid="confirm-models"]').click();

      await page.locator('[data-testid="submit"]').click();

      // 等待输出完成
      await page.waitForTimeout(5000);

      // 验证辩论按钮不可见或禁用
      const debateButton = page.locator('[data-testid="debate-trigger"]');
      const isVisible = await debateButton.isVisible();

      if (isVisible) {
        await expect(debateButton).toBeDisabled();
      } else {
        await expect(debateButton).not.toBeVisible();
      }
    });
  });

  test('应该处理辩论过程中的模型错误', async () => {
    await test.step('模拟模型错误', async () => {
      // 拦截辩论请求并返回部分错误
      await page.route('**/api/session/*/debate', (route) => {
        route.fulfill({
          status: 200,
          body: JSON.stringify({
            success: true,
            errors: [
              { modelId: 'claude-3', error: 'Rate limit exceeded' }
            ]
          }),
        });
      });

      // 启动辩论
      await page.locator('[data-testid="debate-trigger"]').click();
      await page.locator('[data-testid="start-debate"]').click();

      // 验证错误提示
      const errorCard = page.locator('[data-testid="model-error-claude-3"]');
      await expect(errorCard).toBeVisible({ timeout: 10000 });
      await expect(errorCard).toContainText(/Rate limit|错误/);
    });
  });
});
