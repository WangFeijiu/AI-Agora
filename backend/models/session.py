"""
SQLAlchemy ORM models for AI Agora persistence.
"""
from datetime import datetime
from uuid import uuid4

from sqlalchemy import (
    Column, String, Text, Integer, DateTime, ForeignKey,
    JSON, UniqueConstraint, Index, Numeric, Boolean,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import DeclarativeBase, relationship


class Base(DeclarativeBase):
    pass


class Session(Base):
    __tablename__ = "sessions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid4)
    question = Column(Text, nullable=False)
    mode = Column(String(10), default="single")
    state = Column(String(20), default="idle")
    summary = Column(Text)
    debate_mode = Column(String(20))
    debate_strategy = Column(String(20), default="free")
    max_rounds = Column(Integer, default=1)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    model_outputs = relationship("ModelOutput", backref="session", cascade="all, delete-orphan")
    debate_rounds = relationship("DebateRoundRecord", backref="session", cascade="all, delete-orphan")
    token_usages = relationship("TokenUsage", backref="session", cascade="all, delete-orphan")
    shares = relationship("Share", backref="session", cascade="all, delete-orphan")

    __table_args__ = (Index("idx_sessions_created_at", created_at.desc()),)


class ModelOutput(Base):
    __tablename__ = "model_outputs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    session_id = Column(UUID(as_uuid=True), ForeignKey("sessions.id", ondelete="CASCADE"), nullable=False)
    model_id = Column(String(50), nullable=False)
    content = Column(Text)
    prompt_tokens = Column(Integer, default=0)
    completion_tokens = Column(Integer, default=0)
    latency_ms = Column(Integer)
    error = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)

    __table_args__ = (UniqueConstraint("session_id", "model_id"),)


class DebateRoundRecord(Base):
    __tablename__ = "debate_rounds"

    id = Column(Integer, primary_key=True, autoincrement=True)
    session_id = Column(UUID(as_uuid=True), ForeignKey("sessions.id", ondelete="CASCADE"), nullable=False)
    round_number = Column(Integer, nullable=False)
    rebuttals = Column(JSON, default=list)
    created_at = Column(DateTime, default=datetime.utcnow)


class TokenUsage(Base):
    __tablename__ = "token_usage"

    id = Column(Integer, primary_key=True, autoincrement=True)
    session_id = Column(UUID(as_uuid=True), ForeignKey("sessions.id", ondelete="CASCADE"), nullable=False)
    model_id = Column(String(50), nullable=False)
    prompt_tokens = Column(Integer, nullable=False)
    completion_tokens = Column(Integer, nullable=False)
    phase = Column(String(20), default="generation")
    created_at = Column(DateTime, default=datetime.utcnow)

    __table_args__ = (Index("idx_token_usage_session", "session_id"),)


class Share(Base):
    __tablename__ = "shares"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid4)
    session_id = Column(UUID(as_uuid=True), ForeignKey("sessions.id", ondelete="CASCADE"), nullable=False)
    expires_at = Column(DateTime)
    created_at = Column(DateTime, default=datetime.utcnow)


class ModelPricing(Base):
    __tablename__ = "model_pricing"

    id = Column(Integer, primary_key=True, autoincrement=True)
    model_id = Column(String(50), unique=True, nullable=False)
    input_price = Column(Numeric(10, 4), default=0)
    output_price = Column(Numeric(10, 4), default=0)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class HealthHistory(Base):
    __tablename__ = "health_history"

    id = Column(Integer, primary_key=True, autoincrement=True)
    model_id = Column(String(50), nullable=False)
    status = Column(String(20))
    latency_ms = Column(Integer)
    error = Column(Text)
    checked_at = Column(DateTime, default=datetime.utcnow)

    __table_args__ = (Index("idx_health_model_checked", "model_id", checked_at.desc()),)


class PromptTemplate(Base):
    __tablename__ = "prompt_templates"

    id = Column(Integer, primary_key=True, autoincrement=True)
    template_id = Column(String(50), unique=True, nullable=False)
    name = Column(String(100), nullable=False)
    content = Column(Text, nullable=False)
    category = Column(String(20), default="custom")
    description = Column(Text)
    variables = Column(JSON, default=list)
    version = Column(Integer, default=1)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
