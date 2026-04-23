"""
In-memory repository — wraps existing dict-based storage.
Falls back to this when DATABASE_URL is not configured.
"""
import time
from typing import Any


class InMemoryRepository:
    """Mirrors the existing in-memory session storage behavior."""

    def __init__(self):
        self._sessions: dict[str, dict] = {}
        self._token_usage: dict[str, list[dict]] = {}
        self._shares: dict[str, dict] = {}

    async def create_session(self, session_id: str, question: str, mode: str) -> dict:
        session = {
            "id": session_id, "question": question, "mode": mode,
            "state": "idle", "summary": None,
            "debate_mode": None, "debate_strategy": "free", "max_rounds": 1,
            "model_outputs": {}, "debate_rounds": [],
            "metadata": {}, "created_at": time.time(), "updated_at": time.time(),
        }
        self._sessions[session_id] = session
        return session

    async def get_session(self, session_id: str) -> dict | None:
        return self._sessions.get(session_id)

    async def list_sessions(self, page: int = 1, per_page: int = 20, search: str | None = None) -> list[dict]:
        sessions = sorted(self._sessions.values(), key=lambda s: s.get("created_at", 0), reverse=True)
        if search:
            sessions = [s for s in sessions if search.lower() in s.get("question", "").lower()]
        start = (page - 1) * per_page
        return [
            {"id": s["id"], "question": s["question"][:80], "mode": s.get("mode"),
             "model_count": len(s.get("model_outputs", {})),
             "has_debate": len(s.get("debate_rounds", [])) > 0,
             "has_summary": bool(s.get("summary")),
             "created_at": s.get("created_at")}
            for s in sessions[start:start + per_page]
        ]

    async def delete_session(self, session_id: str) -> bool:
        if session_id in self._sessions:
            del self._sessions[session_id]
            self._token_usage.pop(session_id, None)
            return True
        return False

    async def update_session_state(self, session_id: str, **fields) -> None:
        session = self._sessions.get(session_id)
        if session:
            session.update(fields)
            session["updated_at"] = time.time()

    async def save_model_output(self, session_id: str, model_id: str, content: str,
                                prompt_tokens: int = 0, completion_tokens: int = 0,
                                latency_ms: int | None = None) -> None:
        session = self._sessions.get(session_id)
        if session:
            session["model_outputs"][model_id] = content
            session["updated_at"] = time.time()

    async def get_model_outputs(self, session_id: str) -> dict[str, str]:
        session = self._sessions.get(session_id)
        return session.get("model_outputs", {}) if session else {}

    async def save_debate_round(self, session_id: str, round_number: int, rebuttals: list) -> None:
        session = self._sessions.get(session_id)
        if session:
            rounds = session.setdefault("debate_rounds", [])
            rounds.append({"roundNumber": round_number, "rebuttals": rebuttals})
            session["updated_at"] = time.time()

    async def get_debate_rounds(self, session_id: str) -> list[dict]:
        session = self._sessions.get(session_id)
        return session.get("debate_rounds", []) if session else []

    async def save_token_usage(self, session_id: str, model_id: str,
                               prompt_tokens: int, completion_tokens: int,
                               phase: str = "generation") -> None:
        self._token_usage.setdefault(session_id, []).append({
            "model_id": model_id,
            "prompt_tokens": prompt_tokens,
            "completion_tokens": completion_tokens,
            "phase": phase,
            "created_at": time.time(),
        })

    async def get_token_usage(self, session_id: str) -> list[dict]:
        return self._token_usage.get(session_id, [])

    async def get_cost_summary(self, period: str = "day") -> list[dict]:
        return []

    async def create_share(self, session_id: str, expires_at: str | None = None) -> str:
        from uuid import uuid4
        share_id = str(uuid4())
        self._shares[share_id] = {"session_id": session_id, "expires_at": expires_at}
        return share_id

    async def get_shared_session(self, share_id: str) -> dict | None:
        share = self._shares.get(share_id)
        if not share:
            return None
        return self._sessions.get(share["session_id"])

    async def close(self) -> None:
        pass
