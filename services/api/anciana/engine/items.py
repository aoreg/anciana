"""Exercise item generators, one per cognitive domain, each with difficulty levels 1-10.

Every item carries its own answer key, so scoring never depends on the LLM. The LLM
only rephrases `script` warmly, and must keep every word in `required_terms`.
"""

from __future__ import annotations

import random
import uuid
from dataclasses import asdict, dataclass, field
from enum import StrEnum

MIN_LEVEL = 1
MAX_LEVEL = 10


class Domain(StrEnum):
    MEMORY = "memory"
    ATTENTION = "attention"
    EXECUTIVE = "executive"
    LANGUAGE = "language"
    VISUAL = "visual"


DOMAIN_LABELS = {
    Domain.MEMORY: "Memory",
    Domain.ATTENTION: "Attention",
    Domain.EXECUTIVE: "Executive function",
    Domain.LANGUAGE: "Language",
    Domain.VISUAL: "Visual processing",
}


@dataclass
class ExerciseItem:
    domain: Domain
    level: int
    kind: str
    script: str
    """Canonical wording of the prompt. The LLM may rephrase it but never change its facts."""
    answer: dict
    """Answer key used by the scorer. Never shown to the LLM verbatim as an answer."""
    required_terms: list[str] = field(default_factory=list)
    setup_script: str | None = None
    """For delayed memory items: what to say first, before an intervening exercise."""
    time_limit_s: int | None = None
    expected_latency_s: float = 8.0
    id: str = field(default_factory=lambda: uuid.uuid4().hex)

    def to_dict(self) -> dict:
        data = asdict(self)
        data["domain"] = self.domain.value
        return data

    @classmethod
    def from_dict(cls, data: dict) -> ExerciseItem:
        return cls(**{**data, "domain": Domain(data["domain"])})


def _clamp(level: int) -> int:
    return max(MIN_LEVEL, min(MAX_LEVEL, level))


# ---------------------------------------------------------------- memory

_MEMORY_POOLS = {
    "grocery": [
        "apple",
        "bread",
        "milk",
        "carrot",
        "cheese",
        "butter",
        "lemon",
        "rice",
        "honey",
        "onion",
        "tomato",
        "pepper",
        "yogurt",
        "orange",
        "flour",
        "salmon",
    ],
    "household": [
        "lamp",
        "pillow",
        "kettle",
        "mirror",
        "blanket",
        "candle",
        "basket",
        "clock",
        "towel",
        "spoon",
        "chair",
        "curtain",
        "vase",
        "broom",
    ],
    "nature": [
        "river",
        "maple",
        "robin",
        "pebble",
        "meadow",
        "cloud",
        "tulip",
        "acorn",
        "harbor",
        "valley",
        "sparrow",
        "willow",
        "canoe",
        "lantern",
    ],
}


def memory_item(level: int, rng: random.Random) -> ExerciseItem:
    level = _clamp(level)
    count = 2 + (level + 1) // 2  # 3 words at level 1, 7 at level 10
    delayed = level >= 6  # from level 6, another exercise comes in between
    in_order = level >= 9
    if level <= 4:
        pool = rng.choice(list(_MEMORY_POOLS.values()))
        words = rng.sample(pool, count)
    else:  # mixed categories are harder to chunk
        mixed = sorted({w for pool in _MEMORY_POOLS.values() for w in pool})
        words = rng.sample(mixed, count)
    word_list = ", ".join(words[:-1]) + f", and {words[-1]}"
    order_note = " in the same order" if in_order else ""
    if delayed:
        setup = (
            f"I'm going to tell you {count} words to remember for a little later: "
            f"{word_list}. Please say them back once now so they stick."
        )
        script = f"Earlier I gave you {count} words to remember. Can you tell me them{order_note}?"
        return ExerciseItem(
            domain=Domain.MEMORY,
            level=level,
            kind="word_recall_delayed",
            setup_script=setup,
            script=script,
            answer={"words": words, "in_order": in_order},
            required_terms=[str(count)],
            expected_latency_s=6.0,
        )
    script = (
        f"Let's exercise your memory. Here are {count} words: {word_list}. Can you repeat them back to me{order_note}?"
    )
    return ExerciseItem(
        domain=Domain.MEMORY,
        level=level,
        kind="word_recall",
        script=script,
        answer={"words": words, "in_order": in_order},
        required_terms=words,
        expected_latency_s=5.0,
    )


# ---------------------------------------------------------------- attention

