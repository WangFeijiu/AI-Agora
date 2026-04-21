"""
汇总服务
封装 SummaryAggregator + SummaryPromptInjector + StructuredParser
"""
import logging
from typing import Dict, List, Any, Optional

from ..summary.aggregator import SummaryAggregator, ModelOutput
from ..summary.prompt_injector import SummaryPromptInjector
from ..summary.parser import StructuredParser
from ..adapters.base import IModelAdapter

logger = logging.getLogger(__name__)


class SummaryService:
    def __init__(self):
        self.aggregator = SummaryAggregator()
        self.prompt_injector = SummaryPromptInjector()
        self.parser = StructuredParser()

    def collect_outputs(
        self,
        session_id: str,
        model_outputs: Dict[str, str],
        debate_rounds: Optional[List[Dict]] = None
    ):
        self.aggregator.clear_session(session_id)
        for model_id, content in model_outputs.items():
            self.aggregator.add_output(
                session_id=session_id,
                model_id=model_id,
                content=content,
                token_count=len(content),
                round_number=0
            )
        if debate_rounds:
            for round_idx, round_data in enumerate(debate_rounds, 1):
                rebuttals = round_data.get("rebuttals", [])
                for r in rebuttals:
                    self.aggregator.add_output(
                        session_id=session_id,
                        model_id=r.get("model_id", ""),
                        content=r.get("content", ""),
                        token_count=len(r.get("content", "")),
                        round_number=round_idx
                    )

    async def generate_summary(
        self,
        session_id: str,
        question: str,
        model_outputs: Dict[str, str],
        debate_rounds: Optional[List[Dict]] = None,
        summarizer_adapter: Optional[IModelAdapter] = None,
        summarizer_model_id: Optional[str] = None
    ) -> Dict[str, Any]:
        self.collect_outputs(session_id, model_outputs, debate_rounds)
        self.aggregator.set_question(session_id, question)

        aggregated = self.aggregator.aggregate(session_id)
        prompt_data = self.prompt_injector.inject(session_id, aggregated)

        if not summarizer_adapter:
            return {"error": "No summarizer adapter configured"}

        response = await summarizer_adapter.generate(prompt_data.prompt)

        parsed = self.parser.parse(session_id, response.content)
        validation = self.parser.validate(session_id)

        return {
            "raw_summary": response.content,
            "parsed": parsed.to_dict() if parsed else None,
            "quality_score": validation.get("quality_score", 0),
            "model_id": summarizer_model_id,
            "sections_found": validation.get("sections_found", [])
        }
