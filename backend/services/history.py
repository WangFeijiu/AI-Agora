"""
辩论历史存储服务
提供辩论记录的保存、查询和删除功能
"""
import json
import os
import uuid
from datetime import datetime
from typing import List, Optional, Dict, Any
from pathlib import Path

HISTORY_DIR = Path("data/history")
HISTORY_DIR.mkdir(parents=True, exist_ok=True)


class HistoryService:
    """辩论历史服务"""

    def __init__(self):
        self.history_dir = HISTORY_DIR
        self.history_dir.mkdir(parents=True, exist_ok=True)

    def _get_file_path(self, history_id: str) -> Path:
        """获取历史文件路径"""
        return self.history_dir / f"{history_id}.json"

    def save_history(
        self,
        question: str,
        model_ids: List[str],
        model_outputs: Dict[str, str],
        debate_rounds: Optional[List[Dict]] = None,
        summary: Optional[str] = None,
        mode: str = "multi_model"
    ) -> Dict[str, Any]:
        """
        保存辩论历史

        Args:
            question: 用户问题
            model_ids: 使用的模型列表
            model_outputs: 模型输出
            debate_rounds: 辩论轮次（可选）
            summary: 汇总结果（可选）
            mode: 模式（multi_model 或 round_table）

        Returns:
            保存的历史记录
        """
        history_id = str(uuid.uuid4())
        timestamp = datetime.now().isoformat()

        history = {
            "id": history_id,
            "question": question,
            "model_ids": model_ids,
            "model_outputs": model_outputs,
            "debate_rounds": debate_rounds or [],
            "summary": summary,
            "mode": mode,
            "created_at": timestamp,
            "updated_at": timestamp
        }

        # 保存到文件
        file_path = self._get_file_path(history_id)
        with open(file_path, "w", encoding="utf-8") as f:
            json.dump(history, f, ensure_ascii=False, indent=2)

        return history

    def get_history(self, history_id: str) -> Optional[Dict[str, Any]]:
        """
        获取单条历史记录

        Args:
            history_id: 历史记录 ID

        Returns:
            历史记录或 None
        """
        file_path = self._get_file_path(history_id)
        if not file_path.exists():
            return None

        try:
            with open(file_path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return None

    def list_histories(
        self,
        limit: int = 20,
        offset: int = 0,
        search: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        获取历史列表

        Args:
            limit: 每页数量
            offset: 偏移量
            search: 搜索关键词

        Returns:
            历史列表和总数
        """
        histories = []

        # 遍历所有历史文件
        for file_path in sorted(self.history_dir.glob("*.json"), key=lambda p: p.stat().st_mtime, reverse=True):
            try:
                with open(file_path, "r", encoding="utf-8") as f:
                    history = json.load(f)

                    # 搜索过滤
                    if search:
                        question = history.get("question", "").lower()
                        if search.lower() not in question:
                            continue

                    histories.append(history)
            except Exception:
                continue

        total = len(histories)
        paginated = histories[offset:offset + limit]

        return {
            "histories": paginated,
            "total": total,
            "limit": limit,
            "offset": offset
        }

    def delete_history(self, history_id: str) -> bool:
        """
        删除历史记录

        Args:
            history_id: 历史记录 ID

        Returns:
            是否删除成功
        """
        file_path = self._get_file_path(history_id)
        if file_path.exists():
            file_path.unlink()
            return True
        return False

    def update_history(self, history_id: str, updates: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        """
        更新历史记录

        Args:
            history_id: 历史记录 ID
            updates: 更新的字段

        Returns:
            更新后的历史记录或 None
        """
        history = self.get_history(history_id)
        if not history:
            return None

        # 更新字段
        for key, value in updates.items():
            if key not in ["id", "created_at"]:
                history[key] = value

        history["updated_at"] = datetime.now().isoformat()

        # 保存
        file_path = self._get_file_path(history_id)
        with open(file_path, "w", encoding="utf-8") as f:
            json.dump(history, f, ensure_ascii=False, indent=2)

        return history


# 全局实例
history_service = HistoryService()
