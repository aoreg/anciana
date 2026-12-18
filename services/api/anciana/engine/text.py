"""Helpers that turn a speech transcript into comparable tokens, numbers, money and times.

Speech-to-text output is messy ("um, I think it's seven fifty?"), so every scorer
goes through these functions instead of comparing raw strings.
"""

from __future__ import annotations

import re

_FILLERS = {
    "um",
    "uh",
    "erm",
    "hmm",
    "er",
    "ah",
    "like",
    "well",
    "so",
    "okay",
    "ok",
    "oh",
    "i",
    "think",
    "its",
    "it's",
    "is",
    "the",
    "a",
    "an",
    "and",
    "maybe",
    "that",
    "was",
    "there",
    "were",
    "are",
    "answer",
    "my",
    "dear",
    "let",
    "me",
    "see",
}

_UNITS = {
    "zero": 0,
    "oh": 0,
    "one": 1,
    "two": 2,
    "three": 3,
    "four": 4,
    "five": 5,
    "six": 6,
    "seven": 7,
    "eight": 8,
    "nine": 9,
    "ten": 10,
    "eleven": 11,
    "twelve": 12,
    "thirteen": 13,
    "fourteen": 14,
    "fifteen": 15,
    "sixteen": 16,
    "seventeen": 17,
    "eighteen": 18,
    "nineteen": 19,
}
_TENS = {
    "twenty": 20,
    "thirty": 30,
    "forty": 40,
    "fifty": 50,
    "sixty": 60,
    "seventy": 70,
    "eighty": 80,
    "ninety": 90,
}


def normalize(text: str) -> str:
    """Lowercase, unify dashes and apostrophes, and strip punctuation except ':' '.' '$'."""
    text = text.lower().replace("’", "'").replace("-", " ")
    text = re.sub(r"[^a-z0-9:.$' ]+", " ", text)
    text = re.sub(r"(?<!\d)\.|\.(?!\d)", " ", text)  # keep decimal points only
    return re.sub(r"\s+", " ", text).strip()


def tokens(text: str) -> list[str]:
    return [t.strip("'") for t in normalize(text).split() if t.strip("'")]


def singular(word: str) -> str:
    """Very small stemmer: good enough to match 'apples' to 'apple', 'cherries' to 'cherry'."""
    if len(word) > 4 and word.endswith("ies"):
        return word[:-3] + "y"
    if len(word) > 4 and word.endswith(("ches", "shes", "sses", "xes", "oes")):
        return word[:-2]
    if len(word) > 3 and word.endswith("s") and not word.endswith("ss"):
        return word[:-1]
    return word


def content_words(text: str) -> list[str]:
    return [singular(t) for t in tokens(text) if t not in _FILLERS]


def _words_to_numbers(words: list[str]) -> list[int]:
    """Convert spoken number words into integers: 'twenty five' -> 25, 'one hundred' -> 100."""
    out: list[int] = []
    current: int | None = None
    for w in words:
        if w in _UNITS:
            if current is not None and current % 10 == 0 and current >= 20 and _UNITS[w] < 10:
                current += _UNITS[w]
            else:
                if current is not None:
                    out.append(current)
                current = _UNITS[w]
        elif w in _TENS:
            if current is not None:
                out.append(current)
            current = _TENS[w]
        elif w == "hundred" and current is not None:
            current *= 100
        elif w.isdigit():
            if current is not None:
                out.append(current)
                current = None
            out.append(int(w))
        else:
            if current is not None:
                out.append(current)
                current = None
    if current is not None:
        out.append(current)
    return out


def extract_numbers(text: str) -> list[float]:
    """All numbers mentioned, digits or words, in order."""
    norm = normalize(text).replace("$", " ")
    found: list[float] = []
    for tok in norm.split():
        if re.fullmatch(r"\d+(\.\d+)?", tok):
            found.append(float(tok))
    if found:
        return found
    return [float(n) for n in _words_to_numbers(norm.split())]


def extract_money(text: str) -> float | None:
    """Parse '$7.50', '7.50', 'seven fifty', 'seven dollars and fifty cents', '75 cents'."""
    norm = normalize(text)
    m = re.search(r"\$?\s*(\d+)\.(\d{1,2})\b", norm)
    if m:
        return float(f"{m.group(1)}.{m.group(2).ljust(2, '0')}")
    words = norm.replace("$", " ").split()
    dollars: int | None = None
    cents: int | None = None
    if "dollar" in " ".join(words) or "cent" in " ".join(words):
        before_dollar, _, after = " ".join(words).partition("dollar")
        nums = _words_to_numbers(before_dollar.split())
        if "dollar" in " ".join(words) and nums:
            dollars = nums[-1]
            cent_nums = _words_to_numbers(after.split())
            if cent_nums and "cent" in after:
                cents = cent_nums[0]
        elif "cent" in " ".join(words):
            nums = _words_to_numbers(" ".join(words).split("cent")[0].split())
            if nums:
                return nums[-1] / 100
        if dollars is not None:
            return dollars + (cents or 0) / 100
    nums = _words_to_numbers(words)
    if len(nums) >= 2 and nums[0] < 100 and 10 <= nums[1] < 100:
        return nums[0] + nums[1] / 100  # "seven fifty"
    if nums:
        return float(nums[0])
    return None


def extract_time(text: str) -> tuple[int, int] | None:
    """Parse a clock time into (hour 1-12, minute): '1:45', 'one forty five', 'quarter to two'."""
    norm = normalize(text)
    m = re.search(r"\b(\d{1,2}):(\d{2})\b", norm)
    if m:
        return _clock(int(m.group(1)), int(m.group(2)))
    words = norm.split()
    joined = " ".join(words)
    rel = re.search(r"\b(quarter|half|\w+(?: \w+)?) (past|after|to|before) (\w+)", joined)
    if rel:
        amount_words, direction, hour_word = rel.groups()
        hour_nums = _words_to_numbers([hour_word])
        if hour_nums:
            hour = hour_nums[0]
            if amount_words == "quarter":
                mins = 15
            elif amount_words == "half":
                mins = 30
            else:
                parsed = _words_to_numbers(amount_words.split())
                mins = parsed[0] if parsed else None
            if mins is not None:
                if direction in ("past", "after"):
                    return _clock(hour, mins)
                return _clock(hour - 1, 60 - mins)
    nums = _words_to_numbers(words)
    if "o'clock" in joined or "oclock" in joined or "clock" in joined:
        if nums:
            return _clock(nums[0], 0)
    if len(nums) >= 2 and 1 <= nums[0] <= 12 and 0 <= nums[1] < 60:
        return _clock(nums[0], nums[1])
    if len(nums) == 1 and 1 <= nums[0] <= 12:
        return _clock(nums[0], 0)
    return None


def _clock(hour: int, minute: int) -> tuple[int, int]:
    hour = hour % 12
    return (12 if hour == 0 else hour, minute)


def yes_no(text: str) -> bool | None:
    words = set(tokens(text))
    yes = words & {"yes", "yeah", "yep", "yup", "correct", "true", "does", "right", "sure"}
    no = words & {"no", "nope", "not", "doesn't", "doesnt", "false", "never"}
    if yes and not no:
        return True
    if no and not yes:
        return False
    if "no" in words:
        return False
    return None
