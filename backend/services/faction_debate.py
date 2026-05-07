"""
多阵营辩论赛服务
将模型分配到不同阵营（支持/反对/中立），各阵营轮流交锋
"""
import logging
import asyncio
import time
from typing import AsyncGenerator, Dict, Any, List

from ..adapters.base import IModelAdapter

logger = logging.getLogger(__name__)


# ── 阵营预设 ────────────────────────────────────────────────────────────
FACTION_PRESETS: List[Dict[str, str]] = [
    {
        "id": "support",
        "name": "支持",
        "icon": "👍",
        "color": "#22c55e",
        "description": "从正面角度论证该观点，提供有力的支持和论据",
    },
    {
        "id": "oppose",
        "name": "反对",
        "icon": "👎",
        "color": "#ef4444",
        "description": "从反面角度反驳该观点，指出问题和风险",
    },
    {
        "id": "neutral",
        "name": "中立",
        "icon": "⚖️",
        "color": "#3b82f6",
        "description": "保持中立立场，客观分析各方论点的优缺点",
    },
]


# ── Prompt Templates ────────────────────────────────────────────────────

ROUND1_PROMPT = """你正在参加一场阵营辩论赛。你的立场是【{faction_name}】。
{faction_desc}

## 辩论主题
{question}

{ally_context}
## 要求
1. 明确从【{faction_name}】的立场出发论述
2. 提供充分的论据和例证
3. 保持逻辑严密
4. 输出格式为 Markdown

请阐述你的观点："""

REBUTTAL_PROMPT = """你正在参加一场阵营辩论赛。你的立场是【{faction_name}】。
{faction_desc}

## 辩论主题
{question}

## 己方阵营观点
{ally_outputs}

## 其他阵营观点
{opponent_outputs}

## 要求
1. 坚守【{faction_name}】立场，反驳其他阵营的观点
2. 针对具体论据进行反驳，而非笼统否定
3. 补充新的论据支持己方立场
4. 输出格式为 Markdown

请进行反驳："""

SUMMARY_PROMPT = """你是一位辩论赛的裁判（Meta-Analyst），负责对一场多阵营辩论赛进行总结和评判。

## 辩论主题
{question}

## 各阵营观点
{faction_outputs}

## 你的任务
请按照以下结构输出分析报告：

### 1. 各阵营论点总结
对每个阵营的核心论点进行概括。

### 2. 论点交锋分析
列出各阵营之间最关键的交锋点，标注哪些论据最为有力。

### 3. 各阵营评分（满分10分）
{faction_score_lines}

### 4. 最佳论点
选出整个辩论中最为精彩的论点。

### 5. 综合建议
基于所有论点，给出你的综合判断和建议。"""


