"""
Backend Admin System - 集成示例
演示如何使用所有管理组件
"""
import asyncio
from secret_manager import SecretManager
from health_checker import HealthChecker
from prompt_template_api import PromptTemplateAPI, TemplateCategory
from template_versioning import TemplateVersioning
from role_assigner import RoleAssigner, ModelRole


async def main():
    print("=" * 60)
    print("Backend Admin System - 集成示例")
    print("=" * 60)

    # ========== 1. API Key 管理 ==========
    print("\n[1] API Key 管理")
    print("-" * 60)

    secret_manager = SecretManager(storage_path="demo_secrets.enc")

    # 添加 API Key
    secret_manager.add_api_key(
        model_id="openai",
        api_key="sk-openai-test-key-12345",
        metadata={"quota": 1000000, "tier": "premium"}
    )

    secret_manager.add_api_key(
        model_id="anthropic",
        api_key="sk-ant-anthropic-test-key-67890",
        metadata={"quota": 500000, "tier": "standard"}
    )

    # 列出所有模型
    models = secret_manager.list_models()
    print(f"已配置 {len(models)} 个模型:")
    for model in models:
        print(f"  - {model['model_id']}: {model['masked_key']}")

    # 密钥轮换
    print("\n执行密钥轮换...")
    secret_manager.rotate_key("openai", "sk-openai-new-key-99999")
    print(f"  新密钥: {secret_manager.get_masked_key('openai')}")

    # ========== 2. 健康检查 ==========
    print("\n[2] 模型健康检查")
    print("-" * 60)

    health_checker = HealthChecker(check_interval=300)

    # 注册模型（这里使用 Mock，实际应使用真实适配器）
    print("注册模型适配器...")
    # health_checker.register_adapter("openai", OpenAIAdapter(...))
    # health_checker.register_adapter("anthropic", AnthropicAdapter(...))

    print("健康检查功能已就绪（需要真实适配器才能执行检查）")

    # ========== 3. Prompt 模板管理 ==========
    print("\n[3] Prompt 模板管理")
    print("-" * 60)

    template_api = PromptTemplateAPI(storage_path="demo_templates.json")
    versioning = TemplateVersioning(storage_path="demo_versions.json")

    # 创建辩论模板
    debate_template = template_api.create_template(
        template_id="debate-v1",
        name="辩论 Prompt v1",
        content="""你是一个批判性思维专家，擅长发现论证中的漏洞和不足。

请仔细分析以下观点：
{previous_answers}

你的任务：
1. 找出论证中的逻辑漏洞
2. 指出可能的偏见或假设
3. 提出反驳观点
4. 给出更全面的分析

请保持客观和建设性。""",
        category=TemplateCategory.DEBATE,
        description="用于辩论阶段的 Prompt，引导模型进行批判性分析",
        variables=["previous_answers"]
    )

    print(f"创建模板: {debate_template.name}")

    # 创建版本
    version = versioning.create_version(
        template_id="debate-v1",
        content=debate_template.content,
        created_by="admin",
        change_note="Initial version"
    )
    print(f"  版本: v{version.version}")

    # 创建汇总模板
    summary_template = template_api.create_template(
        template_id="summary-v1",
        name="汇总 Prompt v1",
        content="""你是一个客观的分析师，负责整理和汇总多个观点。

以下是所有模型的输出：
{all_outputs}

请完成以下任务：
1. 提取共识点（所有模型都同意的观点）
2. 识别冲突点（模型之间存在分歧的地方）
3. 分析每个冲突点的原因
4. 给出综合性的决策建议

输出格式：
## 共识点
...

## 冲突点
...

## 决策建议
...""",
        category=TemplateCategory.SUMMARY,
        description="用于最终汇总阶段的 Prompt",
        variables=["all_outputs"]
    )

    print(f"创建模板: {summary_template.name}")

    # 列出所有模板
    all_templates = template_api.list_templates()
    print(f"\n当前共有 {len(all_templates)} 个模板:")
    for t in all_templates:
        print(f"  - {t['name']} ({t['category']}) - v{t['version']}")

    # ========== 4. 路由策略配置 ==========
    print("\n[4] 路由策略配置")
    print("-" * 60)

    role_assigner = RoleAssigner(storage_path="demo_roles.json")

    # 配置输出者（参与生成和辩论）
    print("配置输出者模型:")
    role_assigner.assign_role(
        model_id="openai",
        role=ModelRole.GENERATOR,
        priority=10,
        enabled=True
    )
    print("  - openai (优先级: 10)")

    role_assigner.assign_role(
        model_id="anthropic",
        role=ModelRole.GENERATOR,
        priority=9,
        enabled=True
    )
    print("  - anthropic (优先级: 9)")

    # 配置汇总者（Meta-Model）
    print("\n配置汇总者模型:")
    role_assigner.assign_role(
        model_id="claude-3-opus",
        role=ModelRole.SUMMARIZER,
        priority=20,
        enabled=True
    )
    print("  - claude-3-opus (优先级: 20)")

    # 获取路由策略
    strategy = role_assigner.get_routing_strategy()
    print(f"\n当前路由策略:")
    print(f"  输出者: {', '.join(strategy['generators'])}")
    print(f"  汇总者: {', '.join(strategy['summarizers'])}")
    print(f"  主要汇总者: {strategy['primary_summarizer']}")
    print(f"  已启用模型: {strategy['enabled_models']}/{strategy['total_models']}")

    # 验证策略
    validation = role_assigner.validate_strategy()
    print(f"\n策略验证: {'✅ 通过' if validation['is_valid'] else '❌ 失败'}")
    if validation['warnings']:
        print("  警告:")
        for warning in validation['warnings']:
            print(f"    - {warning}")

    # ========== 5. 完整工作流演示 ==========
    print("\n[5] 完整工作流演示")
    print("-" * 60)

    print("\n场景: 用户提问 -> 多模型生成 -> 辩论 -> 汇总")
    print("\n步骤 1: 获取输出者列表")
    generators = role_assigner.get_generators()
    print(f"  将使用以下模型生成答案: {', '.join(generators)}")

    print("\n步骤 2: 获取辩论 Prompt")
    debate_prompt = template_api.get_template("debate-v1")
    print(f"  使用模板: {debate_prompt.name}")

    print("\n步骤 3: 执行辩论（模拟）")
    print("  [模拟] 各模型正在进行辩论...")

    print("\n步骤 4: 获取汇总者")
    primary_summarizer = role_assigner.get_primary_summarizer()
    print(f"  使用汇总模型: {primary_summarizer}")

    print("\n步骤 5: 获取汇总 Prompt")
    summary_prompt = template_api.get_template("summary-v1")
    print(f"  使用模板: {summary_prompt.name}")

    print("\n步骤 6: 生成最终报告（模拟）")
    print("  [模拟] 正在生成汇总报告...")

    print("\n✅ 工作流完成！")

    # ========== 总结 ==========
    print("\n" + "=" * 60)
    print("集成示例完成")
    print("=" * 60)
    print("\n已创建的演示文件:")
    print("  - demo_secrets.enc (加密的 API Key)")
    print("  - demo_templates.json (Prompt 模板)")
    print("  - demo_versions.json (模板版本历史)")
    print("  - demo_roles.json (路由策略配置)")
    print("\n提示: 这些是演示文件，可以安全删除")


if __name__ == "__main__":
    asyncio.run(main())
