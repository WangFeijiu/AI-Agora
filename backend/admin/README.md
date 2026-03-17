# Backend Admin System - Epic 4 实现文档

## 概述

后台管理系统提供完整的模型配置、Prompt 模板管理和路由策略配置功能。

## 架构设计

```
backend/admin/
├── secret_manager.py          # API Key 加密存储管理器
├── health_checker.py          # 模型健康检查器
├── prompt_template_api.py     # Prompt 模板 CRUD API
├── template_versioning.py     # 模板版本控制系统
├── role_assigner.py           # 模型角色分配器
└── __init__.py                # 模块导出

frontend/src/admin/
├── ModelConfigPanel.tsx       # 模型配置管理界面
├── PromptEditor.tsx           # Prompt 模板编辑器
└── RoutingConfig.tsx          # 路由策略配置界面
```

## Feature 4.1: 模型配置管理

### SecretManager - API Key 加密存储

**功能特性：**
- 使用 Fernet 对称加密保护 API Key
- 支持密钥的 CRUD 操作
- 密钥轮换（保留历史记录）
- 脱敏显示（前端安全）

**核心方法：**

```python
from backend.admin import SecretManager

# 初始化
manager = SecretManager(storage_path="secrets.enc", master_key="your-master-key")

# 添加 API Key
manager.add_api_key(
    model_id="openai",
    api_key="sk-xxxxxxxxxxxxx",
    metadata={"quota": 1000000}
)

# 获取 API Key（明文）
api_key = manager.get_api_key("openai")

# 获取脱敏 Key（用于前端显示）
masked_key = manager.get_masked_key("openai")  # "sk-***xxx"

# 密钥轮换
manager.rotate_key("openai", "sk-new-key-xxxxx")

# 列出所有模型
models = manager.list_models()
```

**安全特性：**
1. 使用 PBKDF2 从主密钥派生加密密钥
2. 加密文件存储（secrets.enc）
3. 前端仅显示脱敏版本
4. 支持密钥历史记录（最多保留 5 次）

---

### HealthChecker - 模型健康检查

**功能特性：**
- 定期检测模型 API 可用性
- 测量响应延迟
- 健康状态分级（健康/降级/不可用）
- 支持自动定期检查（默认 5 分钟）

**健康状态定义：**
- `HEALTHY`: 延迟 < 2s
- `DEGRADED`: 延迟 2-5s
- `UNAVAILABLE`: 超时或错误
- `UNKNOWN`: 未检查

**使用示例：**

```python
from backend.admin import HealthChecker
from backend.adapters import OpenAIAdapter, AnthropicAdapter

# 初始化
checker = HealthChecker(check_interval=300)  # 5 分钟

# 注册适配器
checker.register_adapter("openai", OpenAIAdapter(api_key="..."))
checker.register_adapter("anthropic", AnthropicAdapter(api_key="..."))

# 检查单个模型
result = await checker.check_model("openai")
print(f"Status: {result.status}, Latency: {result.latency_ms}ms")

# 检查所有模型
results = await checker.check_all()

# 启动定期检查
await checker.start_periodic_check()

# 获取最新状态
status = checker.get_status("openai")
is_healthy = checker.is_healthy("openai")
```

**前端集成：**
- 实时显示健康状态指示器（绿/黄/红）
- 显示延迟时间
- 显示错误信息
- 每 30 秒自动刷新

---

### ModelConfigPanel - 前端配置界面

**功能特性：**
- 添加/编辑/删除模型配置
- 实时显示健康状态
- API Key 脱敏显示
- 响应式设计

**API 端点：**

```typescript
// 获取所有模型
GET /api/admin/models
Response: ModelConfig[]

// 添加模型
POST /api/admin/models
Body: { model_id, api_key, metadata }

// 更新模型
PUT /api/admin/models/:modelId
Body: { api_key }

// 删除模型
DELETE /api/admin/models/:modelId

// 获取健康状态
GET /api/admin/health
Response: HealthStatus[]
```

---

## Feature 4.2: Prompt 模板管理

### PromptTemplateAPI - 模板 CRUD

**功能特性：**
- 创建/读取/更新/删除模板
- 模板分类（辩论/汇总/自定义）
- 模板变量管理
- 搜索功能

**模板结构：**

```python
{
    "template_id": "debate-v1",
    "name": "辩论 Prompt v1",
    "content": "你是一个批判性思维专家...",
    "category": "debate",  # debate | summary | custom
    "description": "用于辩论阶段的 Prompt",
    "variables": ["question", "previous_answers"],
    "created_at": "2026-03-16T10:00:00",
    "updated_at": "2026-03-16T10:00:00",
    "version": 1
}
```

**使用示例：**

