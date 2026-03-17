# Meta-Model 汇总引擎文档

## 概述

Meta-Model 汇总引擎负责收集所有模型的输出（包括首轮和辩论轮次），构建汇总 Prompt，调用 Meta-Model 生成结构化分析报告，并解析输出。

## 核心组件

### 1. SummaryAggregator（汇总输入聚合器）

**职责**：
- 收集所有模型的首轮输出
- 收集所有辩论轮次的输出
- 构建完整的输入上下文

**主要方法**：

```python
# 添加模型输出
aggregator.add_output(
    session_id="session-123",
    model_id="gpt-4",
    content="这是模型的回答...",
    token_count=150,
    round_number=0  # 0=首轮，1+=辩论轮次
)

# 设置原始问题
aggregator.set_question(session_id="session-123", question="什么是量子计算？")

# 聚合所有输出
aggregated = aggregator.aggregate(session_id="session-123")
```

**数据结构**：

```python
@dataclass
class AggregatedInput:
    session_id: str
    original_question: str
    first_round_outputs: List[ModelOutput]  # 首轮输出
    debate_rounds: List[List[ModelOutput]]  # 辩论轮次
    total_models: int
    total_rounds: int
    aggregated_at: float
    metadata: Dict[str, Any]
```

---

### 2. SummaryPromptInjector（汇总 Prompt 注入器）

**职责**：
- 注入汇总 Prompt 模板
- 要求模型输出结构化内容（共识点、冲突点、风险提示、推荐方案）
- 支持自定义 Prompt 模板

**主要方法**：

```python
# 创建注入器
injector = SummaryPromptInjector()

# 注入 Prompt
summary_prompt = injector.inject(aggregated_input)

# 创建适配器消息格式
messages = injector.create_messages(summary_prompt)
```

**Prompt 结构**：

默认 Prompt 要求 Meta-Model 输出以下四个部分：

1. **共识点（Consensus）**：所有模型都认同的观点
2. **冲突点（Conflicts）**：模型之间存在分歧的观点，必须用 `**[冲突]**` 标记
3. **风险提示（Risks）**：可能存在的风险、陷阱或需要注意的事项
4. **推荐方案（Recommendations）**：综合建议和行动方案

**自定义模板**：

```python
custom_template = """
你的自定义 Prompt 模板...
{original_question}
{model_list}
{first_round_outputs}
{debate_section}
"""

injector = SummaryPromptInjector(custom_template=custom_template)
```

---

### 3. StructuredParser（结构化输出解析器）

**职责**：
- 解析 Markdown 结构
- 提取四个部分：共识点、冲突点、风险提示、推荐方案
- 冲突点高亮标记
- 验证输出完整性

**主要方法**：

```python
# 创建解析器
parser = StructuredParser()

# 解析 Meta-Model 输出
structured_summary = parser.parse(
    session_id="session-123",
    content=meta_model_output
)

# 验证完整性
validation = parser.validate(structured_summary)

# 转换为字典
summary_dict = parser.to_dict(structured_summary)
```

**数据结构**：

```python
@dataclass
class StructuredSummary:
    session_id: str
    raw_content: str
    consensus: ParsedSection
    conflicts: ParsedSection
    risks: ParsedSection
    recommendations: ParsedSection
    is_complete: bool
    missing_sections: List[str]
    metadata: Dict[str, Any]

@dataclass
class ConflictPoint:
    description: str
    models_involved: List[str]
    analysis: str
    is_highlighted: bool
```

---

## 完整工作流程

### 阶段 1：收集输出

```python
from backend.summary import SummaryAggregator

aggregator = SummaryAggregator()

# 添加首轮输出（round_number=0）
aggregator.add_output(
    session_id="session-123",
    model_id="gpt-4",
    content="量子计算是...",
    token_count=200,
    round_number=0
)

aggregator.add_output(
    session_id="session-123",
    model_id="claude-3",
    content="量子计算利用...",
    token_count=180,
    round_number=0
)

# 添加辩论轮次输出（round_number=1）
aggregator.add_output(
    session_id="session-123",
    model_id="gpt-4",
    content="我认为 Claude 的观点...",
    token_count=150,
    round_number=1
)

# 设置原始问题
aggregator.set_question(session_id="session-123", question="什么是量子计算？")

# 聚合
aggregated = aggregator.aggregate(session_id="session-123")
```

---

### 阶段 2：构建汇总 Prompt

```python
from backend.summary import SummaryPromptInjector

injector = SummaryPromptInjector()

# 注入 Prompt
summary_prompt = injector.inject(aggregated)

# 创建消息格式
messages = injector.create_messages(summary_prompt)
# 输出: [{"role": "user", "content": "完整的汇总 Prompt..."}]
```

---

### 阶段 3：调用 Meta-Model

```python
from backend.adapters import OpenAIAdapter, ModelConfig, ModelProvider

# 配置 Meta-Model（通常使用最强的模型）
meta_config = ModelConfig(
    model_id="gpt-4",
    provider=ModelProvider.OPENAI,
    api_key="your-api-key",
    api_endpoint="https://api.openai.com/v1",
    temperature=0.3,  # 较低温度保证客观性
    max_tokens=4000
)

meta_adapter = OpenAIAdapter(meta_config)

# 流式生成汇总
full_content = ""
async for chunk in meta_adapter.stream_generate(messages):
    full_content += chunk.chunk
    # 可以实时推送到前端
    print(chunk.chunk, end="", flush=True)
```

---

