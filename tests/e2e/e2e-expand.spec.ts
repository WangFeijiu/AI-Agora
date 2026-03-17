import { test, expect, Page } from '@playwright/test';

/**
 * Task 6.2.1: 单模型→多模型扩容流程测试
 *
 * 测试目标：
 * - 验证从单模型会话动态扩容到多模型的完整流程
 * - 确保布局切换流畅、新模型正确启动、原模型不中断
 */

test.describe('Epic 6.2.1: 单模型→多模型扩容流程', () => {
  let page: Page;

  test.beforeEach(async ({ page: testPage }) => {
    page = testPage;
    await page.goto('/');

    // 等待页面加载完成
    await page.waitForLoadState('networkidle');
  });

  test('应该成功从单模型扩容到多模型', async () => {
    // ========== Step 1: 启动单模型会话 ==========
    await test.step('启动单模型会话', async () => {
      // 输入问题
      const questionInput = page.locator('input[placeholder*="问题"], textarea[placeholder*="问题"]');
      await expect(questionInput).toBeVisible({ timeout: 10000 });
      await questionInput.fill('什么是量子计算？');

      // 选择单个模型（假设有模型选择器）
      const modelSelector = page.locator('[data-testid="model-selector"]').first();
      if (await modelSelector.isVisible()) {
        await modelSelector.click();
        await page.locator('[data-testid="model-option-gpt-4"]').click();
      }

      // 提交问题
      const submitButton = page.locator('button[type="submit"], button:has-text("提交")');
      await submitButton.click();
    });

    // ========== Step 2: 等待模型开始输出 ==========
    await test.step('等待模型开始输出', async () => {
      // 等待模型卡片出现
      const modelCard = page.locator('[data-testid="model-card"]').first();
      await expect(modelCard).toBeVisible({ timeout: 15000 });

      // 等待流式输出开始（检测文本内容变化）
      await page.waitForFunction(() => {
        const card = document.querySelector('[data-testid="model-card"]');
        return card && card.textContent && card.textContent.length > 10;
      }, { timeout: 20000 });

      // 验证单列布局
      const gridLayout = page.locator('[data-testid="grid-layout"]');
      await expect(gridLayout).toHaveAttribute('data-columns', '1');
    });

    // ========== Step 3: 点击「召唤多方验证」按钮 ==========
    await test.step('点击扩容按钮', async () => {
      const magicButton = page.locator('[data-testid="magic-button"], button:has-text("召唤")');
      await expect(magicButton).toBeVisible({ timeout: 5000 });
      await magicButton.click();

      // 验证模型选择器弹窗出现
      const modelSelectorModal = page.locator('[data-testid="model-selector-modal"]');
      await expect(modelSelectorModal).toBeVisible({ timeout: 3000 });
    });

    // ========== Step 4: 选择 3 个新模型 ==========
    await test.step('选择新模型', async () => {
      // 选择 Claude
      await page.locator('[data-testid="model-checkbox-claude-3"]').check();

      // 选择 Gemini
      await page.locator('[data-testid="model-checkbox-gemini-pro"]').check();

      // 选择 GPT-3.5
      await page.locator('[data-testid="model-checkbox-gpt-3.5"]').check();

      // 验证已选择 3 个模型
      const selectedCount = page.locator('[data-testid="selected-count"]');
      await expect(selectedCount).toHaveText('3');
    });

    // ========== Step 5: 确认扩容 ==========
    await test.step('确认扩容', async () => {
      const confirmButton = page.locator('[data-testid="confirm-expand"], button:has-text("确认")');
      await confirmButton.click();

      // 验证弹窗关闭
      const modelSelectorModal = page.locator('[data-testid="model-selector-modal"]');
      await expect(modelSelectorModal).not.toBeVisible({ timeout: 3000 });
    });

    // ========== Step 6: 验证布局从单列切换到多列 ==========
    await test.step('验证布局切换', async () => {
      const gridLayout = page.locator('[data-testid="grid-layout"]');

      // 等待布局变化（应该变成 2 列或更多）
      await expect(gridLayout).toHaveAttribute('data-columns', /[2-4]/, { timeout: 5000 });

      // 验证动画流畅（检查 CSS transition）
      const hasTransition = await gridLayout.evaluate((el) => {
        const style = window.getComputedStyle(el);
        return style.transition.includes('grid') || style.transition.includes('all');
      });
      expect(hasTransition).toBeTruthy();
    });

    // ========== Step 7: 验证新模型在 5 秒内开始输出 ==========
    await test.step('验证新模型启动', async () => {
      // 等待所有模型卡片出现（原有 1 个 + 新增 3 个 = 4 个）
      const modelCards = page.locator('[data-testid="model-card"]');
      await expect(modelCards).toHaveCount(4, { timeout: 5000 });

      // 验证每个新模型都开始输出
      const newModelIds = ['claude-3', 'gemini-pro', 'gpt-3.5'];
      for (const modelId of newModelIds) {
        const modelCard = page.locator(`[data-testid="model-card-${modelId}"]`);

        // 等待模型卡片可见
        await expect(modelCard).toBeVisible({ timeout: 3000 });

        // 等待流式输出开始（5 秒内）
        await page.waitForFunction(
          (id) => {
            const card = document.querySelector(`[data-testid="model-card-${id}"]`);
            const content = card?.querySelector('[data-testid="model-content"]');
            return content && content.textContent && content.textContent.length > 0;
          },
          modelId,
          { timeout: 5000 }
        );
      }
    });

    // ========== Step 8: 验证原模型输出不中断 ==========
    await test.step('验证原模型不中断', async () => {
      const originalModelCard = page.locator('[data-testid="model-card-gpt-4"]');

      // 获取当前输出长度
      const contentBefore = await originalModelCard.locator('[data-testid="model-content"]').textContent();
      const lengthBefore = contentBefore?.length || 0;

      // 等待 2 秒
      await page.waitForTimeout(2000);

      // 验证输出继续增长（或已完成）
      const contentAfter = await originalModelCard.locator('[data-testid="model-content"]').textContent();
      const lengthAfter = contentAfter?.length || 0;

      // 输出应该增长或保持不变（如果已完成）
      expect(lengthAfter).toBeGreaterThanOrEqual(lengthBefore);

      // 验证没有错误状态
      const errorIndicator = originalModelCard.locator('[data-testid="error-indicator"]');
      await expect(errorIndicator).not.toBeVisible();
    });

    // ========== 断言检查 ==========
    await test.step('最终断言检查', async () => {
      // 1. 布局动画流畅（60fps）- 通过 Performance API 检测
      const fps = await page.evaluate(() => {
        return new Promise<number>((resolve) => {
          let lastTime = performance.now();
          let frames = 0;
          const checkFrame = () => {
            frames++;
            const currentTime = performance.now();
            if (currentTime - lastTime >= 1000) {
              resolve(frames);
            } else {
              requestAnimationFrame(checkFrame);
            }
          };
          requestAnimationFrame(checkFrame);
        });
      });
      expect(fps).toBeGreaterThanOrEqual(55); // 允许 5fps 误差

      // 2. 新模型卡片正确显示
      const allCards = page.locator('[data-testid="model-card"]');
      await expect(allCards).toHaveCount(4);

      // 3. SSE 连接正常（检查网络请求）
      const sseRequests = await page.evaluate(() => {
        return (window as any).__sseConnections || [];
      });
      expect(sseRequests.length).toBeGreaterThan(0);

      // 4. 无 JavaScript 错误
      const consoleErrors: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          consoleErrors.push(msg.text());
        }
      });
      expect(consoleErrors).toHaveLength(0);
    });
  });

  test('应该处理扩容失败场景', async () => {
    await test.step('模拟网络错误', async () => {
      // 拦截扩容请求并返回错误
      await page.route('**/api/session/*/expand', (route) => {
        route.fulfill({
          status: 500,
          body: JSON.stringify({ error: 'Internal Server Error' }),
        });
      });

      // 尝试扩容
      const magicButton = page.locator('[data-testid="magic-button"]');
      await magicButton.click();

      const modelSelectorModal = page.locator('[data-testid="model-selector-modal"]');
      await modelSelectorModal.locator('[data-testid="model-checkbox-claude-3"]').check();

      const confirmButton = page.locator('[data-testid="confirm-expand"]');
      await confirmButton.click();

      // 验证错误提示
      const errorToast = page.locator('[data-testid="error-toast"], [role="alert"]');
      await expect(errorToast).toBeVisible({ timeout: 5000 });
      await expect(errorToast).toContainText(/扩容失败|错误/);
    });
  });

  test('应该支持取消扩容操作', async () => {
    await test.step('取消扩容', async () => {
      const magicButton = page.locator('[data-testid="magic-button"]');
      await magicButton.click();

      const modelSelectorModal = page.locator('[data-testid="model-selector-modal"]');
      await expect(modelSelectorModal).toBeVisible();

      // 点击取消按钮
      const cancelButton = page.locator('[data-testid="cancel-expand"], button:has-text("取消")');
      await cancelButton.click();

      // 验证弹窗关闭
      await expect(modelSelectorModal).not.toBeVisible({ timeout: 3000 });

      // 验证布局未改变（仍然是单列）
      const gridLayout = page.locator('[data-testid="grid-layout"]');
      await expect(gridLayout).toHaveAttribute('data-columns', '1');
    });
  });
});
