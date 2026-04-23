"""
PostgreSQL repository — SQLAlchemy 2.0 async implementation.
"""
import uuid
from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import select, func, delete, text
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker

from backend.models.session import (
    Base, Session, ModelOutput, DebateRoundRecord,
    TokenUsage, Share, ModelPricing, HealthHistory, PromptTemplate,
)


class PostgreSQLRepository:
    def __init__(self, database_url: str):
        self.engine = create_async_engine(database_url, echo=False, pool_size=5, max_overflow=10)
        self.session_factory = async_sessionmaker(self.engine, class_=AsyncSession, expire_on_commit=False)

    async def init_db(self):
        async with self.engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)

    # ── Session ─────────────────────────────────────────────────────────
    async def create_session(self, session_id: str, question: str, mode: str) -> dict:
        async with self.session_factory() as s:
            session = Session(id=uuid.UUID(session_id), question=question, mode=mode)
            s.add(session)
            await s.commit()
            return {"id": session_id, "question": question, "mode": mode, "model_outputs": {}, "debate_rounds": [], "metadata": {}}

    async def get_session(self, session_id: str) -> dict | None:
        async with self.session_factory() as s:
            session = await s.get(Session, uuid.UUID(session_id))
            if not session:
                return None
            outputs = {o.model_id: o.content for o in (await s.execute(select(ModelOutput).where(ModelOutput.session_id == session.id))).scalars().all()}
            rounds = [{"roundNumber": r.round_number, "rebuttals": r.rebuttals} for r in (await s.execute(select(DebateRoundRecord).where(DebateRoundRecord.session_id == session.id))).scalars().all()]
            return {"id": str(session.id), "question": session.question, "mode": session.mode, "state": session.state, "summary": session.summary, "model_outputs": outputs, "debate_rounds": rounds, "metadata": {"debateMode": session.debate_mode, "max_rounds": session.max_rounds}, "created_at": session.created_at.isoformat() if session.created_at else None}

    async def list_sessions(self, page: int = 1, per_page: int = 20, search: str | None = None) -> list[dict]:
        async with self.session_factory() as s:
            q = select(Session).order_by(Session.created_at.desc())
            if search:
                q = q.where(Session.question.ilike(f"%{search}%"))
            q = q.offset((page - 1) * per_page).limit(per_page)
            rows = (await s.execute(q)).scalars().all()
            result = []
            for r in rows:
                output_count = (await s.execute(select(func.count()).where(ModelOutput.session_id == r.id))).scalar() or 0
                debate_count = (await s.execute(select(func.count()).where(DebateRoundRecord.session_id == r.id))).scalar() or 0
                result.append({"id": str(r.id), "question": r.question[:80], "mode": r.mode, "model_count": output_count, "has_debate": debate_count > 0, "has_summary": bool(r.summary), "created_at": r.created_at.isoformat() if r.created_at else None})
            return result

    async def delete_session(self, session_id: str) -> bool:
        async with self.session_factory() as s:
            result = await s.execute(delete(Session).where(Session.id == uuid.UUID(session_id)))
            await s.commit()
            return result.rowcount > 0

    async def update_session_state(self, session_id: str, **fields) -> None:
        async with self.session_factory() as s:
            session = await s.get(Session, uuid.UUID(session_id))
            if session:
                for k, v in fields.items():
                    if hasattr(session, k):
                        setattr(session, k, v)
                session.updated_at = datetime.utcnow()
                await s.commit()

    # ── Model Output ────────────────────────────────────────────────────
    async def save_model_output(self, session_id: str, model_id: str, content: str,
                                prompt_tokens: int = 0, completion_tokens: int = 0,
                                latency_ms: int | None = None) -> None:
        async with self.session_factory() as s:
            existing = (await s.execute(select(ModelOutput).where(ModelOutput.session_id == uuid.UUID(session_id), ModelOutput.model_id == model_id))).scalar_one_or_none()
            if existing:
                existing.content = content
                existing.prompt_tokens = prompt_tokens
                existing.completion_tokens = completion_tokens
                if latency_ms:
                    existing.latency_ms = latency_ms
            else:
                s.add(ModelOutput(session_id=uuid.UUID(session_id), model_id=model_id, content=content, prompt_tokens=prompt_tokens, completion_tokens=completion_tokens, latency_ms=latency_ms))
            await s.commit()

    async def get_model_outputs(self, session_id: str) -> dict[str, str]:
        async with self.session_factory() as s:
            rows = (await s.execute(select(ModelOutput).where(ModelOutput.session_id == uuid.UUID(session_id)))).scalars().all()
            return {r.model_id: r.content for r in rows}

    # ── Debate Rounds ───────────────────────────────────────────────────
    async def save_debate_round(self, session_id: str, round_number: int, rebuttals: list) -> None:
        async with self.session_factory() as s:
            s.add(DebateRoundRecord(session_id=uuid.UUID(session_id), round_number=round_number, rebuttals=rebuttals))
            await s.commit()

    async def get_debate_rounds(self, session_id: str) -> list[dict]:
        async with self.session_factory() as s:
            rows = (await s.execute(select(DebateRoundRecord).where(DebateRoundRecord.session_id == uuid.UUID(session_id)))).scalars().all()
            return [{"roundNumber": r.round_number, "rebuttals": r.rebuttals} for r in rows]

    # ── Token Usage ─────────────────────────────────────────────────────
    async def save_token_usage(self, session_id: str, model_id: str,
                               prompt_tokens: int, completion_tokens: int,
                               phase: str = "generation") -> None:
        async with self.session_factory() as s:
            s.add(TokenUsage(session_id=uuid.UUID(session_id), model_id=model_id, prompt_tokens=prompt_tokens, completion_tokens=completion_tokens, phase=phase))
            await s.commit()

    async def get_token_usage(self, session_id: str) -> list[dict]:
        async with self.session_factory() as s:
            rows = (await s.execute(select(TokenUsage).where(TokenUsage.session_id == uuid.UUID(session_id)))).scalars().all()
            return [{"model_id": r.model_id, "prompt_tokens": r.prompt_tokens, "completion_tokens": r.completion_tokens, "phase": r.phase} for r in rows]

    async def get_cost_summary(self, period: str = "day") -> list[dict]:
        async with self.session_factory() as s:
            interval = {"day": "1 day", "week": "7 days", "month": "30 days"}.get(period, "1 day")
            rows = (await s.execute(text(f"SELECT model_id, SUM(prompt_tokens) as pt, SUM(completion_tokens) as ct FROM token_usage WHERE created_at > now() - interval '{interval}' GROUP BY model_id"))).fetchall()
            return [{"model_id": r[0], "prompt_tokens": r[1], "completion_tokens": r[2]} for r in rows]

    # ── Sharing ─────────────────────────────────────────────────────────
    async def create_share(self, session_id: str, expires_at: str | None = None) -> str:
        async with self.session_factory() as s:
            share_id = str(uuid.uuid4())
            exp = datetime.utcnow() + timedelta(days=7) if not expires_at else datetime.fromisoformat(expires_at)
            s.add(Share(id=uuid.UUID(share_id), session_id=uuid.UUID(session_id), expires_at=exp))
            await s.commit()
            return share_id

    async def get_shared_session(self, share_id: str) -> dict | None:
        async with self.session_factory() as s:
            share = await s.get(Share, uuid.UUID(share_id))
            if not share or (share.expires_at and share.expires_at < datetime.utcnow()):
                return None
            return await self.get_session(str(share.session_id))

    async def close(self) -> None:
        await self.engine.dispose()