### 阶段 4：解析输出

```python
from backend.summary import StructuredParser

parser = StructuredParser()

# 解析
structured_summary = parser.parse(
    session_id="session-123",
    content=full_content
)

# 访问各个部分
print("共识点：", structured_summary.consensus.items)
print("冲突点：", structured_summary.conflicts.items)
print("冲突详情：", structured_summary.conflicts.conflicts)
print("风险提示：", structured_summary.risks.items)
print("推荐方案：", structured_summary.recommendations.items)

# 验证
validation = parser.validate(structured_summary)
print("是否完整：", validation["is_complete"])
print("质量分数：", validation["quality_score"])
```

---

## 集成示例

### 与流式传输层集成

```python
from backend.streaming import SSEStream, StreamEvent, EventType
from backend.summary import SummaryAggregator, SummaryPromptInjector, StructuredParser

async def generate_summary_stream(session_id: str):
    """生成汇总流"""

    # 1. 聚合输入
    aggregator = SummaryAggregator()
    # ... 添加所有输出 ...
    aggregated = aggregator.aggregate(session_id)

    # 2. 构建 Prompt
    injector = SummaryPromptInjector()
    summary_prompt = injector.inject(aggregated)
    messages = injector.create_messages(summary_prompt)

    # 3. 调用 Meta-Model
    meta_adapter = get_meta_model_adapter()

    # 4. 流式输出
    sse_stream = SSEStream()
    full_content = ""

    async for chunk in meta_adapter.stream_generate(messages):
        full_content += chunk.chunk

        # 发送流式事件
        event = StreamEvent(
            type=EventType.MODEL_STREAM_CHUNK,
            session_id=session_id,
            model_id="meta-model",
            data={
                "chunk": chunk.chunk,
                "token_count": chunk.token_count,
                "is_complete": chunk.is_complete
            }
        )

        yield sse_stream.format_event(event)

    # 5. 解析输出
    parser = StructuredParser()
    structured_summary = parser.parse(session_id, full_content)

    # 6. 发送完成事件
    complete_event = StreamEvent(
        type=EventType.SUMMARY_COMPLETE,
        session_id=session_id,
        model_id="meta-model",
        data={
            "is_complete": structured_summary.is_complete,
            "summary": parser.to_dict(structured_summary)
        }
    )

    yield sse_stream.format_event(complete_event)
```

---

## 关键约束

### 1. 汇总必须结构化输出

- 不接受纯文本输出
- 必须包含四个部分：共识点、冲突点、风险提示、推荐方案
- 使用 Markdown 格式

### 2. 冲突点必须高亮标记

- 在 Prompt 中要求使用 `**[冲突]**` 标记
- 解析器会提取所有冲突标记
- 如果没有标记，解析器会尝试推断冲突点

### 3. 支持流式输出

- 所有组件都支持流式处理
- 可以实时推送到前端
- 最终解析完整内容

### 4. 验证输出完整性

- 检查是否包含所有必需章节
- 检查各章节是否有内容
- 计算质量分数（0-10）

---

## 错误处理

### 1. 输入不完整

```python
try:
    aggregated = aggregator.aggregate(session_id)
except ValueError as e:
    # 处理：会话不存在或没有输出
    print(f"聚合失败：{e}")
```

### 2. 输出解析失败

```python
try:
    structured_summary = parser.parse(session_id, content)
except ValueError as e:
    # 处理：内容为空
    print(f"解析失败：{e}")

# 检查完整性
if not structured_summary.is_complete:
    print(f"缺少章节：{structured_summary.missing_sections}")
```

### 3. 质量验证

```python
validation = parser.validate(structured_summary)

if not validation["is_valid"]:
    print(f"验证失败：{validation['issues']}")

if validation["warnings"]:
    print(f"警告：{validation['warnings']}")

if validation["quality_score"] < 7.0:
    print("质量分数过低，建议重新生成")
```

---

## 性能优化

### 1. 内存管理

```python
# 及时清理会话数据
aggregator.clear_session(session_id)
```

### 2. 并发处理

```python
# 汇总阶段不需要并发（只有一个 Meta-Model）
# 但可以与前端流式传输并发
```

### 3. 缓存策略

```python
# 可以缓存聚合结果，避免重复聚合
cached_aggregated = aggregator.aggregate(session_id)
```

---

## 测试建议

### 1. 单元测试

- 测试聚合器的输出收集
- 测试 Prompt 注入的格式正确性
- 测试解析器的各种输出格式

### 2. 集成测试

- 测试完整的汇总流程
- 测试与适配器的集成
- 测试流式输出

### 3. 质量测试

- 测试不同质量的 Meta-Model 输出
- 测试缺失章节的处理
- 测试冲突点提取的准确性

---

## 扩展性

### 1. 自定义 Prompt 模板

```python
# 支持完全自定义的 Prompt 模板
custom_template = """..."""
injector = SummaryPromptInjector(custom_template=custom_template)
```

### 2. 自定义解析规则

```python
# 可以继承 StructuredParser 并重写解析方法
class CustomParser(StructuredParser):
    def _extract_conflicts(self, content: str):
        # 自定义冲突提取逻辑
        pass
```

### 3. 多语言支持

```python
# Prompt 模板支持多语言
# 解析器支持多语言章节标题匹配
```

---

## 总结

Meta-Model 汇总引擎提供了完整的汇总功能，从输入收集到输出解析，支持流式传输和结构化输出。通过三个核心组件的协作，实现了高质量的多模型分析报告生成。
