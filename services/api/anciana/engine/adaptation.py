"""Adaptive difficulty and the three performance metrics: speed, accuracy, consistency.

Difficulty uses a per-domain staircase, a rule clinicians can follow by hand:
two strong attempts in a row move the level up one, one weak attempt moves it down one.
An attempt is strong when it is accurate *and* answered within the expected time.
"""

from __future__ import annotations

import statistics
from dataclasses import dataclass

from .items import MAX_LEVEL, MIN_LEVEL

STRONG_ACCURACY = 0.8
WEAK_ACCURACY = 0.5
STREAK_TO_LEVEL_UP = 2
CONSISTENCY_WINDOW = 10


@dataclass
class DomainState:
    level: int = 1
    streak: int = 0
    """Consecutive strong attempts at the current level."""


@dataclass
class Adjustment:
    old_level: int
    new_level: int
    reason: str

    @property
    def changed(self) -> bool:
        return self.old_level != self.new_level


def is_slow(latency_s: float | None, expected_latency_s: float) -> bool:
    return latency_s is not None and latency_s > expected_latency_s * 2


def adapt(state: DomainState, accuracy: float, latency_s: float | None, expected_latency_s: float) -> Adjustment:
    """Update `state` in place after one attempt and report what changed."""
    old = state.level
    if accuracy < WEAK_ACCURACY:
        state.level = max(MIN_LEVEL, state.level - 1)
        state.streak = 0
        reason = "weak attempt: easier next time"
    elif accuracy >= STRONG_ACCURACY and not is_slow(latency_s, expected_latency_s):
        state.streak += 1
        if state.streak >= STREAK_TO_LEVEL_UP:
            state.level = min(MAX_LEVEL, state.level + 1)
            state.streak = 0
            reason = "two strong attempts: harder next time"
        else:
            reason = "strong attempt: one more to level up"
    else:
        state.streak = 0
        if accuracy >= STRONG_ACCURACY:
            reason = "accurate but slow: same level"
        else:
            reason = "partly right: same level"
    return Adjustment(old, state.level, reason)


def consistency(latencies: list[float]) -> float | None:
    """How steady response times are over the last few answers: 1 minus their coefficient of
    variation, so 1.0 is perfectly even pacing. Response-time variability is a standard marker
    in cognitive assessment and, unlike accuracy, is not churned by the difficulty staircase
    (which deliberately keeps accuracy hovering around its threshold)."""
    window = [v for v in latencies[-CONSISTENCY_WINDOW:] if v > 0]
    if len(window) < 3:
        return None
    cv = statistics.pstdev(window) / statistics.mean(window)
    return round(max(0.0, 1.0 - cv), 3)


def speed_score(latency_s: float | None, expected_latency_s: float) -> float | None:
    """1.0 at or under the expected response time, falling to 0 at three times it."""
    if latency_s is None:
        return None
    if latency_s <= expected_latency_s:
        return 1.0
    return round(max(0.0, 1.0 - (latency_s - expected_latency_s) / (2 * expected_latency_s)), 3)


def fatigue_detected(recent_latencies: list[float], baseline_latencies: list[float]) -> bool:
    """True when the last three answers are much slower than the session's first three."""
    if len(recent_latencies) < 3 or len(baseline_latencies) < 3:
        return False
    return statistics.mean(recent_latencies[-3:]) > 1.6 * statistics.mean(baseline_latencies[:3])
