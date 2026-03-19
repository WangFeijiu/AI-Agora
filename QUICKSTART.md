# 🚀 AI 决策与辩论协作系统 - 快速启动指南

> 5 分钟快速启动完整系统

---

## 📋 前置要求

### 必需
- Python 3.11+
- Node.js 18+
- Git

### 可选
- Docker（用于容器化部署）
- PostgreSQL（生产环境数据库）

---

## ⚡ 快速启动（5 分钟）

### 步骤 1: 克隆仓库

```bash
git clone <repository-url>
cd AI-Agora
```

### 步骤 2: 配置环境变量

创建 `.env` 文件：

```bash
# 复制示例配置
cp .env.example .env

# 编辑配置文件
nano .env
```

`.env` 文件内容：

```bash
# ========== 加密密钥 ==========
# 用于加密 API Keys（必需）
MASTER_KEY=your-secure-master-key-here-min-32-chars

# ========== 模型 API Keys ==========
# OpenAI
OPENAI_API_KEY=sk-...

# Anthropic
ANTHROPIC_API_KEY=sk-ant-...

# Google
GOOGLE_API_KEY=AIza...

# ========== 服务器配置 ==========
HOST=0.0.0.0
PORT=8000
FRONTEND_PORT=3000

# ========== 数据库（可选）==========
# 默认使用 JSON 文件存储，生产环境建议使用数据库
# DATABASE_URL=postgresql://user:password@localhost:5432/aidebate

# ========== 日志级别 ==========
LOG_LEVEL=INFO
```

### 步骤 3: 安装后端依赖

```bash
cd backend
pip install -r requirements.txt
```

### 步骤 4: 安装前端依赖

```bash
cd ../frontend
npm install
```

### 步骤 5: 启动后端服务

```bash
cd ../backend
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

后端服务将在 `http://localhost:8000` 启动

### 步骤 6: 启动前端服务

打开新终端：

```bash
cd frontend
npm run dev
```

前端服务将在 `http://localhost:3000` 启动

---

## 🎯 验证安装

### 1. 检查后端健康状态

```bash
curl http://localhost:8000/health
```

预期输出：
```json
{
  "status": "healthy",
  "version": "1.0.0"
}
```

### 2. 检查模型连接

```bash
curl http://localhost:8000/api/models/health
```

预期输出：
```json
{
  "gpt-4": "healthy",
  "claude-3": "healthy",
  "gemini-pro": "healthy"
}
```

### 3. 访问前端界面

打开浏览器访问：`http://localhost:3000`

---

## 🧪 运行测试

### 后端单元测试

```bash
cd backend
pytest
```

### 前端单元测试

```bash
cd frontend
npm test
```

### 并发压力测试

```bash
cd tests/load
pip install -r requirements.txt
python run_tests.py --all
```

### 端到端测试

```bash
cd tests/e2e
npm install
npx playwright install
npm test
```

### 安全审计

```bash
cd tests/security
pip install -r requirements.txt
python run_tests.py
```

---

## 📚 使用示例

### 示例 1: 单模型查询

```bash
curl -X POST http://localhost:8000/api/session \
  -H "Content-Type: application/json" \
  -d '{
    "question": "什么是量子计算？",
    "modelIds": ["gpt-4"],
    "mode": "single"
  }'
```

### 示例 2: 多模型并发

```bash
curl -X POST http://localhost:8000/api/session \
  -H "Content-Type: application/json" \
  -d '{
    "question": "什么是量子计算？",
    "modelIds": ["gpt-4", "claude-3", "gemini-pro"],
    "mode": "multi"
  }'
```

### 示例 3: 触发辩论

```bash
curl -X POST http://localhost:8000/api/session/{sessionId}/debate \
  -H "Content-Type: application/json" \
  -d '{
    "mode": "concurrent"
  }'
```

---

## 🔧 常见问题

### Q1: 后端启动失败，提示 "MASTER_KEY not found"

**解决方案**: 确保 `.env` 文件中配置了 `MASTER_KEY`

```bash
# 生成一个安全的密钥
python -c "import secrets; print(secrets.token_urlsafe(32))"
```

### Q2: 前端无法连接后端

**解决方案**: 检查后端是否正常运行，并确认端口配置

```bash
# 检查后端进程
lsof -i :8000

# 检查防火墙
sudo ufw status
```

### Q3: 模型 API 调用失败

**解决方案**: 验证 API Key 是否正确

```bash
# 测试 OpenAI API
curl https://api.openai.com/v1/models \
  -H "Authorization: Bearer $OPENAI_API_KEY"
```

### Q4: SSE 连接不稳定

**解决方案**: 系统会自动降级到 WebSocket，检查浏览器控制台

### Q5: 内存占用过高

**解决方案**: 运行内存分析工具

```bash
cd tests/load
python memory_profiler.py --all
```

---

## 🐳 Docker 部署（推荐生产环境）

### 构建镜像

```bash
# 后端
docker build -t aidebate-backend ./backend

# 前端
docker build -t aidebate-frontend ./frontend
```

### 使用 Docker Compose

```bash
docker-compose up -d
```

`docker-compose.yml`:

```yaml
version: '3.8'

services:
  backend:
    image: aidebate-backend
    ports:
      - "8000:8000"
    environment:
      - MASTER_KEY=${MASTER_KEY}
      - OPENAI_API_KEY=${OPENAI_API_KEY}
      - ANTHROPIC_API_KEY=${ANTHROPIC_API_KEY}
      - GOOGLE_API_KEY=${GOOGLE_API_KEY}
    volumes:
      - ./data:/app/data

  frontend:
    image: aidebate-frontend
    ports:
      - "3000:3000"
    depends_on:
      - backend
    environment:
      - VITE_API_URL=http://backend:8000
```

---

## 📖 进一步阅读

- [完整文档](./PROJECT_100_PERCENT_COMPLETE.md)
- [系统架构](./claude.md)
- [API 文档](./contracts/api/API.contract.yaml)
- [前端组件](./frontend/README.md)
- [后端模块](./backend/README.md)
- [测试指南](./tests/README.md)
- [安全审计](./tests/security/security_audit.md)

---

## 🆘 获取帮助

- **文档**: 查看 `PROJECT_100_PERCENT_COMPLETE.md`
- **问题**: 提交 GitHub Issue
- **讨论**: 加入社区讨论

---

## 🎉 开始使用

现在您已经完成了系统的安装和配置！

访问 `http://localhost:3000` 开始体验多模型辩论与决策系统。

**祝您使用愉快！** 🚀