class FactionDebateService:
    """多阵营辩论赛服务"""

    def _build_prompt(
        self,
        faction_name: str,
        faction_desc: str,
        question: str,
        round_num: int,
        ally_outputs: str,
        opponent_outputs: str,
    ) -> str:
        if round_num == 1:
            ally_ctx = ""
            if ally_outputs:
                ally_ctx = f"## 己方阵营已有观点\n{ally_outputs}\n\n"
            return ROUND1_PROMPT.format(
                faction_name=faction_name,
                faction_desc=faction_desc,
                question=question,
                ally_context=ally_ctx,
            )
        return REBUTTAL_PROMPT.format(
            faction_name=faction_name,
            faction_desc=faction_desc,
            question=question,
            ally_outputs=ally_outputs or "（第一轮尚未发言）",
            opponent_outputs=opponent_outputs or "（暂无其他阵营观点）",
        )

    async def _stream_model(
        self,
        adapter: IModelAdapter,
        model_id: str,
        faction_name: str,
        faction_color: str,
        faction_icon: str,
        prompt: str,
        round_num: int,
        output_queue: asyncio.Queue,
    ):
        role_id = f"round-{round_num}-{faction_name}-{model_id}"
        full_content = ""

        # Signal start
        await output_queue.put({
            "event": "model:start",
            "model_id": f"{model_id}:{faction_name}",
            "role": faction_name,
            "role_id": role_id,
            "color": faction_color,
            "icon": faction_icon,
            "round": round_num,
            "timestamp": time.time(),
        })

        try:
            messages = [{"role": "user", "content": prompt}]
            async for chunk in adapter.stream_generate(messages):
                full_content += chunk.chunk
                await output_queue.put({
                    "event": "model:chunk",
                    "model_id": f"{model_id}:{faction_name}",
                    "role": faction_name,
                    "role_id": role_id,
                    "round": round_num,
                    "data": {"chunk": chunk.chunk, "isFirst": False},
                    "timestamp": time.time(),
                })

            await output_queue.put({
                "event": "model:end",
                "model_id": f"{model_id}:{faction_name}",
                "role": faction_name,
                "role_id": role_id,
                "round": round_num,
                "content": full_content,
                "color": faction_color,
                "icon": faction_icon,
                "timestamp": time.time(),
            })
            return full_content

        except Exception as e:
            logger.error(f"Faction debate error for {model_id}:{faction_name}: {e}")
            await output_queue.put({
                "event": "model:error",
                "model_id": f"{model_id}:{faction_name}",
                "role": faction_name,
                "error": str(e),
                "timestamp": time.time(),
            })
            return ""

    async def start_faction_debate(
        self,
        session_id: str,
        question: str,
        assignments: List[tuple],  # [(model_id, adapter, {faction dict})]
        max_rounds: int = 2,
    ) -> AsyncGenerator[Dict[str, Any], None]:
        """
        Start multi-faction debate.

        Each assignment: (model_id: str, adapter: IModelAdapter, faction: dict)
        faction dict: {id, name, icon, color, description}
        """
        yield {
            "event": "debate:mode",
            "mode": "faction_debate",
            "session_id": session_id,
            "timestamp": time.time(),
        }

        # Group assignments by faction name
        faction_groups: Dict[str, List[tuple]] = {}
        for model_id, adapter, faction in assignments:
            fname = faction["name"]
            faction_groups.setdefault(fname, []).append((model_id, adapter, faction))

        # Track outputs per faction per round: {faction_name: {model_id: content}}
        all_outputs: Dict[str, Dict[str, str]] = {fn: {} for fn in faction_groups}

        for round_num in range(1, max_rounds + 1):
            yield {
                "event": "debate:round:start",
                "round": round_num,
                "total_rounds": max_rounds,
                "timestamp": time.time(),
            }

            # Each faction speaks in turn; models within same faction are concurrent
            for faction_name, members in faction_groups.items():
                faction_info = members[0][2]  # All members share same faction dict
                output_queue: asyncio.Queue = asyncio.Queue()

                # Build prompt context
                ally_outputs = "\n".join(
                    f"**{mid}**: {c[:800]}"
                    for mid, c in all_outputs.get(faction_name, {}).items()
                ) or ""
                opponent_outputs = ""
                for other_fn, other_models in all_outputs.items():
                    if other_fn == faction_name:
                        continue
                    for mid, c in other_models.items():
                        opponent_outputs += f"**{mid}（{other_fn}）**: {c[:800]}\n\n"

                prompt = self._build_prompt(
                    faction_name=faction_name,
                    faction_desc=faction_info.get("description", ""),
                    question=question,
                    round_num=round_num,
                    ally_outputs=ally_outputs,
                    opponent_outputs=opponent_outputs,
                )

                # Launch all models in this faction concurrently
                tasks = [
                    self._stream_model(
                        adapter, model_id, faction_name,
                        faction_info["color"], faction_info["icon"],
                        prompt, round_num, output_queue,
                    )
                    for model_id, adapter, _ in members
                ]
                gather_task = asyncio.gather(*tasks, return_exceptions=True)

                completed = 0
                total = len(members)

                while completed < total:
                    try:
                        event = await asyncio.wait_for(output_queue.get(), timeout=1.0)
                        yield event
                        if event.get("event") == "model:end":
                            completed += 1
                    except asyncio.TimeoutError:
                        if gather_task.done():
                            break
                        continue

                await gather_task

                # Collect results from queue (model:end events already yielded)
                # We need to rebuild all_outputs from the completed tasks
                results = gather_task.result()
                for i, result in enumerate(results):
                    if isinstance(result, str) and result:
                        mid = members[i][0]
                        all_outputs[faction_name][mid] = result

            yield {
                "event": "debate:round:end",
                "round": round_num,
                "timestamp": time.time(),
            }

    async def generate_faction_summary(
        self,
        question: str,
        debate_records: List[Dict],
        summarizer_adapter: IModelAdapter,
        summarizer_model_id: str,
    ) -> Dict[str, Any]:
        """Generate faction-aware debate summary with scoring."""
        # Group outputs by faction
        faction_outputs: Dict[str, List[str]] = {}
        for round_data in debate_records:
            for reb in round_data.get("rebuttals", []):
                mid = reb.get("modelId", "")
                parts = mid.split(":")
                if len(parts) >= 2:
                    faction = parts[1]
                    content = reb.get("content", "")
                    if content:
                        faction_outputs.setdefault(faction, []).append(content)

        # Build formatted output
        formatted = ""
        score_lines = []
        for fname, contents in faction_outputs.items():
            formatted += f"\n### {fname}方\n"
            for i, c in enumerate(contents, 1):
                formatted += f"- 第{i}次发言：{c[:500]}\n"
            score_lines.append(f"- {fname}方：X分 — 理由...")

        prompt = SUMMARY_PROMPT.format(
            question=question,
            faction_outputs=formatted,
            faction_score_lines="\n".join(score_lines),
        )

        messages = [{"role": "user", "content": prompt}]
        full_content = ""
        async for chunk in summarizer_adapter.stream_generate(messages):
            full_content += chunk.chunk

        return {
            "raw_summary": full_content,
            "model_id": summarizer_model_id,
        }
