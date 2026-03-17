# Meta-Model 汇总引擎

## 概述

Meta-Model 汇总引擎是 AI 决策与辩论协作系统的核心组件之一，负责收集所有模型的输出（包括首轮和辩论轮次），构建汇总 Prompt，调用 Meta-Model 生成结构化分析报告，并解析输出。

## 目录结构

```
backend/summary/
├── __init__.py              # 模块导出
├── aggregator.py            # 汇总输入聚合器
├── prompt_injector.py       # 汇总 Prompt 注入器
├── parser.py                # 结构化输出解析器
├── SUMMARY.md               # 详细文档
├── example_usage.py         # 使用示例
├── manual_test.py           # 手动测试
└── test_summary.py          # 单元测试（需要 pytest）
```

## 核心组件

### 1. SummaryAggregator（汇总输入聚合器）

收集所有模型的输出并构建完整的汇总输入上下文。

**主要功能**：
- 收集所有模型的首轮输出
- 收集所有辩论轮次的输出
- 构建完整的输入上下文
- 提供统计信息

**使用示例**：

```python
from backend.summary import SummaryAggregator

aggregator = SummaryAggregator()

# 设置原始问题
aggregator.set_question(session_id="session-123", question="什么是量子计算？")

# 添加首轮输出
aggregator.add_output(
    session_id="session-123",
    model_id="gpt-4",
    content="量子计算是...",
    token_count=200,
    round_number=0  # 0 表示首轮
)

# 添加辩论轮次输出
aggregator.add_output(
    session_id="session-123",
    model_id="gpt-4",
    content="我认为...",
    token_count=150,
    round_number=1  # 1+ 表示辩论轮次
)

# 聚合所有输出
aggregated = aggregator.aggregate(session_id="session-123")
```

### 2. SummaryPromptInjector（汇总 Prompt 注入器）

构建 Meta-Model 的汇总 Prompt，要求输出结构化的分析报告。

**主要功能**：
- 注入汇总 Prompt 模板
- 要求模型输出结构化内容（共识点、冲突点、风险提示、推荐方案）
- 支持自定义 Prompt 模板

**使用示例**：

```python
from backend.summary import SummaryPromptInjector

injector = SummaryPromptInjector()

# 注入 Prompt
summary_prompt = injector.inject(aggregated)

# 创建适配器消息格式
messages = injector.create_messages(summary_prompt)
# 输出: [{"role": "user", "content": "完整的汇总 Prompt..."}]
```

**输出结构要求**：

Meta-Model 必须输出以下四个部分：

1. **共识点（Consensus）**：所有模型都认同的观点
2. **冲突点（Conflicts）**：模型之间存在分歧的观点，必须用 `**[冲突]**` 标记
3. **风险提示（Risks）**：可能存在的风险、陷阱或需要注意的事项
4. **推荐方案（Recommendations）**：综合建议和行动方案

### 3. StructuredParser（结构化输出解析器）

解析 Meta-Model 的 Markdown 输出，提取结构化信息。

**主要功能**：
- 解析 Markdown 结构
- 提取四个部分：共识点、冲突点、风险提示、推荐方案
- 冲突点高亮标记
- 验证输出完整性
- 计算质量分数

**使用示例**：

```python
from backend.summary import StructuredParser

parser = StructuredParser()

# 解析 Meta-Model 输出
structured_summary = parser.parse(
    session_id="session-123",
    content=meta_model_output
)

# 访问各个部分
print("共识点：", structured_summary.consensus.items)
print("冲突点：", structured_summary.conflicts.conflicts)
print("风险提示：", structured_summary.risks.items)
print("推荐方案：", structured_summary.recommendations.items)

# 验证完整性
validation = parser.validate(structured_summary)
print("是否完整：", validation["is_complete"])
print("质量分数：", validation["quality_score"])

# 转换为字典
summary_dict = parser.to_dict(structured_summary)
```

## 完整工作流程

```python
from backend.summary import (
    SummaryAggregator,
    SummaryPromptInjector,
    StructuredParser
)
from backend.adapters import OpenAIAdapter, ModelConfig, ModelProvider

# 1. 收集输出
aggregator = SummaryAggregator()
aggregator.set_question(session_id, question)
# ... 添加所有模型输出 ...
aggregated = aggregator.aggregate(session_id)

# 2. 构建 Prompt
injector = SummaryPromptInjector()
summary_prompt = injector.inject(aggregated)
messages = injector.create_messages(summary_prompt)

# 3. 调用 Meta-Model
meta_config = ModelConfig(
    model_id="gpt-4",
    provider=ModelProvider.OPENAI,
    api_key="your-api-key",
    api_endpoint="https://api.openai.com/v1",
    temperature=0.3,
    max_tokens=4000
)
meta_adapter = OpenAIAdapter(meta_config)

full_content = ""
async for chunk in meta_adapter.stream_generate(messages):
    full_content += chunk.chunk

# 4. 解析输出
parser = StructuredParser()
structured_summary = parser.parse(session_id, full_content)

# 5. 验证和使用
validation = parser.validate(structured_summary)
if validation["is_valid"]:
    summary_dict = parser.to_dict(structured_summary)
    # 发送到前端或存储
```

