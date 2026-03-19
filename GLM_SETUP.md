# GLM-4 配置指南

## ✅ 已完成的工作

1. **后端支持**
   - ✅ 创建了 GLM 适配器 (`backend/adapters/glm_adapter.py`)
   - ✅ 在 `backend/main.py` 中注册 GLM-4 模型
   - ✅ 添加了 GLM API 端点配置

2. **前端配置**
   - ✅ 默认模型已改为 `glm-4`

3. **环境变量**
   - ✅ 在 `.env` 文件中添加了 `GLM_API_KEY` 配置项

## 📝 配置步骤

### 1. 获取 GLM API Key

访问智谱 AI 开放平台：
- 网址：https://open.bigmodel.cn/usercenter/apikeys
- 登录后创建新的 API Key
- 复制你的 API Key（格式类似：`xxxxxxxxxxxxxxxx.xxxxxxxx`）

### 2. 配置 API Key

编辑项目根目录的 `.env` 文件，找到第 14 行：

```bash
# 智谱AI GLM (https://open.bigmodel.cn/usercenter/apikeys)
GLM_API_KEY=your-glm-api-key-here
```

替换为你的真实 API Key：

```bash
GLM_API_KEY=你的真实key.xxxxxxxx
```

### 3. 重启后端服务

后端会自动检测到新的 API Key。如果没有自动重载，手动重启：

```bash
# 停止当前后端（Ctrl+C 或 kill 进程）
# 然后重新启动
uvicorn backend.main:app --reload --port 8000
```

### 4. 验证配置

访问 http://localhost:8000/api/models

应该能看到：

```json
{
  "models": [
    ...
    {
      "id": "glm-4",
      "name": "GLM-4",
      "provider": "智谱AI",
      "available": true
    }
  ]
}
```

### 5. 使用 GLM-4

刷新前端页面 http://localhost:3001，输入问题后点击"提问"，系统将默认使用 GLM-4 模型。

## 🎯 支持的模型

当前系统支持以下模型：

| 模型 ID | 模型名称 | 提供商 | 配置变量 |
|---------|---------|--------|----------|
| gpt-4 | GPT-4 | OpenAI | OPENAI_API_KEY |
| claude-3-opus | Claude 3 Opus | Anthropic | ANTHROPIC_API_KEY |
| gemini-pro | Gemini Pro | Google | GOOGLE_API_KEY |
| **glm-4** | **GLM-4** | **智谱AI** | **GLM_API_KEY** |

## 📌 注意事项

1. GLM API 端点：`https://open.bigmodel.cn/api/paas/v4`
2. 支持流式输出
3. 默认参数：
   - temperature: 0.7
   - max_tokens: 2000
   - timeout: 30秒

## 🔧 故障排查

如果 GLM-4 没有出现在模型列表中：

1. 检查 `.env` 文件中的 `GLM_API_KEY` 是否正确配置
2. 确认后端服务已重启
3. 查看后端日志，应该显示"已注册 GLM-4"
4. 测试 API Key 是否有效：访问 http://localhost:8000/api/health

---

配置完成后，系统将默认使用 GLM-4 模型进行对话！
