import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright 配置文件
 * 用于 AI 决策与辩论协作系统的端到端测试
 */
export default defineConfig({
  testDir: './',

  // 测试超时配置
  timeout: 60 * 1000, // 单个测试 60 秒超时
  expect: {
    timeout: 10 * 1000, // 断言 10 秒超时
  },

  // 失败重试
  retries: process.env.CI ? 2 : 0,

  // 并行执行
  workers: process.env.CI ? 1 : undefined,

  // 报告配置
  reporter: [
    ['html', { outputFolder: 'playwright-report' }],
    ['json', { outputFile: 'test-results.json' }],
    ['list']
  ],

  // 全局配置
  use: {
    // 基础 URL（需要根据实际环境调整）
    baseURL: process.env.BASE_URL || 'http://localhost:5173',

    // 追踪配置
    trace: 'on-first-retry',

    // 截图配置
    screenshot: 'only-on-failure',

    // 视频配置
    video: 'retain-on-failure',

    // 浏览器上下文配置
    viewport: { width: 1920, height: 1080 },

    // 忽略 HTTPS 错误
    ignoreHTTPSErrors: true,

    // 等待网络空闲
    actionTimeout: 15 * 1000,
  },

  // 测试项目配置
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        // 启用性能监控
        launchOptions: {
          args: ['--enable-precise-memory-info']
        }
      },
    },

    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] },
    },

    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] },
    },

    // 移动端测试（可选）
    {
      name: 'mobile-chrome',
      use: { ...devices['Pixel 5'] },
    },
  ],

  // Web Server 配置（自动启动前端开发服务器）
  webServer: {
    command: 'cd ../../frontend && npm run dev',
    url: 'http://localhost:5173',
    reuseExistingServer: !process.env.CI,
    timeout: 120 * 1000,
  },
});
