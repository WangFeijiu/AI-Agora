"""
辩论编排器单元测试

测试 DebateController、InterruptHandler 和 DebateContextBuilder 的核心功能
"""

import asyncio
import pytest
from unittest.mock import Mock, AsyncMock, patch
import time

from backend.debate import (
    DebateController,
    DebateMode,
    DebateConfig,
    DebateContextBuilder,
    InterruptHandler,
    InterruptSignal
)
from backend.core.scheduler import ConcurrentScheduler
from backend.adapters.base import IModelAdapter, StreamChunk, ModelConfig, ModelProvider


class MockAdapter(IModelAdapter):
    """模拟适配器用于测试"""

    def __init__(self, model_id: str, response_chunks: list):
        config = ModelConfig(
            model_id=model_id,
            provider=ModelProvider.OPENAI,
            api_key="test-key",
            api_endpoint="https://test.com"
        )
        super().__init__(config)
        self.response_chunks = response_chunks

    async def stream_generate(self, messages, context=None):
        """模拟流式生成"""
        for i, chunk_text in enumerate(self.response_chunks):
            await asyncio.sleep(0.01)  # 模拟延迟
            yield StreamChunk(
                model_id=self.model_id,
                chunk=chunk_text,
                token_count=i + 1,
                is_complete=(i == len(self.response_chunks) - 1),
                metadata={}
            )

    async def generate(self, messages, context=None):
        """模拟非流式生成"""
        pass

    async def health_check(self):
        """模拟健康检查"""
        return {"status": "healthy", "latency": 10, "last_check": "2024-01-01"}


class TestDebateContextBuilder:
    """测试上下文构建器"""

    def test_init(self):
        """测试初始化"""
        builder = DebateContextBuilder()
        assert builder.debate_prompt_template is not None
        assert len(builder.model_outputs) == 0

    def test_add_model_output(self):
        """测试添加模型输出"""
        builder = DebateContextBuilder()
        session_id = "test-session"

        builder.add_model_output(
            session_id=session_id,
            model_id="gpt-4",
            content="Test content",
            token_count=10,
            timestamp=time.time()
        )

        outputs = builder.get_session_outputs(session_id)
        assert len(outputs) == 1
        assert outputs[0].model_id == "gpt-4"
        assert outputs[0].content == "Test content"

    def test_build_context(self):
        """测试构建辩论上下文"""
        builder = DebateContextBuilder()
        session_id = "test-session"

        # 添加两个模型的输出
        builder.add_model_output(
            session_id=session_id,
            model_id="gpt-4",
            content="GPT-4 opinion",
            token_count=10,
            timestamp=time.time()
        )

        builder.add_model_output(
            session_id=session_id,
            model_id="claude-3",
            content="Claude opinion",
            token_count=15,
            timestamp=time.time()
        )

        # 构建上下文
        context = builder.build_context(
            session_id=session_id,
            current_model_id="gpt-4",
            round_number=1,
            original_question="Test question?"
        )

        assert context.session_id == session_id
        assert context.round_number == 1
        assert context.current_model_id == "gpt-4"
        assert len(context.opponent_outputs) == 1
        assert context.opponent_outputs[0].model_id == "claude-3"
        assert "Test question?" in context.debate_prompt

    def test_build_context_insufficient_models(self):
        """测试模型数量不足时的错误"""
        builder = DebateContextBuilder()
        session_id = "test-session"

        # 只添加一个模型
        builder.add_model_output(
            session_id=session_id,
            model_id="gpt-4",
            content="GPT-4 opinion",
            token_count=10,
            timestamp=time.time()
        )

        # 应该抛出 ValueError
        with pytest.raises(ValueError, match="至少需要 2 个模型"):
            builder.build_context(
                session_id=session_id,
                current_model_id="gpt-4",
                round_number=1,
                original_question="Test question?"
            )

    def test_get_statistics(self):
        """测试获取统计信息"""
        builder = DebateContextBuilder()
        session_id = "test-session"

        builder.add_model_output(
            session_id=session_id,
            model_id="gpt-4",
            content="Content 1",
            token_count=10,
            timestamp=time.time()
        )

        builder.add_model_output(
            session_id=session_id,
            model_id="claude-3",
            content="Content 2",
            token_count=20,
            timestamp=time.time()
        )

        stats = builder.get_statistics(session_id)
        assert stats["total_models"] == 2
        assert stats["total_tokens"] == 30
        assert stats["average_tokens"] == 15

    def test_clear_session(self):
        """测试清除会话"""
        builder = DebateContextBuilder()
        session_id = "test-session"

        builder.add_model_output(
            session_id=session_id,
            model_id="gpt-4",
            content="Test",
            token_count=10,
            timestamp=time.time()
        )

        assert len(builder.get_session_outputs(session_id)) == 1

        builder.clear_session(session_id)
        assert len(builder.get_session_outputs(session_id)) == 0