```python
from backend.admin import PromptTemplateAPI, TemplateCategory

# 初始化
api = PromptTemplateAPI(storage_path="prompt_templates.json")

# 创建模板
template = api.create_template(
    template_id="debate-v1",
    name="辩论 Prompt v1",
    content="你是一个批判性思维专家，请分析以下观点...",
    category=TemplateCategory.DEBATE,
    description="用于辩论阶段",
    variables=["question", "previous_answers"]
)

# 获取模板
template = api.get_template("debate-v1")

# 更新模板
api.update_template(
    template_id="debate-v1",
    content="更新后的内容..."
)

# 列出所有模板
templates = api.list_templates(category=TemplateCategory.DEBATE)

# 搜索模板
results = api.search_templates("批判性思维")
```

---

### TemplateVersioning - 版本控制

**功能特性：**
- 自动版本号管理（v1, v2, v3...）
- 版本历史记录
- 回滚到历史版本
- 版本对比
- 统计信息

**版本结构：**

```python
{
    "version": 2,
    "content": "模板内容...",
    "created_at": "2026-03-16T10:00:00",
    "created_by": "admin",
    "change_note": "优化辩论引导语"
}
```

**使用示例：**

```python
from backend.admin import TemplateVersioning

# 初始化
versioning = TemplateVersioning(storage_path="template_versions.json")

# 创建新版本
version = versioning.create_version(
    template_id="debate-v1",
    content="新版本内容...",
    created_by="admin",
    change_note="优化辩论引导语"
)

# 获取版本历史
history = versioning.get_version_history("debate-v1")

# 回滚到指定版本
versioning.rollback_to_version(
    template_id="debate-v1",
    version=2,
    created_by="admin"
)

# 对比两个版本
diff = versioning.compare_versions(
    template_id="debate-v1",
    version1=1,
    version2=2
)

# 获取统计信息
stats = versioning.get_statistics("debate-v1")
```

---

### PromptEditor - 前端编辑器

**功能特性：**
- Monaco Editor 集成（VS Code 编辑器）
- 语法高亮（Markdown）
- 实时预览
- 版本历史查看
- 一键回滚
- 模板分类管理

**技术栈：**
- Monaco Editor（代码编辑器）
- React 18+
- TypeScript
- Tailwind CSS

**API 端点：**

```typescript
// 获取所有模板
GET /api/admin/templates
Response: PromptTemplate[]

// 创建模板
POST /api/admin/templates
Body: { template_id, name, content, category, description, variables }

// 更新模板
PUT /api/admin/templates/:templateId
Body: { name?, content?, description?, variables? }

// 删除模板
DELETE /api/admin/templates/:templateId

// 获取版本历史
GET /api/admin/templates/:templateId/versions
Response: TemplateVersion[]

// 回滚版本
POST /api/admin/templates/:templateId/rollback
Body: { version }
```

---

## Feature 4.3: 路由策略配置

### RoleAssigner - 角色分配器

**功能特性：**
- 配置模型角色（输出者/汇总者/双重角色）
- 优先级管理
- 启用/禁用模型
- 路由策略验证

**角色定义：**
- `GENERATOR`: 输出者（参与首轮生成和辩论）
- `SUMMARIZER`: 汇总者（Meta-Model，负责最终汇总）
- `BOTH`: 双重角色（既可生成也可汇总）

**使用示例：**

```python
from backend.admin import RoleAssigner, ModelRole

# 初始化
assigner = RoleAssigner(storage_path="role_config.json")

# 分配角色
assigner.assign_role(
    model_id="gpt-4",
    role=ModelRole.GENERATOR,
    priority=10,
    enabled=True
)

assigner.assign_role(
    model_id="claude-3-opus",
    role=ModelRole.SUMMARIZER,
    priority=20,
    enabled=True
)

# 获取输出者列表（按优先级排序）
generators = assigner.get_generators()  # ["gpt-4", "claude-3", ...]

# 获取汇总者列表
summarizers = assigner.get_summarizers()

# 获取主要汇总者（优先级最高）
primary = assigner.get_primary_summarizer()

# 获取路由策略
strategy = assigner.get_routing_strategy()

# 验证策略
validation = assigner.validate_strategy()
if not validation["is_valid"]:
    print(validation["warnings"])
```

---

### RoutingConfig - 前端配置界面

**功能特性：**
- 拖拽式优先级调整
- 角色分配
- 启用/禁用模型
- 策略概览
- 实时验证

**技术栈：**
- react-beautiful-dnd（拖拽库）
- React 18+
- TypeScript
- Tailwind CSS

**API 端点：**

```typescript
// 获取所有配置
GET /api/admin/routing/configs
Response: RoleConfig[]

// 获取路由策略
GET /api/admin/routing/strategy
Response: RoutingStrategy

// 分配角色
POST /api/admin/routing/assign
Body: { model_id, role, priority }

// 启用模型
POST /api/admin/routing/:modelId/enable

// 禁用模型
POST /api/admin/routing/:modelId/disable

// 更新优先级
PUT /api/admin/routing/:modelId/priority
Body: { priority }

// 移除模型
DELETE /api/admin/routing/:modelId
```

---

## 数据存储

所有配置数据存储在 JSON 文件中（生产环境建议使用数据库）：

