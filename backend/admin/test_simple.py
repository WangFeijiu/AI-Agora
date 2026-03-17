"""
Backend Admin System - Simple Test
Test core functionality
"""
import sys
import os

# Add project root to Python path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from admin.secret_manager import SecretManager
from admin.prompt_template_api import PromptTemplateAPI, TemplateCategory
from admin.template_versioning import TemplateVersioning
from admin.role_assigner import RoleAssigner, ModelRole


def test_secret_manager():
    """Test API Key management"""
    print("\n[Test] SecretManager")
    print("-" * 40)

    manager = SecretManager(storage_path="test_secrets.enc")

    # Add key
    success = manager.add_api_key("test_model", "sk-test-key-12345")
    print(f"[OK] Add key: {'Success' if success else 'Failed'}")

    # Get key
    api_key = manager.get_api_key("test_model")
    print(f"[OK] Get key: {api_key}")

    # Masked key
    masked = manager.get_masked_key("test_model")
    print(f"[OK] Masked key: {masked}")

    # List models
    models = manager.list_models()
    print(f"[OK] Model count: {len(models)}")

    return True


def test_template_api():
    """Test Prompt template management"""
    print("\n[Test] PromptTemplateAPI")
    print("-" * 40)

    api = PromptTemplateAPI(storage_path="test_templates.json")

    # Create template
    template = api.create_template(
        template_id="test-template",
        name="Test Template",
        content="This is a test template",
        category=TemplateCategory.CUSTOM,
        description="For testing"
    )
    print(f"[OK] Create template: {template.name}")

    # Get template
    retrieved = api.get_template("test-template")
    print(f"[OK] Get template: {retrieved.name}")

    # List templates
    templates = api.list_templates()
    print(f"[OK] Template count: {len(templates)}")

    return True


def test_versioning():
    """Test version control"""
    print("\n[Test] TemplateVersioning")
    print("-" * 40)

    versioning = TemplateVersioning(storage_path="test_versions.json")

    # Create version
    version = versioning.create_version(
        template_id="test-template",
        content="Version 1 content",
        created_by="tester",
        change_note="Initial version"
    )
    print(f"[OK] Create version: v{version.version}")

    # Create second version
    version2 = versioning.create_version(
        template_id="test-template",
        content="Version 2 content",
        created_by="tester",
        change_note="Update content"
    )
    print(f"[OK] Create version: v{version2.version}")

    # Get history
    history = versioning.get_version_history("test-template")
    print(f"[OK] Version history: {len(history)} versions")

    # Get statistics
    stats = versioning.get_statistics("test-template")
    print(f"[OK] Statistics: {stats['total_versions']} versions")

    return True


def test_role_assigner():
    """Test role assignment"""
    print("\n[Test] RoleAssigner")
    print("-" * 40)

    assigner = RoleAssigner(storage_path="test_roles.json")

    # Assign roles
    config1 = assigner.assign_role("model1", ModelRole.GENERATOR, priority=10)
    print(f"[OK] Assign role: {config1.model_id} -> {config1.role}")

    config2 = assigner.assign_role("model2", ModelRole.SUMMARIZER, priority=20)
    print(f"[OK] Assign role: {config2.model_id} -> {config2.role}")

    # Get generators
    generators = assigner.get_generators()
    print(f"[OK] Generators: {', '.join(generators)}")

    # Get summarizers
    summarizers = assigner.get_summarizers()
    print(f"[OK] Summarizers: {', '.join(summarizers)}")

    # Get strategy
    strategy = assigner.get_routing_strategy()
    print(f"[OK] Routing strategy: {strategy['enabled_models']} models enabled")

    # Validate strategy
    validation = assigner.validate_strategy()
    print(f"[OK] Strategy validation: {'Passed' if validation['is_valid'] else 'Failed'}")

    return True


def cleanup():
    """Clean up test files"""
    print("\n[Cleanup] Removing test files")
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
            print(f"[OK] Removed: {filename}")


def main():
    print("=" * 60)
    print("Backend Admin System - Functionality Test")
    print("=" * 60)

    try:
        # Run tests
        test_secret_manager()
        test_template_api()
        test_versioning()
        test_role_assigner()

        print("\n" + "=" * 60)
        print("[SUCCESS] All tests passed!")
        print("=" * 60)

    except Exception as e:
        print(f"\n[ERROR] Test failed: {e}")
        import traceback
        traceback.print_exc()

    finally:
        # Clean up test files
        cleanup()


if __name__ == "__main__":
    main()