class TestInterruptHandler:
    """测试中断处理器"""

    def test_init(self):
        """测试初始化"""
        handler = InterruptHandler()
        assert len(handler._interrupt_flags) == 0
        assert len(handler._interrupt_states) == 0

    def test_register_session(self):
        """测试注册会话"""
        handler = InterruptHandler()
        session_id = "test-session"

        handler.register_session(session_id)
        assert session_id in handler._interrupt_flags
        assert session_id in handler._interrupt_states
        assert not handler.is_interrupted(session_id)

    def test_unregister_session(self):
        """测试注销会话"""
        handler = InterruptHandler()
        session_id = "test-session"

        handler.register_session(session_id)
        handler.unregister_session(session_id)

        assert session_id not in handler._interrupt_flags
        assert session_id not in handler._interrupt_states

    @pytest.mark.asyncio
    async def test_trigger_interrupt(self):
        """测试触发中断"""
        handler = InterruptHandler()
        session_id = "test-session"

        handler.register_session(session_id)

        await handler.trigger_interrupt(
            session_id=session_id,
            signal=InterruptSignal.STOP_CURRENT,
            reason="Test interrupt"
        )

        assert handler.is_interrupted(session_id)
        state = handler.get_state(session_id)
        assert state.signal == InterruptSignal.STOP_CURRENT

    @pytest.mark.asyncio
    async def test_clear_interrupt(self):
        """测试清除中断"""
        handler = InterruptHandler()
        session_id = "test-session"

        handler.register_session(session_id)
        await handler.trigger_interrupt(session_id)

        assert handler.is_interrupted(session_id)

        await handler.clear_interrupt(session_id)
        assert not handler.is_interrupted(session_id)

    @pytest.mark.asyncio
    async def test_interrupt_callback(self):
        """测试中断回调"""
        handler = InterruptHandler()
        session_id = "test-session"
        callback_called = False

        async def callback(event):
            nonlocal callback_called
            callback_called = True
            assert event.session_id == session_id
            assert event.signal == InterruptSignal.STOP_CURRENT

        handler.register_session(session_id)
        handler.register_callback(session_id, callback)

        await handler.trigger_interrupt(
            session_id=session_id,
            signal=InterruptSignal.STOP_CURRENT
        )

        assert callback_called

    def test_save_round(self):
        """测试保存轮次"""
        handler = InterruptHandler()
        session_id = "test-session"

        handler.register_session(session_id)

        handler.save_round(session_id)
        handler.save_round(session_id)

        state = handler.get_state(session_id)
        assert state.saved_rounds == 2


class TestDebateController:
    """测试辩论控制器"""

    @pytest.mark.asyncio
    async def test_sequential_debate(self):
        """测试顺序流辩论"""
        scheduler = ConcurrentScheduler()
        context_builder = DebateContextBuilder()
        interrupt_handler = InterruptHandler()

        controller = DebateController(
            scheduler=scheduler,
            context_builder=context_builder,
            interrupt_handler=interrupt_handler
        )

        # 创建模拟适配器
        adapters = [
            MockAdapter("gpt-4", ["Hello ", "from ", "GPT-4"]),
            MockAdapter("claude-3", ["Hi ", "from ", "Claude"])
        ]

        # 先添加初始输出（模拟首轮生成）
        context_builder.add_model_output(
            session_id="test-session",
            model_id="gpt-4",
            content="Initial GPT-4 response",
            token_count=10,
            timestamp=time.time()
        )

        context_builder.add_model_output(
            session_id="test-session",
            model_id="claude-3",
            content="Initial Claude response",
            token_count=10,
            timestamp=time.time()
        )

        config = DebateConfig(
            mode=DebateMode.SEQUENTIAL,
            max_rounds=1,
            min_models=2,
            enable_interrupt=False
        )

        events = []
        async for event in controller.start_debate(
            session_id="test-session",
            original_question="Test question?",
            adapters=adapters,
            config=config
        ):
            events.append(event)

        # 验证事件
        assert any(e["event"] == "debate:round:start" for e in events)
        assert any(e["event"] == "debate:round:end" for e in events)
        assert any(e["event"] == "model:stream:chunk" for e in events)

    @pytest.mark.asyncio
    async def test_insufficient_models(self):
        """测试模型数量不足"""
        scheduler = ConcurrentScheduler()
        context_builder = DebateContextBuilder()
        interrupt_handler = InterruptHandler()

        controller = DebateController(
            scheduler=scheduler,
            context_builder=context_builder,
            interrupt_handler=interrupt_handler
        )

        adapters = [MockAdapter("gpt-4", ["Test"])]

        config = DebateConfig(
            mode=DebateMode.SEQUENTIAL,
            max_rounds=1,
            min_models=2
        )

        with pytest.raises(ValueError, match="至少需要 2 个模型"):
            async for event in controller.start_debate(
                session_id="test-session",
                original_question="Test?",
                adapters=adapters,
                config=config
            ):
                pass

    def test_get_session_statistics(self):
        """测试获取会话统计"""
        scheduler = ConcurrentScheduler()
        context_builder = DebateContextBuilder()
        interrupt_handler = InterruptHandler()

        controller = DebateController(
            scheduler=scheduler,
            context_builder=context_builder,
            interrupt_handler=interrupt_handler
        )

        # 创建一个会话
        from backend.debate.controller import DebateSession
        session = DebateSession(
            session_id="test-session",
            original_question="Test?",
            participating_models=["gpt-4", "claude-3"],
            config=DebateConfig(mode=DebateMode.SEQUENTIAL),
            rounds=[],
            start_time=time.time()
        )
        controller.sessions["test-session"] = session

        stats = controller.get_session_statistics("test-session")
        assert stats is not None
        assert stats["session_id"] == "test-session"
        assert stats["total_rounds"] == 0


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