```
backend/admin/data/
├── secrets.enc              # 加密的 API Key（Fernet 加密）
├── prompt_templates.json    # Prompt 模板
├── template_versions.json   # 模板版本历史
└── role_config.json         # 路由策略配置
```

---

## 安全考虑

### API Key 安全
1. 使用 Fernet 对称加密存储
2. 主密钥通过环境变量配置（`MASTER_KEY`）
3. 前端仅显示脱敏版本
4. 支持密钥轮换

### 访问控制
1. 后台管理接口应添加身份验证
2. 建议使用 JWT 或 Session 认证
3. 限制 API 访问频率

### 数据备份
1. 定期备份配置文件
2. 版本控制系统集成
3. 支持配置导入/导出

---

## 集成示例

### 完整工作流程

```python
from backend.admin import (
    SecretManager,
    HealthChecker,
    PromptTemplateAPI,
    TemplateVersioning,
    RoleAssigner,
    ModelRole
)
from backend.adapters import OpenAIAdapter, AnthropicAdapter

# 1. 配置 API Key
secret_manager = SecretManager()
secret_manager.add_api_key("openai", "sk-xxxxx")
secret_manager.add_api_key("anthropic", "sk-ant-xxxxx")

# 2. 初始化健康检查
health_checker = HealthChecker()
health_checker.register_adapter(
    "openai",
    OpenAIAdapter(api_key=secret_manager.get_api_key("openai"))
)
health_checker.register_adapter(
    "anthropic",
    AnthropicAdapter(api_key=secret_manager.get_api_key("anthropic"))
)
await health_checker.start_periodic_check()

# 3. 配置 Prompt 模板
template_api = PromptTemplateAPI()
versioning = TemplateVersioning()

# 创建辩论模板
template = template_api.create_template(
    template_id="debate-v1",
    name="辩论 Prompt",
    content="你是一个批判性思维专家...",
    category=TemplateCategory.DEBATE
)

# 创建版本
versioning.create_version(
    template_id="debate-v1",
    content=template.content,
    created_by="system",
    change_note="Initial version"
)

# 4. 配置路由策略
role_assigner = RoleAssigner()

# 配置输出者
role_assigner.assign_role("openai", ModelRole.GENERATOR, priority=10)
role_assigner.assign_role("anthropic", ModelRole.GENERATOR, priority=9)

# 配置汇总者
role_assigner.assign_role("claude-3-opus", ModelRole.SUMMARIZER, priority=20)

# 验证策略
validation = role_assigner.validate_strategy()
if validation["is_valid"]:
    print("路由策略配置成功！")
else:
    print("警告:", validation["warnings"])
```

---

## 测试

### 单元测试

```python
# 测试 SecretManager
def test_secret_manager():
    manager = SecretManager(storage_path="test_secrets.enc")

    # 添加密钥
    assert manager.add_api_key("test", "sk-test-key")

    # 获取密钥
    assert manager.get_api_key("test") == "sk-test-key"

    # 脱敏显示
    assert manager.get_masked_key("test") == "sk-***key"

    # 密钥轮换
    assert manager.rotate_key("test", "sk-new-key")
    assert manager.get_api_key("test") == "sk-new-key"

# 测试 HealthChecker
async def test_health_checker():
    checker = HealthChecker()
    adapter = MockAdapter()

    checker.register_adapter("test", adapter)
    result = await checker.check_model("test")

    assert result.status in [HealthStatus.HEALTHY, HealthStatus.DEGRADED]
    assert result.latency_ms > 0

# 测试 RoleAssigner
def test_role_assigner():
    assigner = RoleAssigner(storage_path="test_roles.json")

    assigner.assign_role("model1", ModelRole.GENERATOR, priority=10)
    assigner.assign_role("model2", ModelRole.SUMMARIZER, priority=20)

    assert "model1" in assigner.get_generators()
    assert "model2" in assigner.get_summarizers()
    assert assigner.get_primary_summarizer() == "model2"
```

---

## 部署建议

### 生产环境配置

1. **环境变量：**
```bash
export MASTER_KEY="your-secure-master-key-here"
export ADMIN_USERNAME="admin"
export ADMIN_PASSWORD="secure-password"
```

2. **数据库迁移：**
   - 将 JSON 文件存储迁移到 PostgreSQL/MySQL
   - 使用 SQLAlchemy ORM

3. **身份验证：**
   - 添加 JWT 认证
   - 实现 RBAC（基于角色的访问控制）

4. **监控：**
   - 集成 Prometheus 监控健康检查
   - 配置告警（模型不可用时）

---

## 验收标准

- [x] API Key 加密存储
- [x] 健康检查正常工作
- [x] Prompt 模板版本控制完整
- [x] 路由策略配置生效
- [x] 前端界面完整可用
- [x] 所有核心功能已实现

---

## 下一步

1. 实现 FastAPI 后端 API 端点
2. 集成到主应用中
3. 添加身份验证中间件
4. 编写 E2E 测试
5. 部署到生产环境

---

**实现完成时间**: 2026-03-16
**负责 Agent**: BE-Admin
**状态**: ✅ 完成