_ATTENTION_SETS = [
    # (target category, targets, distractors) - later sets have closer distractors
    (
        "animals",
        ["dog", "horse", "rabbit", "goat", "duck", "cat", "sheep", "mouse"],
        ["table", "window", "pencil", "shoe", "bottle", "garden", "button", "ladder"],
    ),
    (
        "colours",
        ["red", "blue", "green", "yellow", "purple", "orange", "pink", "brown"],
        ["car", "spoon", "door", "paper", "boat", "glove", "brick", "chair"],
    ),
    (
        "fruits",
        ["apple", "pear", "plum", "grape", "peach", "mango", "cherry", "banana"],
        ["carrot", "potato", "celery", "onion", "pea", "lettuce", "corn", "turnip"],
    ),
    (
        "birds",
        ["robin", "eagle", "crow", "owl", "sparrow", "pigeon", "swan", "goose"],
        ["bat", "bee", "moth", "squirrel", "butterfly", "dragonfly", "fox", "beetle"],
    ),
]


def attention_item(level: int, rng: random.Random) -> ExerciseItem:
    level = _clamp(level)
    length = 5 + level  # 6 words at level 1, 15 at level 10
    targets_n = max(1, min(5, 1 + level // 2 + rng.randint(-1, 1)))
    set_index = min(len(_ATTENTION_SETS) - 1, (level - 1) // 3 + rng.randint(0, 1))
    category, target_pool, distractor_pool = _ATTENTION_SETS[set_index]
    targets = rng.sample(target_pool, targets_n)
    distractors = [rng.choice(distractor_pool) for _ in range(length - targets_n)]
    words = targets + distractors
    rng.shuffle(words)
    sequence = ", ".join(words)
    script = (
        f"Listen carefully and count how many {category} you hear. Ready? {sequence}. How many {category} did you hear?"
    )
    return ExerciseItem(
        domain=Domain.ATTENTION,
        level=level,
        kind="count_targets",
        script=script,
        answer={"count": targets_n, "targets": targets, "category": category},
        required_terms=words,
        expected_latency_s=4.0,
    )


# ---------------------------------------------------------------- executive function

_PRICES = {
    "loaf of bread": 3,
    "carton of milk": 4,
    "dozen eggs": 5,
    "bag of apples": 6,
    "jar of jam": 7,
    "box of tea": 8,
    "block of cheese": 9,
}


def _money(dollars: float) -> str:
    if float(dollars).is_integer():
        return f"{int(dollars)} dollars"
    return f"{int(dollars)} dollars and {round((dollars % 1) * 100)} cents"


def _time_str(hour: int, minute: int) -> str:
    return f"{hour}:{minute:02d}"


def executive_item(level: int, rng: random.Random) -> ExerciseItem:
    level = _clamp(level)
    if level <= 3:
        items = rng.sample(list(_PRICES.items()), 2 if level < 3 else 3)
        total = sum(p for _, p in items)
        wallet = 20 if total < 18 else 30
        names = ", ".join(f"a {n} for {_money(p)}" for n, p in items)
        script = (
            f"Let's do some planning. You go to the store with {_money(wallet)} "
            f"and buy {names}. How much money do you have left?"
        )
        return ExerciseItem(
            domain=Domain.EXECUTIVE,
            level=level,
            kind="shopping_change",
            script=script,
            answer={"money": wallet - total},
            required_terms=[str(wallet)] + [str(p) for _, p in items],
            expected_latency_s=12.0,
        )
    if level <= 6:
        hour = rng.randint(1, 5)
        minute = rng.choice([0, 15, 30, 45])
        travel = rng.choice([20, 25, 30, 35, 40, 45, 50]) + (5 * (level - 4))
        start = hour * 60 + minute - travel
        leave = ((start // 60 - 1) % 12 + 1, start % 60)
        script = (
            f"Your doctor's appointment is at {_time_str(hour, minute)}. "
            f"It takes {travel} minutes to get there. What time should you leave?"
        )
        return ExerciseItem(
            domain=Domain.EXECUTIVE,
            level=level,
            kind="time_planning",
            script=script,
            answer={"time": list(leave)},
            required_terms=[str(travel)],
            expected_latency_s=14.0,
        )
    # Levels 7-10: multi-step budget with a discount
    count = 2 + (level - 7) // 2
    items = rng.sample(list(_PRICES.items()), count + 1)
    quantity_item = items[0]
    qty = rng.randint(2, 3)
    others = items[1:]
    discount = 2 if level >= 9 else 0
    total = quantity_item[1] * qty + sum(p for _, p in others) - discount
    wallet = (total // 10 + 1) * 10 + rng.choice([0, 10])
    parts = [f"{qty} of the {quantity_item[0]} at {_money(quantity_item[1])} each"]
    parts += [f"a {n} for {_money(p)}" for n, p in others]
    coupon = f" You also have a coupon for {_money(discount)} off." if discount else ""
    script = (
        f"Here's a harder one. You have {_money(wallet)}. You buy {', '.join(parts)}.{coupon} How much money is left?"
    )
    return ExerciseItem(
        domain=Domain.EXECUTIVE,
        level=level,
        kind="budget_multistep",
        script=script,
        answer={"money": wallet - total},
        required_terms=[str(wallet), str(qty)],
        expected_latency_s=20.0,
    )


# ---------------------------------------------------------------- language

FLUENCY_CATEGORIES: list[tuple[str, int]] = [
    # (category key, minimum level)
    ("animals", 1),
    ("fruits", 1),
    ("kitchen", 3),
    ("clothing", 4),
    ("vegetables", 5),
    ("jobs", 6),
    ("letter_f", 7),
    ("letter_s", 8),
    ("letter_b", 9),
]

CATEGORY_PROMPTS = {
    "animals": "animals",
    "fruits": "fruits",
    "kitchen": "things you find in a kitchen",
    "clothing": "pieces of clothing",
    "vegetables": "vegetables",
    "jobs": "jobs or professions",
    "letter_f": "words that start with the letter F",
    "letter_s": "words that start with the letter S",
    "letter_b": "words that start with the letter B",
}


def language_item(level: int, rng: random.Random) -> ExerciseItem:
    level = _clamp(level)
    options = [c for c, min_level in FLUENCY_CATEGORIES if min_level <= level]
    # Prefer the hardest few categories available at this level
    category = rng.choice(options[-3:])
    target = 3 + level  # 4 words at level 1, 13 at level 10
    prompt = CATEGORY_PROMPTS[category]
    script = (
        f"Now a word game. Name as many {prompt} as you can. "
        f"Try for {target}. Take your time, and go whenever you're ready."
    )
    return ExerciseItem(
        domain=Domain.LANGUAGE,
        level=level,
        kind="verbal_fluency",
        script=script,
        answer={"category": category, "target": target},
        required_terms=[str(target)],
        time_limit_s=60,
        expected_latency_s=5.0,
    )


# ---------------------------------------------------------------- visual processing

_CURVED = set("BCDGJOPQRSU")
_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
_DIRECTIONS = ["north", "east", "south", "west"]
_TURNS = {"right": 1, "left": -1, "around": 2}


def visual_item(level: int, rng: random.Random) -> ExerciseItem:
    level = _clamp(level)
    if level <= 3:
        letter = rng.choice(_LETTERS)
        script = f"Picture the capital letter {letter} in your mind. Does it have any curved lines? Yes or no?"
        return ExerciseItem(
            domain=Domain.VISUAL,
            level=level,
            kind="letter_imagery",
            script=script,
            answer={"yes": letter in _CURVED},
            required_terms=[letter],
            expected_latency_s=6.0,
        )
    if level <= 6:
        hour = rng.randint(1, 12)
        positions = {12: "up", 3: "right", 6: "down", 9: "left"}
        if level <= 4:
            hour = rng.choice(list(positions))
            script = (
                f"Imagine a clock showing {hour} o'clock. Which way is the short hour "
                f"hand pointing: up, down, left, or right?"
            )
            return ExerciseItem(
                domain=Domain.VISUAL,
                level=level,
                kind="clock_direction",
                script=script,
                answer={"choice": positions[hour], "options": ["up", "down", "left", "right"]},
                required_terms=[str(hour)],
                expected_latency_s=7.0,
            )
        minute = rng.choice([15, 30, 45])
        minute_number = minute // 5
        script = f"Imagine a clock showing {hour}:{minute:02d}. Which number is the long minute hand pointing at?"
        return ExerciseItem(
            domain=Domain.VISUAL,
            level=level,
            kind="clock_minute_hand",
            script=script,
            answer={"number": minute_number},
            required_terms=[f"{hour}:{minute:02d}"],
            expected_latency_s=8.0,
        )
    turn_count = level - 5  # 2 turns at level 7, 5 at level 10
    start = rng.choice(_DIRECTIONS)
    turns = [rng.choice(list(_TURNS)) for _ in range(turn_count)]
    heading = _DIRECTIONS.index(start)
    for t in turns:
        heading = (heading + _TURNS[t]) % 4
    steps = ", then ".join("turn around" if t == "around" else f"turn {t}" for t in turns)
    script = f"Picture yourself standing in a park, facing {start}. You {steps}. Which direction are you facing now?"
    return ExerciseItem(
        domain=Domain.VISUAL,
        level=level,
        kind="direction_turns",
        script=script,
        answer={"choice": _DIRECTIONS[heading], "options": _DIRECTIONS},
        required_terms=[start] + list(dict.fromkeys(turns)),
        expected_latency_s=10.0,
    )


GENERATORS = {
    Domain.MEMORY: memory_item,
    Domain.ATTENTION: attention_item,
    Domain.EXECUTIVE: executive_item,
    Domain.LANGUAGE: language_item,
    Domain.VISUAL: visual_item,
}


def generate(domain: Domain, level: int, rng: random.Random | None = None) -> ExerciseItem:
    return GENERATORS[domain](level, rng or random.Random())
