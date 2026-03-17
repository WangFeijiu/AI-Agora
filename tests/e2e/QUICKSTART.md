# 🚀 Quick Start Guide - E2E Testing

## 快速开始（5 分钟）

### 1. 安装依赖

```bash
cd tests/e2e
npm install
npx playwright install chromium
```

### 2. 启动前端服务

在另一个终端窗口：

```bash
cd frontend
npm run dev
```

等待服务启动在 `http://localhost:5173`

### 3. 运行测试

```bash
# 返回 tests/e2e 目录
npm test
```

## 🎯 常用命令

```bash
# 运行单个测试文件
npm run test:expand    # 扩容测试
npm run test:debate    # 辩论测试
npm run test:summary   # 汇总测试

# 调试模式（逐步执行）
npm run test:debug

# 交互式 UI 模式
npm run test:ui

# 显示浏览器窗口
npm run test:headed

# 查看测试报告
npm run test:report
```

## 📋 测试前检查清单

- [ ] 前端服务运行在 `http://localhost:5173`
- [ ] 后端 API 服务正常运行
- [ ] 模型 API 密钥已配置
- [ ] 网络连接稳定
- [ ] Playwright 浏览器已安装

## 🔧 故障排查

### 问题：测试超时

**解决方案**：
1. 检查前端服务是否运行
2. 检查后端 API 是否响应
3. 增加超时时间（编辑 `playwright.config.ts`）

### 问题：元素定位失败

**解决方案**：
1. 确认前端组件包含 `data-testid` 属性
2. 使用 `--debug` 模式检查页面状态
3. 查看截图文件（`test-results/` 目录）

### 问题：下载测试失败

**解决方案**：
1. 检查浏览器下载权限
2. 确认导出功能已实现
3. 查看控制台错误日志

## 📊 预期结果

成功运行后应该看到：

```
✓ 12 tests passed (3-5 minutes)
```

详细报告会自动生成在 `playwright-report/` 目录。

## 📚 更多信息

- 完整文档：`README.md`
- 测试报告：`E2E_REPORT.md`
- 配置文件：`playwright.config.ts`

## 🆘 需要帮助？

查看 `README.md` 的故障排查部分或联系 End-to-End Tester Agent。

---

**祝测试顺利！** 🎉
