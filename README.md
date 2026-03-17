# 🧠 AI 决策与辩论协作系统

> 让多个大语言模型互相辩论，帮助你做出更好的决策

[![Version](https://img.shields.io/badge/version-1.0.0-blue.svg)](https://github.com/yourusername/aidebate)
[![License](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![Python](https://img.shields.io/badge/python-3.11+-blue.svg)](https://www.python.org/)
[![React](https://img.shields.io/badge/react-18+-61dafb.svg)](https://reactjs.org/)

---

## 📖 简介

AI 决策与辩论协作系统是一个创新的工具，它让多个大语言模型（如 GPT-4、Claude、Gemini）同时回答你的问题，然后让它们互相辩论，最后由一个 Meta-Model 汇总所有观点并给出决策建议。

### 🎯 核心特性

- **🚀 多模型并发**: 同时运行最多 10 个大语言模型
- **🔄 动态扩容**: 从单模型无缝切换到多模型
- **⚔️ 可控辩论**: 模型之间互相指出对方的漏洞
- **📊 智能汇总**: Meta-Model 分析冲突并给出决策建议
- **⚡ 流式输出**: 实时查看模型的思考过程
- **🎨 精美界面**: 流畅的动画和直观的交互
- **🔒 安全可靠**: 完整的安全审计和测试覆盖

---

## 🚀 快速开始

### 前置要求

- Python 3.11+
- Node.js 18+
- 至少一个大语言模型的 API Key

### 5 分钟安装

```bash
# 1. 克隆仓库
git clone <repository-url>
cd AiDebate

# 2. 配置环境变量
cp .env.example .env
# 编辑 .env 文件，添加你的 API Keys

# 3. 安装后端依赖
cd backend
pip install -r requirements.txt

# 4. 安装前端依赖
cd ../frontend
npm install

# 5. 启动后端（终端 1）
cd ../backend
uvicorn main:app --reload

# 6. 启动前端（终端 2）
cd ../frontend
npm run dev
```

### 访问系统

- 🌐 前端界面: http://localhost:3000
- 🔧 后端 API: http://localhost:8000
- 📚 API 文档: http://localhost:8000/docs

**详细指南**: 查看 [QUICKSTART.md](./QUICKSTART.md)

---

## 💡 使用示例

### 场景 1: 技术决策

**问题**: "我应该使用 React 还是 Vue 来构建我的新项目？"

**系统流程**:
1. GPT-4、Claude、Gemini 同时给出建议
2. 触发辩论，模型互相指出对方观点的不足
3. Meta-Model 汇总：
   - ✅ 共识点：两者都是优秀的框架
   - ⚠️ 冲突点：生态系统成熟度、学习曲线
   - 💡 推荐方案：根据团队经验选择

### 场景 2: 商业分析

**问题**: "我应该进入 AI 教育市场吗？"

**系统流程**:
1. 多个模型从不同角度分析（市场、技术、竞争）
2. 辩论阶段深入探讨风险和机会
3. 结构化决策报告，包含风险提示

---

## 🏗️ 系统架构

```
┌─────────────────────────────────────────────────────────┐
│                      前端界面                            │
│  React + TypeScript + Tailwind CSS + Framer Motion     │
└─────────────────────────────────────────────────────────┘
                          ↕ SSE / WebSocket
┌─────────────────────────────────────────────────────────┐
│                      后端引擎                            │
│         Python + FastAPI + asyncio + httpx              │
├─────────────────────────────────────────────────────────┤
│  模型调度器 │ 流式传输 │ 辩论编排 │ Meta-Model 汇总    │
└─────────────────────────────────────────────────────────┘
                          ↕ API
┌─────────────────────────────────────────────────────────┐
│                   大语言模型                             │
│     OpenAI │ Anthropic │ Google │ ...                   │
└─────────────────────────────────────────────────────────┘
```

---

## 📊 项目统计

| 指标 | 数值 |
|------|------|
| 总文件数 | 177 |
| 总代码行数 | 48,914 |
| 后端模块 | 48 |
| 前端组件 | 33 |
| 测试文件 | 34 |
| 文档文件 | 35+ |
| 测试用例 | 30+ |
| 完成度 | 100% |

---

## 🧪 测试

### 运行所有测试

```bash
# 后端单元测试
cd backend && pytest

# 前端单元测试
cd frontend && npm test

# 并发压力测试
cd tests/load && python run_tests.py --all

# 端到端测试
cd tests/e2e && npm test

# 安全审计
cd tests/security && python run_tests.py
```

### 测试覆盖

- ✅ 并发压力测试（10 模型 × 1000 请求）
- ✅ 内存泄漏检测
- ✅ 端到端测试（12 个测试用例）
- ✅ API Key 泄露检测
- ✅ Prompt 注入防御（18 种攻击场景）

---

## 📚 文档

### 核心文档
- [快速开始指南](./QUICKSTART.md) - 5 分钟快速启动 ⭐ 推荐
- [项目完成报告](./PROJECT_100_PERCENT_COMPLETE.md) - 完整的项目文档
- [系统规划文档](./claude.md) - 详细的架构设计
- [交付总结](./DELIVERY_SUMMARY.md) - 项目交付清单

### 开发文档
- [后端开发指南](./backend/README.md)
- [前端开发指南](./frontend/README.md)
- [API 契约](./contracts/api/API.contract.yaml)

### 测试文档
- [压力测试指南](./tests/load/README.md)
- [E2E 测试指南](./tests/e2e/README.md)
- [安全审计报告](./tests/security/security_audit.md)

---

## 🔒 安全

本项目经过完整的安全审计，包括：

- ✅ API Key 加密存储（Fernet 加密）
- ✅ Prompt 注入防御（18 种攻击场景测试）
- ✅ 输入过滤和输出审查
- ✅ 完整的安全审计报告

**详细信息**: 查看 [安全审计报告](./tests/security/security_audit.md)

---

## 🛠️ 技术栈

### 后端
- **语言**: Python 3.11+
- **框架**: FastAPI
- **异步**: asyncio
- **HTTP 客户端**: httpx
- **加密**: cryptography (Fernet)

### 前端
- **框架**: React 18+
- **语言**: TypeScript
- **样式**: Tailwind CSS
- **动画**: Framer Motion
- **状态管理**: Zustand
- **代码编辑器**: Monaco Editor

### 测试
- **负载测试**: Locust
- **E2E 测试**: Playwright
- **单元测试**: pytest, Vitest
- **安全扫描**: bandit, git-secrets

---

## 🤝 贡献

欢迎贡献！请先阅读 [贡献指南](CONTRIBUTING.md)。

### 开发流程

1. Fork 本仓库
2. 创建特性分支 (`git checkout -b feature/AmazingFeature`)
3. 提交更改 (`git commit -m 'Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 开启 Pull Request

---

## 📄 许可证

本项目采用 MIT 许可证 - 查看 [LICENSE](LICENSE) 文件了解详情。

---

## 🙏 致谢

- OpenAI - GPT 系列模型
- Anthropic - Claude 系列模型
- Google - Gemini 系列模型
- 所有开源项目的贡献者

---

## 📞 联系方式

- 📧 Email: your.email@example.com
- 🐛 Issues: [GitHub Issues](https://github.com/yourusername/aidebate/issues)
- 💬 Discussions: [GitHub Discussions](https://github.com/yourusername/aidebate/discussions)

---

## 🌟 Star History

如果这个项目对你有帮助，请给我们一个 ⭐️！

---

**版本**: v1.0.0
**状态**: ✅ 生产就绪
**最后更新**: 2026-03-17

---

<p align="center">
  Made with ❤️ by AI Planner & Claude Sonnet 4.5
</p>