## 关键约束

1. **汇总必须结构化输出**
   - 不接受纯文本输出
   - 必须包含四个部分：共识点、冲突点、风险提示、推荐方案
   - 使用 Markdown 格式

2. **冲突点必须高亮标记**
   - 在 Prompt 中要求使用 `**[冲突]**` 标记
   - 解析器会提取所有冲突标记
   - 如果没有标记，解析器会尝试推断冲突点

3. **支持流式输出**
   - 所有组件都支持流式处理
   - 可以实时推送到前端
   - 最终解析完整内容

4. **验证输出完整性**
   - 检查是否包含所有必需章节
   - 检查各章节是否有内容
   - 计算质量分数（0-10）

## 运行示例

```bash
# 运行使用示例
python backend/summary/example_usage.py

# 运行手动测试
python backend/summary/manual_test.py

# 运行单元测试（需要安装 pytest）
pytest backend/summary/test_summary.py -v
```

## API 参考

### SummaryAggregator

```python
class SummaryAggregator:
    def add_output(session_id, model_id, content, token_count, round_number=0, timestamp=None, metadata=None)
    def set_question(session_id, question)
    def get_question(session_id) -> Optional[str]
    def aggregate(session_id) -> AggregatedInput
    def get_round_outputs(session_id, round_number) -> List[ModelOutput]
    def get_model_outputs(session_id, model_id) -> List[ModelOutput]
    def get_statistics(session_id) -> Dict[str, Any]
    def clear_session(session_id)
    def has_session(session_id) -> bool
```

### SummaryPromptInjector

```python
class SummaryPromptInjector:
    def __init__(custom_template: Optional[str] = None)
    def inject(aggregated_input: AggregatedInput) -> SummaryPrompt
    def create_messages(summary_prompt: SummaryPrompt) -> List[Dict[str, str]]
    def set_template(template: str)
    def get_template() -> str
```

### StructuredParser

```python
class StructuredParser:
    def parse(session_id: str, content: str) -> StructuredSummary
    def validate(summary: StructuredSummary) -> Dict[str, Any]
    def to_dict(summary: StructuredSummary) -> Dict[str, Any]
```

## 数据结构

### AggregatedInput

```python
@dataclass
class AggregatedInput:
    session_id: str
    original_question: str
    first_round_outputs: List[ModelOutput]
    debate_rounds: List[List[ModelOutput]]
    total_models: int
    total_rounds: int
    aggregated_at: float
    metadata: Dict[str, Any]
```

### StructuredSummary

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
```

### ConflictPoint

```python
@dataclass
class ConflictPoint:
    description: str
    models_involved: List[str]
    analysis: str
    is_highlighted: bool
```

## 错误处理

```python
# 聚合错误
try:
    aggregated = aggregator.aggregate(session_id)
except ValueError as e:
    # 处理：会话不存在或没有输出
    print(f"聚合失败：{e}")

# 解析错误
try:
    structured = parser.parse(session_id, content)
except ValueError as e:
    # 处理：内容为空
    print(f"解析失败：{e}")

# 验证错误
validation = parser.validate(structured)
if not validation["is_valid"]:
    print(f"验证失败：{validation['issues']}")
```

## 性能优化

1. **内存管理**：及时清理会话数据
   ```python
   aggregator.clear_session(session_id)
   ```

2. **缓存策略**：缓存聚合结果，避免重复聚合
   ```python
   cached_aggregated = aggregator.aggregate(session_id)
   ```

3. **流式处理**：支持流式输出，减少内存占用

## 扩展性

1. **自定义 Prompt 模板**
   ```python
   custom_template = """..."""
   injector = SummaryPromptInjector(custom_template=custom_template)
   ```

2. **自定义解析规则**
   ```python
   class CustomParser(StructuredParser):
       def _extract_conflicts(self, content: str):
           # 自定义冲突提取逻辑
           pass
   ```

3. **多语言支持**：Prompt 模板和解析器支持多语言

## 依赖项

- Python 3.11+
- 无额外依赖（使用标准库）
- 可选：pytest（用于单元测试）

## 测试覆盖

- 单元测试：所有核心功能
- 集成测试：完整工作流程
- 手动测试：快速验证

## 贡献指南

1. 所有修改必须通过测试
2. 保持代码风格一致
3. 更新文档和示例
4. 添加必要的测试用例

## 许可证

与主项目相同

## 联系方式

如有问题或建议，请联系项目维护者。

---

**最后更新**: 2026-03-16
**版本**: 1.0
**状态**: 已完成并测试通过
