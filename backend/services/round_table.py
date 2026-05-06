"""
圆桌辩论服务
单个模型扮演多个角色进行辩论
"""
import logging
import asyncio
from typing import AsyncGenerator, Dict, Any, List, Optional
from dataclasses import dataclass, field

from ..adapters.base import IModelAdapter
from ..types.debate import Rebuttal, DebateRound

logger = logging.getLogger(__name__)


@dataclass
class RoundTableRole:
    """圆桌角色"""
    name: str           # 角色名称
    prompt: str         # 角色提示词
    color: str          # 主题色
    icon: str           # 图标
    description: str = ""  # 角色定位描述


# ── 预设角色池 ─────────────────────────────────────────────────────────
PRESET_ROLES: List[Dict[str, str]] = [
    {
        "id": "economist",
        "name": "经济学家",
        "description": "从经济学视角分析问题，关注成本效益、市场机制和资源配置",
        "icon": "📊",
        "color": "#f59e0b",
    },
    {
        "id": "engineer",
        "name": "工程师",
        "description": "从技术可行性角度分析，关注实现方案、技术风险和系统设计",
        "icon": "⚙️",
        "color": "#6366f1",
    },
    {
        "id": "product_manager",
        "name": "产品经理",
        "description": "从用户需求和产品价值角度分析，关注用户体验和商业价值",
        "icon": "🎯",
        "color": "#3b82f6",
    },
    {
        "id": "lawyer",
        "name": "律师",
        "description": "从法律合规角度分析，关注法律风险、合规要求和权益保护",
        "icon": "⚖️",
        "color": "#8b5cf6",
    },
    {
        "id": "philosopher",
        "name": "哲学家",
        "description": "从哲学和伦理角度分析，关注价值观、道德困境和深层逻辑",
        "icon": "🤔",
        "color": "#a855f7",
    },
    {
        "id": "investor",
        "name": "投资人",
        "description": "从投资回报角度分析，关注风险收益比、市场前景和增长潜力",
        "icon": "💰",
        "color": "#22c55e",
    },
    {
        "id": "critic",
        "name": "批评家",
        "description": "专门寻找漏洞和反面论据，扮演魔鬼代言人角色",
        "icon": "👎",
        "color": "#ef4444",
    },
    {
        "id": "historian",
        "name": "历史学家",
        "description": "从历史经验和先例角度分析，关注历史规律和前车之鉴",
        "icon": "📜",
        "color": "#78716c",
    },
    {
        "id": "psychologist",
        "name": "心理学家",
        "description": "从人类行为和心理动机角度分析，关注认知偏差和行为模式",
        "icon": "🧠",
        "color": "#ec4899",
    },
    {
        "id": "moderator",
        "name": "主持人",
        "description": "中立总结各方观点，指出核心分歧，给出平衡的综合建议",
        "icon": "🎙️",
        "color": "#14b8a6",
    },
]


# ── 默认角色（向后兼容） ──────────────────────────────────────────────
DEFAULT_ROLES = [
    RoundTableRole(
        name="支持者",
        prompt="你是一位观点支持者。请从正面角度论证以下观点，给出有力的支持和例证。",
        color="#22c55e",
        icon="👍",
        description="从正面角度论证观点",
    ),
    RoundTableRole(
        name="反对者",
        prompt="你是一位观点反对者。请指出该观点的问题和风险，提出质疑和反驳。",
        color="#ef4444",
        icon="👎",
        description="指出观点的问题和风险",
    ),
    RoundTableRole(
        name="主持人",
        prompt="你是一位中立主持人。请总结双方观点，指出核心分歧，并给出平衡的建议。",
        color="#3b82f6",
        icon="🎯",
        description="总结各方观点并给出建议",
    ),
]


def build_roles_from_params(role_params: List[dict]) -> List[RoundTableRole]:
    """从 API 参数构建角色列表"""
    roles = []
    for param in role_params:
        # 查找预设角色
        preset = next((r for r in PRESET_ROLES if r["id"] == param.get("id")), None)

        name = param.get("name") or (preset["name"] if preset else "未知角色")
        description = param.get("description") or (preset["description"] if preset else "")
        icon = param.get("icon") or (preset["icon"] if preset else "💬")
        color = param.get("color") or (preset["color"] if preset else "#6b7280")

        prompt = f"你是一位{name}。{description}。请从你的专业角度分析以下问题。"

        roles.append(RoundTableRole(
            name=name,
            prompt=prompt,
            color=color,
            icon=icon,
            description=description,
        ))
    return roles


