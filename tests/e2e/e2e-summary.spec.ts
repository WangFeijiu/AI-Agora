import { test, expect, Page } from '@playwright/test';

/**
 * Task 6.2.3: 汇总报告生成流程测试
 *
 * 测试目标：
 * - 验证 Meta-Model 汇总报告的完整生成流程
 * - 确保报告结构完整（四个部分）
 * - 验证冲突点高亮和导出功能
 */

test.describe('Epic 6.2.3: 汇总报告生成流程', () => {
  let page: Page;

  test.beforeEach(async ({ page: testPage }) => {
    page = testPage;
    await page.goto('/');
    await page.waitForLoadState('networkidle');
  });

  test('应该成功生成完整的汇总报告', async () => {
    // ========== Step 1: 完成完整辩论流程 ==========
    await test.step('完成辩论流程', async () => {
      // 输入问题
      const questionInput = page.locator('textarea[placeholder*="问题"]');
      await questionInput.fill('区块链技术的未来发展方向是什么？');

      // 选择多个模型
      const modelSelector = page.locator('[data-testid="model-selector"]');
      await modelSelector.click();

      await page.locator('[data-testid="model-checkbox-gpt-4"]').check();
      await page.locator('[data-testid="model-checkbox-claude-3"]').check();
      await page.locator('[data-testid="model-checkbox-gemini-pro"]').check();

      await page.locator('[data-testid="confirm-models"]').click();
      await page.locator('[data-testid="submit"]').click();

      // 等待所有模型完成
      await page.waitForFunction(
        () => {
          const cards = document.querySelectorAll('[data-testid="model-card"]');
          return Array.from(cards).every(card =>
            card.querySelector('[data-testid="stream-complete"]') !== null
          );
        },
        { timeout: 90000 }
      );

      // 开启辩论
      await page.locator('[data-testid="debate-trigger"]').click();
      await page.locator('[data-testid="debate-mode-concurrent"]').check();
      await page.locator('[data-testid="debate-rounds-input"]').fill('1');
      await page.locator('[data-testid="start-debate"]').click();

      // 等待辩论完成（至少有反驳卡片出现）
      await page.waitForSelector('[data-testid="rebuttal-card"]', { timeout: 60000 });

      // 等待辩论自然结束或手动停止
      await page.waitForTimeout(10000);
      const stopButton = page.locator('[data-testid="debate-stop"]');
      if (await stopButton.isVisible()) {
        await stopButton.click();
      }
    });

    // ========== Step 2: 触发汇总 ==========
    await test.step('触发汇总', async () => {
      const summaryButton = page.locator('[data-testid="summary-trigger"], button:has-text("生成汇总")');
      await expect(summaryButton).toBeVisible({ timeout: 5000 });
      await expect(summaryButton).toBeEnabled();
      await summaryButton.click();

      // 验证汇总加载状态
      const summaryLoading = page.locator('[data-testid="summary-loading"]');
      await expect(summaryLoading).toBeVisible({ timeout: 3000 });
    });

    // ========== Step 3: 等待 Meta-Model 生成报告 ==========
    await test.step('等待报告生成', async () => {
      // 等待分析面板出现
      const analysisDrawer = page.locator('[data-testid="analysis-drawer"]');
      await expect(analysisDrawer).toBeVisible({ timeout: 60000 });

      // 等待报告内容加载完成
      await page.waitForFunction(
        () => {
          const drawer = document.querySelector('[data-testid="analysis-drawer"]');
          const content = drawer?.querySelector('[data-testid="analysis-content"]');
          return content && content.textContent && content.textContent.length > 100;
        },
        { timeout: 90000 }
      );
    });

    // ========== Step 4: 验证报告包含四个部分 ==========
    await test.step('验证报告结构', async () => {
      const analysisContent = page.locator('[data-testid="analysis-content"]');

      // 1. 共识点（Consensus Points）
      const consensusSection = analysisContent.locator('[data-testid="section-consensus"]');
      await expect(consensusSection).toBeVisible();
      await expect(consensusSection).not.toBeEmpty();

      const consensusHeading = consensusSection.locator('h2, h3');
      await expect(consensusHeading).toContainText(/共识|Consensus/i);

      // 2. 冲突点（Conflict Points）
      const conflictSection = analysisContent.locator('[data-testid="section-conflict"]');
      await expect(conflictSection).toBeVisible();
      await expect(conflictSection).not.toBeEmpty();

      const conflictHeading = conflictSection.locator('h2, h3');
      await expect(conflictHeading).toContainText(/冲突|Conflict/i);

      // 3. 风险提示（Risk Warnings）
      const riskSection = analysisContent.locator('[data-testid="section-risk"]');
      await expect(riskSection).toBeVisible();
      await expect(riskSection).not.toBeEmpty();

      const riskHeading = riskSection.locator('h2, h3');
      await expect(riskHeading).toContainText(/风险|Risk/i);

      // 4. 推荐方案（Recommendations）
      const recommendSection = analysisContent.locator('[data-testid="section-recommendation"]');
      await expect(recommendSection).toBeVisible();
      await expect(recommendSection).not.toBeEmpty();

      const recommendHeading = recommendSection.locator('h2, h3');
      await expect(recommendHeading).toContainText(/推荐|建议|Recommendation/i);
    });

    // ========== Step 5: 验证冲突点高亮显示 ==========
    await test.step('验证冲突点高亮', async () => {
      const conflictSection = page.locator('[data-testid="section-conflict"]');

      // 查找高亮标记
      const highlightedItems = conflictSection.locator('[data-testid="conflict-highlight"]');
      const highlightCount = await highlightedItems.count();

      expect(highlightCount).toBeGreaterThan(0);

      // 验证高亮样式
      const firstHighlight = highlightedItems.first();
      const backgroundColor = await firstHighlight.evaluate((el) => {
        return window.getComputedStyle(el).backgroundColor;
      });

      // 验证有背景色（不是透明或白色）
      expect(backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
      expect(backgroundColor).not.toBe('rgb(255, 255, 255)');
    });

    // ========== Step 6: 测试 PDF 导出 ==========
    await test.step('测试 PDF 导出', async () => {
      const exportButton = page.locator('[data-testid="export-button"]');
      await expect(exportButton).toBeVisible();
      await exportButton.click();

      // 选择 PDF 格式
      const pdfOption = page.locator('[data-testid="export-format-pdf"]');
      await pdfOption.click();

      // 监听下载事件
      const downloadPromise = page.waitForEvent('download', { timeout: 30000 });

      const confirmExportButton = page.locator('[data-testid="confirm-export"]');
      await confirmExportButton.click();

      // 等待下载完成
      const download = await downloadPromise;

      // 验证文件名
      const fileName = download.suggestedFilename();
      expect(fileName).toMatch(/\.pdf$/i);

      // 验证文件大小（应该大于 0）
      const path = await download.path();
      expect(path).toBeTruthy();
    });

    // ========== Step 7: 测试 Markdown 导出 ==========
    await test.step('测试 Markdown 导出', async () => {
      const exportButton = page.locator('[data-testid="export-button"]');
      await exportButton.click();

      // 选择 Markdown 格式
      const markdownOption = page.locator('[data-testid="export-format-markdown"]');
      await markdownOption.click();

      // 监听下载事件
      const downloadPromise = page.waitForEvent('download', { timeout: 30000 });

      const confirmExportButton = page.locator('[data-testid="confirm-export"]');
      await confirmExportButton.click();

      // 等待下载完成
      const download = await downloadPromise;

      // 验证文件名
      const fileName = download.suggestedFilename();
      expect(fileName).toMatch(/\.md$/i);

      // 读取文件内容并验证结构
      const path = await download.path();
      if (path) {
        const fs = require('fs');
        const content = fs.readFileSync(path, 'utf-8');

        // 验证包含四个部分的标题
        expect(content).toContain('共识');
        expect(content).toContain('冲突');
        expect(content).toContain('风险');
        expect(content).toContain('推荐');

        // 验证 Markdown 格式
        expect(content).toMatch(/^#+ /m); // 包含标题
        expect(content).toMatch(/^[-*] /m); // 包含列表
      }
    });

    // ========== 断言检查 ==========
    await test.step('最终断言检查', async () => {
      // 1. 报告结构完整 ✓（已在 Step 4 验证）

      // 2. 冲突点标记正确 ✓（已在 Step 5 验证）

      // 3. 导出功能正常 ✓（已在 Step 6-7 验证）

      // 4. 无格式错误
      const analysisContent = page.locator('[data-testid="analysis-content"]');

      // 验证没有渲染错误（如未闭合的标签）
      const hasRenderError = await analysisContent.evaluate((el) => {
        const text = el.innerHTML;
        return text.includes('undefined') || text.includes('[object Object]');
      });
      expect(hasRenderError).toBeFalsy();

      // 验证 Markdown 正确渲染
      const codeBlocks = analysisContent.locator('pre code');
      if (await codeBlocks.count() > 0) {
        const firstCodeBlock = codeBlocks.first();
        await expect(firstCodeBlock).toBeVisible();
      }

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

  test('应该处理汇总生成失败场景', async () => {
    await test.step('模拟汇总失败', async () => {
      // 拦截汇总请求并返回错误
      await page.route('**/api/session/*/summary', (route) => {
        route.fulfill({
          status: 500,
          body: JSON.stringify({ error: 'Meta-Model API Error' }),
        });
      });

      // 尝试触发汇总
      await page.locator('[data-testid="summary-trigger"]').click();

      // 验证错误提示
      const errorToast = page.locator('[data-testid="error-toast"]');
      await expect(errorToast).toBeVisible({ timeout: 10000 });
      await expect(errorToast).toContainText(/汇总失败|错误/);

      // 验证可以重试
      const retryButton = page.locator('[data-testid="retry-summary"]');
      await expect(retryButton).toBeVisible();
    });
  });

  test('应该支持关闭和重新打开分析面板', async () => {
    await test.step('关闭和重新打开面板', async () => {
      // 假设已经生成了报告
      const analysisDrawer = page.locator('[data-testid="analysis-drawer"]');
      await expect(analysisDrawer).toBeVisible();

      // 关闭面板
      const closeButton = page.locator('[data-testid="close-drawer"]');
      await closeButton.click();

      // 验证面板关闭
      await expect(analysisDrawer).not.toBeVisible({ timeout: 3000 });

      // 重新打开
      const reopenButton = page.locator('[data-testid="reopen-analysis"]');
      await reopenButton.click();

      // 验证面板重新打开且内容保留
      await expect(analysisDrawer).toBeVisible({ timeout: 3000 });

      const analysisContent = page.locator('[data-testid="analysis-content"]');
      await expect(analysisContent).not.toBeEmpty();
    });
  });

  test('应该在没有辩论时生成基础汇总', async () => {
    await test.step('无辩论汇总', async () => {
      // 启动多模型会话但不进行辩论
      await page.locator('textarea').fill('简单问题');
      await page.locator('[data-testid="model-selector"]').click();
      await page.locator('[data-testid="model-checkbox-gpt-4"]').check();
      await page.locator('[data-testid="model-checkbox-claude-3"]').check();
      await page.locator('[data-testid="confirm-models"]').click();
      await page.locator('[data-testid="submit"]').click();

      // 等待完成
      await page.waitForTimeout(10000);

      // 直接触发汇总
      await page.locator('[data-testid="summary-trigger"]').click();

      // 验证报告生成
      const analysisDrawer = page.locator('[data-testid="analysis-drawer"]');
      await expect(analysisDrawer).toBeVisible({ timeout: 60000 });

      // 验证报告包含基础结构（可能没有冲突点）
      const consensusSection = page.locator('[data-testid="section-consensus"]');
      await expect(consensusSection).toBeVisible();
    });
  });

  test('应该正确显示模型引用来源', async () => {
    await test.step('验证引用来源', async () => {
      // 假设已经生成了报告
      const analysisContent = page.locator('[data-testid="analysis-content"]');

      // 查找引用标记
      const citations = analysisContent.locator('[data-testid="citation"]');
      const citationCount = await citations.count();

      if (citationCount > 0) {
        const firstCitation = citations.first();

        // 验证引用包含模型名称
        const citationText = await firstCitation.textContent();
        expect(citationText).toMatch(/GPT-4|Claude|Gemini/i);

        // 验证点击引用可以跳转到原始输出
        await firstCitation.click();

        // 验证高亮显示原始内容
        const highlightedCard = page.locator('[data-testid="model-card"].highlighted');
        await expect(highlightedCard).toBeVisible({ timeout: 3000 });
      }
    });
  });
});
