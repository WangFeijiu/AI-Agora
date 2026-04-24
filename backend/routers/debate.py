"""
Debate + Summary + Round-table routes
"""
import time
from typing import Optional

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from ..security import InputFilter
from ..utils.sse import sse, format_debate_event, save_rebuttal

router = APIRouter()

# ── Debate Strategy Prompts ─────────────────────────────────────────────────
STRATEGY_PROMPTS = {
    "free": """你现在进入自由辩论阶段。请阅读其他模型的回答并自由发表你的观点。

**原始问题：**
{original_question}

**其他模型的观点：**
{opponent_views}

**请自由发表你的分析和观点：**""",

    "critical": """你现在进入批判审查阶段。你的核心任务是**严格审查其他模型的回答**，找出其中的每一个逻辑漏洞、事实错误、遗漏和偏见。

**审查要求：**
1. 逐条分析每个观点的准确性
2. 标注任何未经验证的断言
3. 指出逻辑推理中的跳跃或谬误
4. 补充被遗漏的重要视角

**原始问题：**
{original_question}

**其他模型的观点：**
{opponent_views}

**请严格批判性分析以上观点：**""",

    "defensive": """你现在进入保守辩护阶段。你的任务是**捍卫自己的原始回答**，回应其他模型可能提出的质疑。

**辩护要求：**
1. 重申你核心观点的依据
2. 对可能的反驳进行预防性回应
3. 承认合理的不同意见，但解释为什么你的立场仍然成立
4. 补充新的证据或论据来加强你的论点

**原始问题：**
{original_question}

**其他模型的观点：**
{opponent_views}

**请捍卫你的原始观点并回应质疑：**""",
}


def _make_debate_service(strategy: str = "free"):
    """Create a DebateService with the given strategy prompt."""
    from ..debate.context_builder import DebateContextBuilder
    from ..debate.controller import DebateController
    from ..debate.interrupt import get_interrupt_handler
    from ..core.scheduler import ConcurrentScheduler

    prompt = STRATEGY_PROMPTS.get(strategy, STRATEGY_PROMPTS["free"])
    ctx_builder = DebateContextBuilder(custom_prompt=prompt)
    scheduler = ConcurrentScheduler()
    interrupt = get_interrupt_handler()
    controller = DebateController(scheduler=scheduler, context_builder=ctx_builder, interrupt_handler=interrupt)

    class _Svc:
        pass
    svc = _Svc()
    svc.controller = controller
    svc.start_debate = controller.start_debate
    return svc


class RoundTableRequest(BaseModel):
    modelId: str
    maxRounds: int = 1


@router.get("/api/session/{session_id}/debate")
async def start_debate(session_id: str, mode: str = "sequential", rounds: int = 1,
                       strategy: str = "free", request: Request = None):
    svc = request.app.state.session_svc
    debate_svc = _make_debate_service(strategy)
    ctx = svc.get_session(session_id)
    if not ctx:
        raise HTTPException(404, "Session not found")
    if not ctx.model_outputs:
        raise HTTPException(400, "需要先生成首轮回答才能进入辩论")

    valid = {m: c for m, c in ctx.model_outputs.items() if c.strip() and m in svc.scaler.adapters}
    if len(valid) < 2:
        raise HTTPException(400, "至少需要 2 个有输出的模型才能辩论")

    adapters = {mid: svc.scaler.adapters[mid] for mid in valid}
    ctx.metadata["debateMode"] = mode
    if not ctx.metadata.get("debateRounds"):
        ctx.metadata["debateRounds"] = []
    ctx.metadata["_seen"] = set()

    actual_rounds = max(1, min(rounds, 5))

    async def generate():
        try:
            async for event in debate_svc.start_debate(
                session_id, ctx.question, valid, adapters, mode=mode, max_rounds=actual_rounds
            ):
                ev = format_debate_event(event, session_id, ctx)
                if ev:
                    yield ev
            yield sse("debate:complete", {"totalRounds": actual_rounds, "timestamp": time.time()})
        except Exception as e:
            yield sse("debate:error", {"error": str(e), "timestamp": time.time()})
        finally:
            repo = request.app.state.repo
            if repo:
                for rd in ctx.metadata.get("debateRounds", []):
                    try:
                        await repo.save_debate_round(session_id, rd["roundNumber"], rd["rebuttals"])
                    except Exception:
                        pass

    return StreamingResponse(generate(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "Connection": "keep-alive",
                                      "X-Accel-Buffering": "no"})


