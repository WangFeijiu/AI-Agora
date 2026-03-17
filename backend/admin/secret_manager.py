"""
API Key 加密存储管理器
使用 Fernet 对称加密保护敏感信息
"""
from typing import Dict, Optional, List
from cryptography.fernet import Fernet
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
import json
import os
from pathlib import Path
from datetime import datetime
import base64


class SecretManager:
    """API Key 加密存储管理器"""

    def __init__(self, storage_path: str = "secrets.enc", master_key: Optional[str] = None):
        """
        初始化密钥管理器

        Args:
            storage_path: 加密文件存储路径
            master_key: 主密钥（用于派生加密密钥）
        """
        self.storage_path = Path(storage_path)
        self.master_key = master_key or os.getenv("MASTER_KEY", "default-master-key-change-me")
        self.cipher = self._init_cipher()
        self.secrets: Dict[str, Dict] = self._load_secrets()

    def _init_cipher(self) -> Fernet:
        """初始化加密器"""
        # 使用 PBKDF2 从主密钥派生加密密钥
        kdf = PBKDF2HMAC(
            algorithm=hashes.SHA256(),
            length=32,
            salt=b"ai-debate-salt",  # 生产环境应使用随机 salt
            iterations=100000,
        )
        key = base64.urlsafe_b64encode(kdf.derive(self.master_key.encode()))
        return Fernet(key)

    def _load_secrets(self) -> Dict[str, Dict]:
        """从加密文件加载密钥"""
        if not self.storage_path.exists():
            return {}

        try:
            with open(self.storage_path, "rb") as f:
                encrypted_data = f.read()
                decrypted_data = self.cipher.decrypt(encrypted_data)
                return json.loads(decrypted_data.decode())
        except Exception as e:
            print(f"Failed to load secrets: {e}")
            return {}

    def _save_secrets(self):
        """保存密钥到加密文件"""
        try:
            data = json.dumps(self.secrets).encode()
            encrypted_data = self.cipher.encrypt(data)
            with open(self.storage_path, "wb") as f:
                f.write(encrypted_data)
        except Exception as e:
            print(f"Failed to save secrets: {e}")

    def add_api_key(self, model_id: str, api_key: str, metadata: Optional[Dict] = None) -> bool:
        """
        添加 API Key

        Args:
            model_id: 模型标识符（如 "openai", "anthropic"）
            api_key: API 密钥
            metadata: 额外元数据（如过期时间、配额等）

        Returns:
            是否成功添加
        """
        try:
            self.secrets[model_id] = {
                "api_key": api_key,
                "created_at": datetime.now().isoformat(),
                "updated_at": datetime.now().isoformat(),
                "metadata": metadata or {},
            }
            self._save_secrets()
            return True
        except Exception as e:
            print(f"Failed to add API key: {e}")
            return False

    def get_api_key(self, model_id: str) -> Optional[str]:
        """
        获取 API Key

        Args:
            model_id: 模型标识符

        Returns:
            API 密钥（明文）
        """
        secret = self.secrets.get(model_id)
        return secret["api_key"] if secret else None

    def get_masked_key(self, model_id: str) -> Optional[str]:
        """
        获取脱敏后的 API Key（用于前端显示）

        Args:
            model_id: 模型标识符

        Returns:
            脱敏后的密钥（如 "sk-***abc"）
        """
        api_key = self.get_api_key(model_id)
        if not api_key:
            return None

        if len(api_key) <= 6:
            return "***"

        return f"{api_key[:3]}***{api_key[-3:]}"

    def update_api_key(self, model_id: str, api_key: str) -> bool:
        """
        更新 API Key

        Args:
            model_id: 模型标识符
            api_key: 新的 API 密钥

        Returns:
            是否成功更新
        """
        if model_id not in self.secrets:
            return False

        try:
            self.secrets[model_id]["api_key"] = api_key
            self.secrets[model_id]["updated_at"] = datetime.now().isoformat()
            self._save_secrets()
            return True
        except Exception as e:
            print(f"Failed to update API key: {e}")
            return False

    def delete_api_key(self, model_id: str) -> bool:
        """
        删除 API Key

        Args:
            model_id: 模型标识符

        Returns:
            是否成功删除
        """
        if model_id not in self.secrets:
            return False

        try:
            del self.secrets[model_id]
            self._save_secrets()
            return True
        except Exception as e:
            print(f"Failed to delete API key: {e}")
            return False

    def list_models(self) -> List[Dict]:
        """
        列出所有已配置的模型

        Returns:
            模型列表（不包含明文密钥）
        """
        return [
            {
                "model_id": model_id,
                "masked_key": self.get_masked_key(model_id),
                "created_at": data["created_at"],
                "updated_at": data["updated_at"],
                "metadata": data["metadata"],
            }
            for model_id, data in self.secrets.items()
        ]

    def rotate_key(self, model_id: str, new_api_key: str) -> bool:
        """
        密钥轮换（保留旧密钥历史）

        Args:
            model_id: 模型标识符
            new_api_key: 新的 API 密钥

        Returns:
            是否成功轮换
        """
        if model_id not in self.secrets:
            return False

        try:
            old_key = self.secrets[model_id]["api_key"]
            history = self.secrets[model_id].get("history", [])
            history.append({
                "api_key": old_key,
                "rotated_at": datetime.now().isoformat()
            })

            self.secrets[model_id]["api_key"] = new_api_key
            self.secrets[model_id]["updated_at"] = datetime.now().isoformat()
            self.secrets[model_id]["history"] = history[-5:]  # 只保留最近 5 次历史
            self._save_secrets()
            return True
        except Exception as e:
            print(f"Failed to rotate key: {e}")
            return False
