# AI-Agora 🎭

> 多模型智能体协作平台 — 让 GPT-4、Claude、GLM、Kimi 等大模型同台辩论，形成集体智慧

[![License](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![Python](https://img.shields.io/badge/python-3.9+-blue.svg)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.104+-green.svg)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-18+-61dafb.svg)](https://reactjs.org/)

---

## 📖 项目简介

AI-Agora 是一个创新的多模型协作平台，让多个大语言模型同时回答问题，然后进行辩论与交叉审视，最后由 Meta-Model 汇总观点给出决策建议。

**核心理念**：不是让一个模型更聪明，而是让多个模型形成可治理的集体智慧。

---

## ✨ 核心特性

### 🎯 三大辩论模式

#### 1. 多模型竞争辩论 (Tab 1)
- 多个模型同时回答问题
- 支持顺序/并发两种辩论模式
- 三种策略：自由辩论、批判审查、保守辩护
- Meta-Model 汇总分析

#### 2. 圆桌会谈 (Tab 2)
- 单模型扮演多角色讨论
- 10 个预设专家角色（经济学家、工程师、律师、哲学家等）
- 支持多模型多角色协作

#### 3. 多阵营辩论赛 (Tab 3) ⚔️
- 将模型分配到不同阵营（支持/反对/中立）
- 同阵营并发，跨阵营轮流交锋
- Meta 裁判评分与综合建议

### 🤖 支持的模型

- **OpenAI**: GPT-4, GPT-5.4
- **Anthropic**: Claude Opus 4.6, Claude Sonnet 4.6
- **智谱AI**: GLM-4-Flash
- **MiniMax**: M2.5-highspeed
- **Kimi**: K2-Thinking (Anthropic 兼容 API)
- **Google**: Gemini 3 Flash

### 🚀 高级功能

- ✅ 实时流式输出（SSE）
- ✅ 成本追踪与分析
- ✅ 批量处理（CSV 上传）
- ✅ 会话历史管理
- ✅ 动态模型扩容
- ✅ 提示词模板管理
- ✅ 健康监控与故障转移
- ✅ Prompt 注入防御（18 种攻击场景）

---

## 🚀 快速开始

### 环境要求

- Python 3.9+
- Node.js 16+
- PostgreSQL (可选，不配置则使用内存存储)

### 安装步骤

```bash
# 1. 克隆仓库
git clone https://github.com/WangFeijiu/AI-Agora.git
cd AI-Agora

# 2. 配置环境变量
cp .env.example .env
# 编辑 .env，添加各模型的 API Keys

# 3. 安装后端依赖
pip install -r backend/requirements.txt

# 4. 安装前端依赖
cd frontend
npm install

# 5. 启动后端（终端 1）
cd ../backend
uvicorn main:app --reload --host 0.0.0.0 --port 8000

# 6. 启动前端（终端 2）
cd ../frontend
npm run dev
```

访问 `http://localhost:5173` 即可使用。

### 环境变量配置

在 `.env` 文件中配置以下 API Keys：

```bash
# OpenAI
OPENAI_API_KEY=sk-...

# Anthropic Claude
ANTHROPIC_API_KEY=sk-ant-...

# 智谱 GLM
GLM_API_KEY=...

# MiniMax
MINIMAX_API_KEY=...

# Kimi (使用 Anthropic 兼容 API)
KIMI_API_KEY=...

# 数据库（可选，不配置则使用内存存储）
DATABASE_URL=postgresql://user:password@localhost:5432/aidebate

# 安全密钥（用于加密 API Keys）
MASTER_KEY=your-32-character-secret-key
```

---

## 💡 使用示例

### 示例 1: 多模型辩论

1. 选择 Tab 1 "多模型辩论"
2. 选择 2+ 个模型（如 GPT-4 + Claude）
3. 输入问题："人工智能会取代人类工作吗？"
4. 点击"开始提问"查看各模型回答
5. 点击"开始辩论"观看模型互相反驳
6. 点击"生成决策建议"查看 Meta 汇总

### 示例 2: 圆桌会谈

1. 选择 Tab 2 "圆桌会谈"
2. 选择 1 个模型
3. 分配多个角色（经济学家、工程师、律师）
4. 输入问题："如何评估一个创业项目？"
5. 观看各角色从不同视角分析

### 示例 3: 多阵营辩论

1. 选择 Tab 3 "辩论赛"
2. 选择 3+ 个模型
3. 分配阵营（支持方、反对方、中立方）
4. 输入辩题："远程办公是否应该成为常态？"
5. 观看各阵营交锋
6. 查看裁判评分

---

## 🏗️ 技术架构

### 后端技术栈
- **框架**: FastAPI + Uvicorn
- **异步**: asyncio + httpx
- **数据库**: PostgreSQL / 内存存储
- **安全**: Fernet 加密 + Prompt 注入防御

### 前端技术栈
- **框架**: React 18 + TypeScript
- **样式**: Tailwind CSS
- **动画**: Framer Motion
- **构建**: Vite

### 系统架构

```
┌─────────────────────────────────────────────────────────┐
│                      前端界面                            │
│  React + TypeScript + Tailwind CSS + Framer Motion     │
└─────────────────────────────────────────────────────────┘
                          ↕ SSE
┌─────────────────────────────────────────────────────────┐
│                      后端引擎                            │
│         Python + FastAPI + asyncio + httpx              │
├─────────────────────────────────────────────────────────┤
│  模型调度器 │ 流式传输 │ 辩论编排 │ Meta-Model 汇总    │
└─────────────────────────────────────────────────────────┘
                          ↕ API
┌─────────────────────────────────────────────────────────┐
│                   大语言模型                             │
│     OpenAI │ Anthropic │ GLM │ Kimi │ MiniMax          │
└─────────────────────────────────────────────────────────┘
```

---

## 🔌 API 文档

### 核心端点

| 方法 | 端点 | 功能 |
|------|------|------|
| POST | `/api/session` | 创建会话 |
| GET | `/api/session/{id}/stream` | 流式获取模型输出 |
| GET | `/api/session/{id}/debate` | 启动多模型辩论 |
| POST | `/api/session/{id}/round-table` | 启动圆桌会谈 |
| POST | `/api/session/{id}/faction-debate` | 启动多阵营辩论 |
| POST | `/api/session/{id}/summary` | 生成汇总报告 |
| GET | `/api/health` | 健康检查 |

完整 API 文档：启动后端后访问 `http://localhost:8000/docs`

---

## 💰 成本模型

### 默认定价（USD per 1M tokens）

| 模型 | 输入价格 | 输出价格 |
|------|---------|---------|
| GPT-4 | $30 | $60 |
| Claude Opus 4.6 | $15 | $75 |
| GLM-4-Flash | $0.1 | $0.1 |
| MiniMax M2.5 | $0.1 | $0.1 |
| Kimi K2 | $2.0 | $10.0 |

系统自动追踪每次会话的 Token 使用量和成本。

---

## 🛡️ 安全特性

- ✅ **API Key 加密存储**（Fernet 加密）
- ✅ **Prompt 注入防御**（18 种攻击场景检测）
- ✅ **输入长度限制**
- ✅ **内容审查**
- ✅ **超时保护**

---

## 📁 项目结构

```
AI-Agora/
├── backend/                 # 后端服务
│   ├── adapters/           # 模型适配器
│   ├── services/           # 业务逻辑
│   ├── routers/            # API 路由
│   ├── debate/             # 辩论引擎
│   ├── repositories/       # 数据持久化
│   └── main.py             # 应用入口
├── frontend/                # 前端应用
│   ├── src/
│   │   ├── components/     # React 组件
│   │   ├── hooks/          # 自定义 Hooks
│   │   └── types/          # TypeScript 类型
│   └── package.json
├── .env.example            # 环境变量模板
└── README.md
```

---

## 📊 项目统计

| 指标       | 数值   |
| ---------- | ------ |
| 总代码行数 | 48,914+ |
| 后端文件   | 75     |
| 前端组件   | 33     |
| 支持模型   | 10+    |
| 完成度     | 100%   |

---

## 🧪 测试

### 运行测试

```bash
# 后端单元测试
cd backend && pytest

# 前端单元测试
cd frontend && npm test

# 端到端测试
cd tests/e2e && npm test
```

### 测试覆盖

- ✅ 并发压力测试（10 模型 × 1000 请求）
- ✅ 端到端测试（12 个测试用例）
- ✅ API Key 泄露检测
- ✅ Prompt 注入防御（18 种攻击场景）

---

## 🤝 贡献指南

欢迎贡献代码、报告问题或提出建议！

1. Fork 本仓库
2. 创建特性分支 (`git checkout -b feature/AmazingFeature`)
3. 提交更改 (`git commit -m 'Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 开启 Pull Request

---

## 📄 开源协议

本项目采用 MIT 协议 - 详见 [LICENSE](LICENSE) 文件

---

## 🙏 致谢

感谢以下开源项目：

- [FastAPI](https://fastapi.tiangolo.com/)
- [React](https://reactjs.org/)
- [Tailwind CSS](https://tailwindcss.com/)
- [Framer Motion](https://www.framer.com/motion/)

---

## 📧 联系方式

- 项目主页: [https://github.com/WangFeijiu/AI-Agora](https://github.com/WangFeijiu/AI-Agora)
- 问题反馈: [Issues](https://github.com/WangFeijiu/AI-Agora/issues)

---

**版本**: v1.0.0  
**状态**: ✅ 生产就绪  
**最后更新**: 2024-05-19

---

⭐ 如果这个项目对你有帮助，请给个 Star！