class RoundTableDebateService:
    """圆桌辩论服务"""

    def __init__(self):
        self.roles = DEFAULT_ROLES

    def build_role_prompt(self, role: RoundTableRole, question: str, model_outputs: Dict[str, str]) -> str:
        """构建角色发言的提示词"""
        # 构建已有发言的上下文
        outputs_context = ""
        if model_outputs:
            outputs_context = "\n\n## 已有发言：\n"
            for speaker, content in model_outputs.items():
                outputs_context += f"**{speaker}**: {content[:800]}\n\n"

        return f"""# 角色扮演：{role.name}

{role.prompt}

## 讨论主题
{question}

{outputs_context}

## 你的发言要求
1. 明确表明你的立场（{role.name}）
2. 从你的专业角度出发，用清晰的论据支持你的观点
3. 可以适当引用或反驳其他角色的已有观点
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
            messages = [{"role": "user", "content": prompt}]
            async for chunk in adapter.stream_generate(messages):
                full_content += chunk.chunk
                yield {
                    "event": "role:chunk",
                    "role": role.name,
                    "role_id": role_id,
                    "chunk": chunk.chunk,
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
        max_rounds: int = 1,
        roles: Optional[List[RoundTableRole]] = None,
    ) -> AsyncGenerator[Dict[str, Any], None]:
        """开始圆桌辩论"""
        active_roles = roles or self.roles

        # 告知前端这是圆桌辩论
        yield {
            "event": "debate:mode",
            "mode": "round_table",
            "session_id": session_id,
            "timestamp": asyncio.get_event_loop().time()
        }

        # 累积各角色发言，让后续角色能看到前面角色说了什么
        accumulated_outputs = dict(model_outputs) if model_outputs else {}

        for round_num in range(1, max_rounds + 1):
            # 圆桌轮次开始
            yield {
                "event": "debate:round:start",
                "round": round_num,
                "total_rounds": max_rounds,
                "timestamp": asyncio.get_event_loop().time()
            }

            # 依次生成各角色的发言
            for role in active_roles:
                role_content = ""
                async for event in self.generate_role_response(
                    adapter, role, question, accumulated_outputs, round_num
                ):
                    # 收集当前角色的完整发言
                    if event["event"] == "role:end":
                        role_content = event.get("content", "")
                    # 将角色事件转换为统一的辩论事件格式
                    if event["event"] == "role:start":
                        yield {
                            "event": "model:stream:chunk",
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
                            "timestamp": event["timestamp"],
                            "color": role.color,
                            "icon": role.icon,
                        }
                    elif event["event"] == "role:error":
                        yield {
                            "event": "model:stream:error",
                            "model_id": f"{model_id}:{role.name}",
                            "role": role.name,
                            "error": event["error"],
                            "timestamp": event["timestamp"]
                        }

                # 把当前角色的发言加入上下文，供后续角色参考
                if role_content:
                    accumulated_outputs[role.name] = role_content

            # 圆桌轮次结束
            yield {
                "event": "debate:round:end",
                "round": round_num,
                "timestamp": asyncio.get_event_loop().time()
            }


    async def start_multi_model_round_table(
        self,
        session_id: str,
        question: str,
        assignments: List[tuple],
        max_rounds: int = 2,
    ) -> AsyncGenerator[Dict[str, Any], None]:
        """多模型圆桌会谈：每个模型扮演一个角色"""
        yield {
            "event": "debate:mode",
            "mode": "round_table",
            "session_id": session_id,
            "timestamp": asyncio.get_event_loop().time()
        }

        accumulated_outputs: Dict[str, str] = {}

        for round_num in range(1, max_rounds + 1):
            yield {
                "event": "debate:round:start",
                "round": round_num,
                "total_rounds": max_rounds,
                "timestamp": asyncio.get_event_loop().time()
            }

            for model_id, adapter, role in assignments:
                role_content = ""
                async for event in self.generate_role_response(
                    adapter, role, question, accumulated_outputs, round_num
                ):
                    if event["event"] == "role:end":
                        role_content = event.get("content", "")
                    if event["event"] == "role:start":
                        yield {
                            "event": "model:stream:chunk",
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
                            "timestamp": event["timestamp"],
                            "color": role.color,
                            "icon": role.icon,
                        }
                    elif event["event"] == "role:error":
                        yield {
                            "event": "model:stream:error",
                            "model_id": f"{model_id}:{role.name}",
                            "role": role.name,
                            "error": event["error"],
                            "timestamp": event["timestamp"]
                        }

                if role_content:
                    accumulated_outputs[f"{role.name}({model_id})"] = role_content

            yield {
                "event": "debate:round:end",
                "round": round_num,
                "timestamp": asyncio.get_event_loop().time()
            }


# 全局实例
round_table_service = RoundTableDebateService()

