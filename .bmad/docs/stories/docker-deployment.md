---
id: story-docker-deployment
title: Docker Containerization
type: feature
priority: P1
status: backlog
owner: devops-engineer
---

# Story: Docker Containerization

## 背景

当前开发环境依赖手动启动前后端服务（`uvicorn main:app` + `npm run dev`）。
需要容器化以便团队开发环境一致性和后续部署。

## 目标

为 AI Agora 创建完整的 Docker 化方案，支持一键启动全栈应用。

## 验收标准

### AC1: 后端容器化
- `backend/Dockerfile` 使用 Python 3.11 slim 基础镜像
- 安装 Poetry 或 pip 依赖
- 暴露 8000 端口
- 健康检查端点 `/api/health`
- 镜像大小 < 500MB

### AC2: 前端容器化
- `frontend/Dockerfile` 多阶段构建（Node 构建 + Nginx 托管）
- Nginx 配置支持 SPA 路由回退（`try_files $uri /index.html`）
- 暴露 80 端口
- 镜像大小 < 50MB

### AC3: Docker Compose 编排
- `docker-compose.yml` 定义 frontend + backend + (可选 PostgreSQL)
- 环境变量从 `.env` 注入
- 支持热重载开发模式（volume 挂载）
- 支持生产模式（构建后静态文件）

### AC4: 一键启动验证
- `docker-compose up --build` 成功启动
- 前端 `http://localhost` 可访问
- 后端 `http://localhost/api/health` 返回 200
- 7 个模型健康检查全部通过

## 技术方案

### 后端 Dockerfile
```dockerfile
FROM python:3.11-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
EXPOSE 8000
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
```

### 前端 Dockerfile
```dockerfile
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json .
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:alpine
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
```

### docker-compose.yml
```yaml
version: '3.8'
services:
  backend:
    build: ./backend
    ports:
      - "8000:8000"
    env_file: .env
    volumes:
      - ./backend:/app  # 开发热重载
  frontend:
    build: ./frontend
    ports:
      - "80:80"
    depends_on:
      - backend
```

## 文件规划

```
├── backend/Dockerfile
├── frontend/Dockerfile
├── frontend/nginx.conf
├── docker-compose.yml
├── docker-compose.prod.yml
└── .dockerignore
```

## 预估工作量

- 后端 Dockerfile: 1h
- 前端 Dockerfile + Nginx: 2h
- Docker Compose: 1h
- 测试验证: 2h
- **总计: ~6h**
