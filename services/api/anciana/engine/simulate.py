"""Generate plausible spoken answers for an item: used for demo data, tests and demo hint chips."""

from __future__ import annotations

import random

from .items import ExerciseItem
from .lexicon import LEXICON

_NUMBER_WORDS = [
    "zero",
    "one",
    "two",
    "three",
    "four",
    "five",
    "six",
    "seven",
    "eight",
    "nine",
    "ten",
    "eleven",
    "twelve",
]

_LETTER_WORDS = {
    "f": [
        "fish",
        "fork",
        "family",
        "flower",
        "farm",
        "friend",
        "fire",
        "feather",
        "fence",
        "fog",
        "fruit",
        "funny",
        "forest",
        "flag",
        "fox",
    ],
    "s": [
        "sun",
        "salt",
        "sister",
        "summer",
        "spoon",
        "snow",
        "street",
        "song",
        "stone",
        "sugar",
        "seed",
        "ship",
        "smile",
        "sock",
        "storm",
    ],
    "b": [
        "ball",
        "bread",
        "boat",
        "brother",
        "book",
        "bird",
        "bridge",
        "button",
        "basket",
        "blue",
        "bell",
        "bottle",
        "butter",
        "baby",
        "beach",
    ],
}


def sample_answer(item: ExerciseItem, correct: bool = True, rng: random.Random | None = None) -> str:
    rng = rng or random.Random()
    a = item.answer
    kind = item.kind
    if kind in ("word_recall", "word_recall_delayed"):
        words = list(a["words"])
        if not correct:
            words = words[: max(1, len(words) - max(2, len(words) // 3))]
            if not a.get("in_order"):
                rng.shuffle(words)
        return "Let me think... " + ", ".join(words)
    if kind == "count_targets":
        n = a["count"] if correct else a["count"] + rng.choice([-1, 1, 2])
        return f"I counted {max(0, n)}."
    if kind in ("shopping_change", "budget_multistep"):
        money = a["money"] if correct else a["money"] + rng.choice([-2, 1, 3])
        return f"That leaves {money} dollars."
    if kind == "time_planning":
        hour, minute = a["time"]
        if not correct:
            minute = (minute + 15) % 60
        return f"I should leave at {hour}:{minute:02d}."
    if kind == "letter_imagery":
        return "Yes, it does." if a["yes"] == correct else "No, it doesn't."
    if kind in ("clock_direction", "direction_turns"):
        choice = a["choice"] if correct else rng.choice([o for o in a["options"] if o != a["choice"]])
        return f"I think it's {choice}."
    if kind == "clock_minute_hand":
        n = a["number"] if correct else (a["number"] % 12) + 1
        return f"The {_NUMBER_WORDS[n] if n < len(_NUMBER_WORDS) else n}."
    if kind == "verbal_fluency":
        category = a["category"]
        pool = (
            _LETTER_WORDS[category[-1]]
            if category.startswith("letter_")
            else sorted(w for w in LEXICON[category] if " " not in w)
        )
        count = a["target"] if correct else max(1, a["target"] // 2)
        return "Um, " + ", ".join(rng.sample(pool, min(count, len(pool))))
    raise ValueError(f"no sample answer for {kind}")


def demo_hints(item: ExerciseItem) -> list[str]:
    """Two tappable answers for typed demos: one right, one wrong."""
    rng = random.Random(item.id)
    right = sample_answer(item, True, rng)
    wrong = sample_answer(item, False, rng)
    return [right, wrong] if rng.random() < 0.5 else [wrong, right]
