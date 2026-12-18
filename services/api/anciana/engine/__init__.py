"""The exercise engine: generates items, scores answers and adapts difficulty without any LLM."""

from .adaptation import Adjustment, DomainState, adapt, consistency, speed_score
from .items import DOMAIN_LABELS, Domain, ExerciseItem, generate
from .scoring import ScoreResult, score

__all__ = [
    "Adjustment",
    "DOMAIN_LABELS",
    "Domain",
    "DomainState",
    "ExerciseItem",
    "ScoreResult",
    "adapt",
    "consistency",
    "generate",
    "score",
    "speed_score",
]
