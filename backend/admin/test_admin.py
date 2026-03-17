"""
Backend Admin System - 简单测试
测试核心功能是否正常工作
"""
import sys
import os

# 添加项目根目录到 Python 路径
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from admin.secret_manager import SecretManager
from admin.prompt_template_api import PromptTemplateAPI, TemplateCategory
from admin.template_versioning import TemplateVersioning
from admin.role_assigner import RoleAssigner, ModelRole


def test_secret_manager():
    """测试 API Key 管理"""
    print("\n[测试] SecretManager")
    print("-" * 40)

    manager = SecretManager(storage_path="test_secrets.enc")

    # 添加密钥
    success = manager.add_api_key("test_model", "sk-test-key-12345")
    print(f"✓ 添加密钥: {'成功' if success else '失败'}")

    # 获取密钥
    api_key = manager.get_api_key("test_model")
    print(f"✓ 获取密钥: {api_key}")

    # 脱敏显示
    masked = manager.get_masked_key("test_model")
    print(f"✓ 脱敏显示: {masked}")

    # 列出模型
    models = manager.list_models()
    print(f"✓ 模型数量: {len(models)}")

    return True


def test_template_api():
    """测试 Prompt 模板管理"""
    print("\n[测试] PromptTemplateAPI")
    print("-" * 40)

    api = PromptTemplateAPI(storage_path="test_templates.json")

    # 创建模板
    template = api.create_template(
        template_id="test-template",
        name="测试模板",
        content="这是一个测试模板",
        category=TemplateCategory.CUSTOM,
        description="用于测试"
    )
    print(f"✓ 创建模板: {template.name}")

    # 获取模板
    retrieved = api.get_template("test-template")
    print(f"✓ 获取模板: {retrieved.name}")

    # 列出模板
    templates = api.list_templates()
    print(f"✓ 模板数量: {len(templates)}")

    return True


def test_versioning():
    """测试版本控制"""
    print("\n[测试] TemplateVersioning")
    print("-" * 40)

    versioning = TemplateVersioning(storage_path="test_versions.json")

    # 创建版本
    version = versioning.create_version(
        template_id="test-template",
        content="版本 1 内容",
        created_by="tester",
        change_note="初始版本"
    )
    print(f"✓ 创建版本: v{version.version}")

    # 创建第二个版本
    version2 = versioning.create_version(
        template_id="test-template",
        content="版本 2 内容",
        created_by="tester",
        change_note="更新内容"
    )
    print(f"✓ 创建版本: v{version2.version}")

    # 获取历史
    history = versioning.get_version_history("test-template")
    print(f"✓ 版本历史: {len(history)} 个版本")

    # 获取统计
    stats = versioning.get_statistics("test-template")
    print(f"✓ 统计信息: {stats['total_versions']} 个版本")

    return True


def test_role_assigner():
    """测试角色分配"""
    print("\n[测试] RoleAssigner")
    print("-" * 40)

    assigner = RoleAssigner(storage_path="test_roles.json")

    # 分配角色
    config1 = assigner.assign_role("model1", ModelRole.GENERATOR, priority=10)
    print(f"✓ 分配角色: {config1.model_id} -> {config1.role}")

    config2 = assigner.assign_role("model2", ModelRole.SUMMARIZER, priority=20)
    print(f"✓ 分配角色: {config2.model_id} -> {config2.role}")

    # 获取输出者
    generators = assigner.get_generators()
    print(f"✓ 输出者: {', '.join(generators)}")

    # 获取汇总者
    summarizers = assigner.get_summarizers()
    print(f"✓ 汇总者: {', '.join(summarizers)}")

    # 获取策略
    strategy = assigner.get_routing_strategy()
    print(f"✓ 路由策略: {strategy['enabled_models']} 个模型已启用")

    # 验证策略
    validation = assigner.validate_strategy()
    print(f"✓ 策略验证: {'通过' if validation['is_valid'] else '失败'}")

    return True


def cleanup():
    """清理测试文件"""
    print("\n[清理] 删除测试文件")
    print("-" * 40)

    test_files = [
        "test_secrets.enc",
        "test_templates.json",
        "test_versions.json",
        "test_roles.json"
    ]

    for filename in test_files:
        filepath = os.path.join(os.path.dirname(__file__), filename)
        if os.path.exists(filepath):
            os.remove(filepath)
            print(f"✓ 删除: {filename}")


def main():
    print("=" * 60)
    print("Backend Admin System - 功能测试")
    print("=" * 60)

    try:
        # 运行测试
        test_secret_manager()
        test_template_api()
        test_versioning()
        test_role_assigner()

        print("\n" + "=" * 60)
        print("✅ 所有测试通过！")
        print("=" * 60)

    except Exception as e:
        print(f"\n❌ 测试失败: {e}")
        import traceback
        traceback.print_exc()

    finally:
        # 清理测试文件
        cleanup()


if __name__ == "__main__":
    main()
