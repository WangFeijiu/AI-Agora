# 快速开始指南

## 🚀 5 分钟上手 Epic 2.1

### 步骤 1: 安装依赖

```bash
cd backend
pip install -r requirements.txt
```

### 步骤 2: 配置 API Keys

创建 `.env` 文件（不要提交到 Git）:

```bash
OPENAI_API_KEY=sk-your-openai-key
ANTHROPIC_API_KEY=sk-ant-your-anthropic-key
GOOGLE_API_KEY=your-google-key
```

### 步骤 3: 运行第一个示例

```python
# test_basic.py
import asyncio
import os
from backend.adapters import OpenAIAdapter, ModelConfig, ModelProvider
from backend.core import ConcurrentScheduler

async def main():
    # 从环境变量读取 API Key
    config = ModelConfig(
        model_id="gpt-4",
        provider=ModelProvider.OPENAI,
        api_key=os.getenv("OPENAI_API_KEY"),
        api_endpoint="https://api.openai.com/v1"
    )

    adapter = OpenAIAdapter(config)
    scheduler = ConcurrentScheduler()

    messages = [{"role": "user", "content": "Hello, AI!"}]

    async for event in scheduler.schedule_stream([adapter], messages):
        if event.get("chunk"):
            print(event["chunk"], end="", flush=True)

asyncio.run(main())
```

运行:
```bash
python test_basic.py
```

### 步骤 4: 测试并发调用

```python
# test_concurrent.py
import asyncio
import os
from backend.adapters import (
    OpenAIAdapter, AnthropicAdapter,
    ModelConfig, ModelProvider
)
from backend.core import ConcurrentScheduler

async def main():
    # 配置多个模型
    adapters = [
        OpenAIAdapter(ModelConfig(
            model_id="gpt-4",
            provider=ModelProvider.OPENAI,
            api_key=os.getenv("OPENAI_API_KEY"),
            api_endpoint="https://api.openai.com/v1"
        )),
        AnthropicAdapter(ModelConfig(
            model_id="claude-3-opus",
            provider=ModelProvider.ANTHROPIC,
            api_key=os.getenv("ANTHROPIC_API_KEY"),
            api_endpoint="https://api.anthropic.com/v1"
        ))
    ]

    scheduler = ConcurrentScheduler()
    messages = [{"role": "user", "content": "What is AI?"}]

    print("并发调用 2 个模型...\n")

    async for event in scheduler.schedule_stream(adapters, messages):
        model_id = event.get("model_id")
        chunk = event.get("chunk")

        if chunk:
            print(f"[{model_id}] {chunk}", end="", flush=True)

        if event.get("is_complete"):
            print(f"\n\n[{model_id}] 完成")

asyncio.run(main())
```

### 步骤 5: 测试动态扩容

```python
# test_scaling.py
import asyncio
import os
from backend.adapters import OpenAIAdapter, AnthropicAdapter, ModelConfig, ModelProvider
from backend.core import DynamicScaler

async def main():
    scaler = DynamicScaler()

    # 注册适配器
    scaler.register_adapter("gpt-4", OpenAIAdapter(ModelConfig(
        model_id="gpt-4",
        provider=ModelProvider.OPENAI,
        api_key=os.getenv("OPENAI_API_KEY"),
        api_endpoint="https://api.openai.com/v1"
    )))

    scaler.register_adapter("claude-3-opus", AnthropicAdapter(ModelConfig(
        model_id="claude-3-opus",
        provider=ModelProvider.ANTHROPIC,
        api_key=os.getenv("ANTHROPIC_API_KEY"),
        api_endpoint="https://api.anthropic.com/v1"
    )))

    # 创建会话（单模型）
    session = scaler.create_session(
        session_id="test-001",
        question="Explain AI",
        initial_models=["gpt-4"]
    )

    print(f"初始模型: {session.active_models}")

    # 模拟 gpt-4 输出
    scaler.update_model_output("test-001", "gpt-4", "AI is...")

    # 动态扩容
    print("\n动态添加 claude-3-opus...\n")

    async for event in scaler.expand_models("test-001", ["claude-3-opus"]):
        if event.get("event") == "expand:confirm":
            print(f"✅ 扩容成功: {event['added_models']}")
        elif event.get("chunk"):
            print(event["chunk"], end="", flush=True)

    print(f"\n\n最终模型: {scaler.get_active_models('test-001')}")

asyncio.run(main())
```

## 📖 更多示例

查看 `example_usage.py` 获取完整示例：
- 并发流式输出
- 动态扩容
- 超时处理
- 健康检查

## 🔧 故障排查

### 问题 1: ModuleNotFoundError

```bash
# 确保在正确的目录
cd "D:\AI project\AiDebate"

# 设置 PYTHONPATH
export PYTHONPATH="${PYTHONPATH}:$(pwd)"  # Linux/Mac
set PYTHONPATH=%PYTHONPATH%;%cd%          # Windows
```

### 问题 2: API Key 错误

```python
# 检查 API Key 是否正确加载
import os
print(os.getenv("OPENAI_API_KEY"))  # 应该输出你的 Key
```

### 问题 3: 超时错误

```python
# 增加超时时间
scheduler = ConcurrentScheduler(timeout=60)  # 60 秒
```

## 📚 下一步

1. 阅读 `README.md` 了解详细文档
2. 查看 `IMPLEMENTATION_SUMMARY.md` 了解架构设计
3. 运行 `example_usage.py` 中的所有示例
4. 集成到你的 FastAPI 应用中

## 💡 提示

- 所有 API Key 都应该从环境变量读取
- 不要将 API Key 硬编码在代码中
- 使用 `.gitignore` 忽略 `.env` 文件

## 🎯 验证安装

运行健康检查:

```python
import asyncio
from backend.adapters import OpenAIAdapter, ModelConfig, ModelProvider
import os

async def check():
    adapter = OpenAIAdapter(ModelConfig(
        model_id="gpt-4",
        provider=ModelProvider.OPENAI,
        api_key=os.getenv("OPENAI_API_KEY"),
        api_endpoint="https://api.openai.com/v1"
    ))

    status = await adapter.health_check()
    print(f"状态: {status['status']}")
    print(f"延迟: {status['latency']}ms")

asyncio.run(check())
```

如果输出 `状态: healthy`，说明安装成功！

---

**需要帮助?** 查看 `README.md` 或 `IMPLEMENTATION_SUMMARY.md`