@router.post("/api/session/{session_id}/round-table")
async def start_round_table_debate(session_id: str, req: RoundTableRequest, request: Request):
    svc = request.app.state.session_svc
    round_table_svc = request.app.state.round_table_svc
    ctx = svc.get_session(session_id)
    if not ctx:
        raise HTTPException(404, "Session not found")
    if req.modelId not in svc.scaler.adapters:
        raise HTTPException(400, f"模型 {req.modelId} 未配置")

    adapter = svc.scaler.adapters[req.modelId]
    ctx.metadata["debateMode"] = "round_table"
    ctx.metadata["debateRounds"] = []
    ctx.metadata["_seen"] = set()

    async def generate():
        try:
            async for event in round_table_svc.start_round_table_debate(
                session_id=session_id, question=ctx.question, adapter=adapter,
                model_id=req.modelId, model_outputs=ctx.model_outputs or {}, max_rounds=req.maxRounds
            ):
                etype = event.get("event", "")
                if etype == "debate:mode":
                    yield sse("debate:mode", {"mode": "round_table", "timestamp": event.get("timestamp")})
                elif etype == "debate:round:start":
                    yield sse("debate:round:start", {
                        "roundNumber": event.get("round"), "totalRounds": event.get("total_rounds"),
                        "timestamp": event.get("timestamp")
                    })
                elif etype == "model:stream:chunk":
                    rid = event.get("role_id", "")
                    parts = []
                    seen = ctx.metadata.setdefault("_seen_rt", set())
                    if rid not in seen:
                        seen.add(rid)
                        parts.append(sse("debate:model:start", {
                            "rebuttalId": rid, "modelId": event.get("model_id"), "role": event.get("role"),
                            "color": event.get("color"), "icon": event.get("icon"),
                            "roundNumber": event.get("round", 1), "timestamp": event.get("timestamp")
                        }))
                    parts.append(sse("debate:model:chunk", {
                        "rebuttalId": rid, "modelId": event.get("model_id"),
                        "chunk": event.get("data", {}).get("chunk", ""), "timestamp": event.get("timestamp")
                    }))
                    yield "".join(parts)
                elif etype == "model:stream:end":
                    yield sse("debate:model:end", {
                        "rebuttalId": event.get("role_id"), "modelId": event.get("model_id"),
                        "role": event.get("role"), "roundNumber": event.get("round", 1),
                        "content": event.get("content", ""), "timestamp": event.get("timestamp")
                    })
                elif etype == "debate:round:end":
                    yield sse("debate:round:end", {"roundNumber": event.get("round"), "timestamp": event.get("timestamp")})
                elif etype == "model:stream:error":
                    yield sse("debate:error", {"error": event.get("error"), "modelId": event.get("model_id"), "timestamp": event.get("timestamp")})
            yield sse("debate:complete", {"totalRounds": req.maxRounds, "timestamp": time.time()})
        except Exception as e:
            yield sse("debate:error", {"error": str(e), "timestamp": time.time()})

    return StreamingResponse(generate(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "Connection": "keep-alive",
                                      "X-Accel-Buffering": "no"})


@router.post("/api/session/{session_id}/summary")
async def generate_summary(session_id: str, request: Request):
    import traceback
    svc = request.app.state.session_svc
    summary_svc = request.app.state.summary_svc
    ctx = svc.get_session(session_id)
    if not ctx:
        raise HTTPException(404, "Session not found")
    if not ctx.model_outputs:
        raise HTTPException(400, "需要先生成首轮回答才能生成决策建议")

    summarizer_id = svc.get_summarizer() or "MiniMax-M2.5-highspeed"
    if summarizer_id not in svc.scaler.adapters:
        raise HTTPException(400, f"汇总模型 {summarizer_id} 未配置")

    try:
        result = await summary_svc.generate_summary(
            session_id, ctx.question, ctx.model_outputs,
            debate_rounds=ctx.metadata.get("debateRounds"),
            summarizer_adapter=svc.scaler.adapters[summarizer_id],
            summarizer_model_id=summarizer_id,
        )
    except Exception as e:
        print(f"[ERROR] Summary generation failed: {e}")
        traceback.print_exc()
        raise HTTPException(500, f"汇总生成失败: {str(e)}")

    if "error" in result:
        raise HTTPException(500, result["error"])

    repo = request.app.state.repo
    if repo:
        try:
            await repo.update_session_state(session_id, summary=result["raw_summary"], state="completed")
        except Exception:
            pass

    return {"sessionId": session_id,
            "summary": InputFilter().sanitize_output(result["raw_summary"]),
            "modelId": result["model_id"], "timestamp": time.time()}
