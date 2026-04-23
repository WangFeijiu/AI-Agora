"""
圆桌辩论服务
单个模型扮演多个角色进行辩论
"""
import logging
import asyncio
from typing import AsyncGenerator, Dict, Any, List
from dataclasses import dataclass, field

from ..adapters.base import IModelAdapter
from ..types.debate import Rebuttal, DebateRound

logger = logging.getLogger(__name__)


@dataclass
class RoundTableRole:
    """圆桌角色"""
    name: str  # 角色名称
    prompt: str  # 角色提示词
    color: str  # 主题色
    icon: str  # 图标


# 默认角色配置
SUPPORTER = RoundTableRole(
    name="支持者",
    prompt="你是一位观点支持者。请从正面角度论证以下观点，给出有力的支持和例证。",
    color="#22c55e",  # green
    icon="👍"
)

OPPONENT = RoundTableRole(
    name="反对者",
    prompt="你是一位观点反对者。请指出该观点的问题和风险，提出质疑和反驳。",
    color="#ef4444",  # red
    icon="👎"
)

MODERATOR = RoundTableRole(
    name="主持人",
    prompt="你是一位中立主持人。请总结双方观点，指出核心分歧，并给出平衡的建议。",
    color="#3b82f6",  # blue
    icon="🎯"
)


class RoundTableDebateService:
    """圆桌辩论服务"""

    def __init__(self):
        self.roles = [SUPPORTER, OPPONENT, MODERATOR]

    def build_role_prompt(self, role: RoundTableRole, question: str, model_outputs: Dict[str, str]) -> str:
        """构建角色发言的提示词"""
        # 构建已有模型输出的上下文
        outputs_context = ""
        if model_outputs:
            outputs_context = "\n\n## 其他模型的已有观点：\n"
            for model_id, content in model_outputs.items():
                outputs_context += f"**{model_id}**: {content[:500]}...\n\n"

        return f"""# 角色扮演：{role.name}

{role.prompt}

## 讨论主题
{question}

{outputs_context}

## 你的发言要求
1. 明确表明你的立场（{role.name}）
2. 用清晰的论据支持你的观点
3. 可以适当引用或反驳其他模型的已有观点
4. 保持专业和理性
5. 输出格式为 Markdown
"""

    async def generate_role_response(
        self,
        adapter: IModelAdapter,
        role: RoundTableRole,
        question: str,
        model_outputs: Dict[str, str],
        round_num: int = 1
    ) -> AsyncGenerator[Dict[str, Any], None]:
        """生成单个角色的响应"""
        role_id = f"round-{round_num}-{role.name}"

        yield {
            "event": "role:start",
            "role": role.name,
            "role_id": role_id,
            "color": role.color,
            "icon": role.icon,
            "timestamp": asyncio.get_event_loop().time()
        }

        prompt = self.build_role_prompt(role, question, model_outputs)
        full_content = ""

        try:
            async for chunk in adapter.stream_generate(prompt):
                full_content += chunk
                yield {
                    "event": "role:chunk",
                    "role": role.name,
                    "role_id": role_id,
                    "chunk": chunk,
                    "timestamp": asyncio.get_event_loop().time()
                }

            yield {
                "event": "role:end",
                "role": role.name,
                "role_id": role_id,
                "content": full_content,
                "timestamp": asyncio.get_event_loop().time()
            }

        except Exception as e:
            logger.error(f"Error generating role response for {role.name}: {e}")
            yield {
                "event": "role:error",
                "role": role.name,
                "role_id": role_id,
                "error": str(e),
                "timestamp": asyncio.get_event_loop().time()
            }

    async def start_round_table_debate(
        self,
        session_id: str,
        question: str,
        adapter: IModelAdapter,
        model_id: str,
        model_outputs: Dict[str, str],
        max_rounds: int = 1
    ) -> AsyncGenerator[Dict[str, Any], None]:
        """开始圆桌辩论"""
        # 告知前端这是圆桌辩论
        yield {
            "event": "debate:mode",
            "mode": "round_table",
            "session_id": session_id,
            "timestamp": asyncio.get_event_loop().time()
        }

        for round_num in range(1, max_rounds + 1):
            # 圆桌轮次开始
            yield {
                "event": "debate:round:start",
                "round": round_num,
                "total_rounds": max_rounds,
                "timestamp": asyncio.get_event_loop().time()
            }

            # 依次生成三个角色的发言
            for role in self.roles:
                async for event in self.generate_role_response(
                    adapter, role, question, model_outputs, round_num
                ):
                    # 将角色事件转换为统一的辩论事件格式
                    if event["event"] == "role:start":
                        yield {
                            "event": "model:stream:chunk",  # 复用现有事件类型
                            "model_id": f"{model_id}:{role.name}",
                            "role": role.name,
                            "role_id": event["role_id"],
                            "color": role.color,
                            "icon": role.icon,
                            "round": round_num,
                            "data": {"chunk": "", "isFirst": True},
                            "timestamp": event["timestamp"]
                        }
                    elif event["event"] == "role:chunk":
                        yield {
                            "event": "model:stream:chunk",
                            "model_id": f"{model_id}:{role.name}",
                            "role": role.name,
                            "role_id": event["role_id"],
                            "round": round_num,
                            "data": {"chunk": event["chunk"], "isFirst": False},
                            "timestamp": event["timestamp"]
                        }
                    elif event["event"] == "role:end":
                        yield {
                            "event": "model:stream:end",
                            "model_id": f"{model_id}:{role.name}",
                            "role": role.name,
                            "role_id": event["role_id"],
                            "round": round_num,
                            "content": event["content"],
                            "timestamp": event["timestamp"]
                        }
                    elif event["event"] == "role:error":
                        yield {
                            "event": "model:stream:error",
                            "model_id": f"{model_id}:{role.name}",
                            "role": role.name,
                            "error": event["error"],
                            "timestamp": event["timestamp"]
                        }

            # 圆桌轮次结束
            yield {
                "event": "debate:round:end",
                "round": round_num,
                "timestamp": asyncio.get_event_loop().time()
            }


# 全局实例
round_table_service = RoundTableDebateService()
