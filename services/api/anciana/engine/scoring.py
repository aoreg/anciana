"""Deterministic scoring of a spoken answer against an item's answer key.

Accuracy is always in [0, 1]. `unknown_words` lists fluency words that are not in the
lexicon, so an LLM judge can be asked about them; everything else needs no LLM.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from . import text
from .items import ExerciseItem
from .lexicon import LEXICON


@dataclass
class ScoreResult:
    accuracy: float
    correct: bool
    detail: dict = field(default_factory=dict)
    unknown_words: list[str] = field(default_factory=list)


def score(item: ExerciseItem, transcript: str) -> ScoreResult:
    scorer = _SCORERS[item.kind]
    result = scorer(item, transcript)
    result.accuracy = round(max(0.0, min(1.0, result.accuracy)), 3)
    return result


def _lcs(a: list[str], b: list[str]) -> int:
    table = [[0] * (len(b) + 1) for _ in range(len(a) + 1)]
    for i, x in enumerate(a):
        for j, y in enumerate(b):
            table[i + 1][j + 1] = table[i][j] + 1 if x == y else max(table[i][j + 1], table[i + 1][j])
    return table[-1][-1]


def _word_recall(item: ExerciseItem, transcript: str) -> ScoreResult:
    expected = [text.singular(w) for w in item.answer["words"]]
    said = text.content_words(transcript)
    recalled_in_order: list[str] = []
    for w in said:
        if w in expected and w not in recalled_in_order:
            recalled_in_order.append(w)
    intrusions = sorted({w for w in said if w not in expected and len(w) > 2})
    recall = len(recalled_in_order) / len(expected)
    accuracy = recall
    order = None
    if item.answer.get("in_order") and recalled_in_order:
        order = _lcs(recalled_in_order, expected) / len(expected)
        accuracy = 0.6 * recall + 0.4 * order
    return ScoreResult(
        accuracy=accuracy,
        correct=len(recalled_in_order) == len(expected),
        detail={
            "recalled": recalled_in_order,
            "missed": [w for w in expected if w not in recalled_in_order],
            "intrusions": intrusions,
            "order_score": order,
        },
    )


def _count_targets(item: ExerciseItem, transcript: str) -> ScoreResult:
    expected = item.answer["count"]
    numbers = text.extract_numbers(transcript)
    if not numbers:
        return ScoreResult(0.0, False, {"heard": None, "expected": expected})
    heard = int(numbers[-1])  # people often self-correct: "three... no, four"
    diff = abs(heard - expected)
    accuracy = 1.0 if diff == 0 else 0.5 if diff == 1 else 0.0
    return ScoreResult(accuracy, diff == 0, {"heard": heard, "expected": expected})


def _money(item: ExerciseItem, transcript: str) -> ScoreResult:
    expected = float(item.answer["money"])
    heard = text.extract_money(transcript)
    if heard is None:
        return ScoreResult(0.0, False, {"heard": None, "expected": expected})
    diff = abs(heard - expected)
    accuracy = 1.0 if diff < 0.01 else 0.5 if diff <= 1 else 0.0
    return ScoreResult(accuracy, diff < 0.01, {"heard": heard, "expected": expected})


def _time(item: ExerciseItem, transcript: str) -> ScoreResult:
    expected = tuple(item.answer["time"])
    heard = text.extract_time(transcript)
    if heard is None:
        return ScoreResult(0.0, False, {"heard": None, "expected": list(expected)})
    minutes = lambda t: (t[0] % 12) * 60 + t[1]  # noqa: E731
    diff = abs(minutes(heard) - minutes(expected))
    diff = min(diff, 720 - diff)
    accuracy = 1.0 if diff == 0 else 0.5 if diff <= 5 else 0.0
    return ScoreResult(accuracy, diff == 0, {"heard": list(heard), "expected": list(expected)})


def _yes_no(item: ExerciseItem, transcript: str) -> ScoreResult:
    heard = text.yes_no(transcript)
    expected = item.answer["yes"]
    correct = heard is not None and heard == expected
    return ScoreResult(1.0 if correct else 0.0, correct, {"heard": heard, "expected": expected})


def _choice(item: ExerciseItem, transcript: str) -> ScoreResult:
    options = item.answer["options"]
    words = text.tokens(transcript)
    mentioned = [w for w in words if w in options]
    heard = mentioned[-1] if mentioned else None
    correct = heard == item.answer["choice"]
    return ScoreResult(1.0 if correct else 0.0, correct, {"heard": heard, "expected": item.answer["choice"]})


def _number(item: ExerciseItem, transcript: str) -> ScoreResult:
    expected = item.answer["number"]
    numbers = text.extract_numbers(transcript)
    heard = int(numbers[-1]) if numbers else None
    correct = heard == expected
    return ScoreResult(1.0 if correct else 0.0, correct, {"heard": heard, "expected": expected})


_STOP = {
    "and",
    "the",
    "a",
    "an",
    "um",
    "uh",
    "er",
    "erm",
    "hmm",
    "oh",
    "like",
    "some",
    "also",
    "then",
    "more",
    "another",
    "one",
    "i",
    "think",
    "that",
    "s",
    "of",
    "okay",
    "ok",
    "well",
    "let",
    "me",
    "see",
    "what",
    "else",
    "maybe",
    "how",
    "about",
    "there",
    "is",
}


def fluency_words(category: str, transcript: str) -> tuple[list[str], list[str]]:
    """Split a fluency answer into (valid unique words, words the lexicon doesn't know)."""
    toks = [t for t in text.tokens(transcript)]
    valid: list[str] = []
    unknown: list[str] = []
    if category.startswith("letter_"):
        letter = category[-1]
        for t in toks:
            w = text.singular(t)
            if t in _STOP or len(t) < 3:
                continue
            if t.startswith(letter) and w not in valid:
                valid.append(w)
        return valid, unknown
    lexicon = LEXICON[category]
    i = 0
    while i < len(toks):
        two = f"{toks[i]} {toks[i + 1]}" if i + 1 < len(toks) else None
        if two and (two in lexicon or text.singular(two) in lexicon):
            w = text.singular(two) if text.singular(two) in lexicon else two
            if w not in valid:
                valid.append(w)
            i += 2
            continue
        t = toks[i]
        w = text.singular(t)
        if t in lexicon or w in lexicon:
            key = w if w in lexicon else t
            if key not in valid:
                valid.append(key)
        elif t not in _STOP and len(t) > 2 and w not in unknown:
            unknown.append(w)
        i += 1
    return valid, unknown


def _fluency(item: ExerciseItem, transcript: str) -> ScoreResult:
    valid, unknown = fluency_words(item.answer["category"], transcript)
    target = item.answer["target"]
    return ScoreResult(
        accuracy=len(valid) / target,
        correct=len(valid) >= target,
        detail={"valid": valid, "count": len(valid), "target": target},
        unknown_words=unknown,
    )


def rescore_fluency(item: ExerciseItem, result: ScoreResult, accepted: list[str]) -> ScoreResult:
    """Add words an LLM judge accepted, then recompute accuracy."""
    valid = result.detail["valid"] + [w for w in accepted if w not in result.detail["valid"]]
    target = item.answer["target"]
    return ScoreResult(
        accuracy=round(min(1.0, len(valid) / target), 3),
        correct=len(valid) >= target,
        detail={**result.detail, "valid": valid, "count": len(valid), "judge_accepted": accepted},
        unknown_words=[w for w in result.unknown_words if w not in accepted],
    )


_SCORERS = {
    "word_recall": _word_recall,
    "word_recall_delayed": _word_recall,
    "count_targets": _count_targets,
    "shopping_change": _money,
    "budget_multistep": _money,
    "time_planning": _time,
    "letter_imagery": _yes_no,
    "clock_direction": _choice,
    "direction_turns": _choice,
    "clock_minute_hand": _number,
    "verbal_fluency": _fluency,
}
