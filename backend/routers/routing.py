"""
Smart model routing — recommend model combinations based on question type
"""
from fastapi import APIRouter, Request
from pydantic import BaseModel

router = APIRouter()

# Keyword-based question classification
CATEGORY_KEYWORDS: dict[str, list[str]] = {
    "technical": ["代码", "编程", "架构", "API", "bug", "技术", "算法", "数据库", "系统", "部署",
                   "code", "programming", "architecture", "debug", "software", "python", "javascript"],
    "business":  ["市场", "商业模式", "投资", "营销", "竞争", "财务", "运营", "增长", "ROI",
                   "market", "business", "strategy", "investment", "revenue"],
    "creative":  ["创意", "设计", "文案", "故事", "品牌", "用户体验", "色彩", "美学",
                   "creative", "design", "writing", "story", "UX", "brand"],
    "academic":  ["论文", "研究", "理论", "实验", "数据", "分析", "统计", "文献", "综述",
                   "research", "paper", "theory", "experiment", "analysis", "study"],
}

# Recommended model combos per category (model IDs from registry)
CATEGORY_MODELS: dict[str, list[str]] = {
    "technical": ["claude-sonnet-4-6", "gpt-5.4", "kimi-k2-thinking"],
    "business":  ["claude-opus-4-6", "gpt-5.4", "MiniMax-M2.5-highspeed"],
    "creative":  ["claude-opus-4-6-thinking", "glm-4-flash", "MiniMax-M2.5-highspeed"],
    "academic":  ["claude-opus-4-6", "kimi-k2-thinking", "gpt-5.4"],
    "general":   ["glm-4-flash", "MiniMax-M2.5-highspeed", "claude-sonnet-4-6"],
}


class RecommendRequest(BaseModel):
    question: str


@router.post("/api/routing/recommend")
async def recommend_models(req: RecommendRequest, request: Request):
    """Classify question and recommend model combinations."""
    available = set(request.app.state.session_svc.scaler.adapters.keys())
    q = req.question.lower()

    # Score each category by keyword match
    scores: dict[str, int] = {}
    for cat, keywords in CATEGORY_KEYWORDS.items():
        scores[cat] = sum(1 for kw in keywords if kw.lower() in q)

    # Pick highest scoring category (or "general" if no match)
    best = max(scores, key=scores.get) if max(scores.values()) > 0 else "general"
    recommended = [m for m in CATEGORY_MODELS.get(best, []) if m in available]

    # Fallback: if no recommended models available, pick any 3
    if not recommended:
        recommended = list(available)[:3]

    return {
        "category": best,
        "confidence": scores.get(best, 0),
        "recommendedModels": recommended,
        "allCategories": {cat: {"score": sc, "models": [m for m in CATEGORY_MODELS.get(cat, []) if m in available]}
                          for cat, sc in scores.items()},
    }
