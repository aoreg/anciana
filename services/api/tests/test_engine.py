import random

import pytest

from anciana.engine import Domain, DomainState, adapt, consistency, generate, score, speed_score
from anciana.engine.items import MAX_LEVEL, MIN_LEVEL, ExerciseItem
from anciana.engine.simulate import sample_answer

ALL_LEVELS = range(MIN_LEVEL, MAX_LEVEL + 1)


@pytest.mark.parametrize("domain", list(Domain))
@pytest.mark.parametrize("level", ALL_LEVELS)
def test_correct_sample_answers_score_full_marks(domain, level):
    rng = random.Random(level * 31 + len(domain))
    for _ in range(15):
        item = generate(domain, level, rng)
        assert item.level == level
        result = score(item, sample_answer(item, True, rng))
        assert result.accuracy == 1.0, (item.kind, item.answer, result.detail)
        assert result.correct


@pytest.mark.parametrize("domain", list(Domain))
@pytest.mark.parametrize("level", ALL_LEVELS)
def test_wrong_sample_answers_score_below_full(domain, level):
    rng = random.Random(level * 17 + len(domain))
    for _ in range(15):
        item = generate(domain, level, rng)
        result = score(item, sample_answer(item, False, rng))
        assert result.accuracy < 1.0, (item.kind, item.answer, result.detail)


def test_difficulty_grows_with_level():
    rng = random.Random(1)
    low = generate(Domain.MEMORY, 1, rng)
    high = generate(Domain.MEMORY, 10, rng)
    assert len(high.answer["words"]) > len(low.answer["words"])
    assert high.setup_script and not low.setup_script
    assert generate(Domain.LANGUAGE, 10, rng).answer["target"] > generate(Domain.LANGUAGE, 1, rng).answer["target"]


def test_item_roundtrip():
    item = generate(Domain.EXECUTIVE, 5, random.Random(3))
    assert ExerciseItem.from_dict(item.to_dict()) == item


def test_script_contains_required_terms():
    rng = random.Random(9)
    for domain in Domain:
        for level in ALL_LEVELS:
            item = generate(domain, level, rng)
            text = (item.script + " " + (item.setup_script or "")).lower()
            for term in item.required_terms:
                assert term.lower() in text, (item.kind, term)


def test_word_recall_partial_and_intrusions():
    item = ExerciseItem(
        domain=Domain.MEMORY,
        level=1,
        kind="word_recall",
        script="",
        answer={"words": ["apple", "bread", "milk"], "in_order": False},
    )
    result = score(item, "um, apples, milk and... butter?")
    assert result.accuracy == pytest.approx(2 / 3, abs=0.001)
    assert result.detail["missed"] == ["bread"]
    assert "butter" in result.detail["intrusions"]


def test_attention_self_correction_uses_last_number():
    item = ExerciseItem(
        domain=Domain.ATTENTION,
        level=1,
        kind="count_targets",
        script="",
        answer={"count": 4, "targets": [], "category": "animals"},
    )
    assert score(item, "three... no, four").correct


def test_fluency_counts_unique_words_and_reports_unknowns():
    item = ExerciseItem(
        domain=Domain.LANGUAGE, level=1, kind="verbal_fluency", script="", answer={"category": "animals", "target": 4}
    )
    result = score(item, "dog, cats, a dog again, polar bear, um, wombatz")
    assert result.detail["valid"] == ["dog", "cat", "bear"]
    assert "wombatz" in result.unknown_words
    assert result.accuracy == 0.75


def test_staircase_two_up_one_down():
    state = DomainState(level=3)
    assert not adapt(state, 1.0, 2.0, 5.0).changed
    assert adapt(state, 1.0, 2.0, 5.0).new_level == 4
    assert adapt(state, 0.2, 2.0, 5.0).new_level == 3
    # accurate but very slow does not count toward levelling up
    adapt(state, 1.0, 30.0, 5.0)
    assert adapt(state, 1.0, 2.0, 5.0).new_level == 3


def test_levels_are_clamped():
    top = DomainState(level=MAX_LEVEL)
    adapt(top, 1, None, 5)
    assert adapt(top, 1, None, 5).new_level == MAX_LEVEL
    bottom = DomainState(level=MIN_LEVEL)
    assert adapt(bottom, 0, None, 5).new_level == MIN_LEVEL


def test_metrics():
    assert consistency([1.0, 1.0]) is None
    assert consistency([4.0, 4.0, 4.0]) == 1.0
    assert consistency([2.0, 6.0, 2.0, 6.0]) == 0.5
    assert speed_score(3, 5) == 1.0
    assert speed_score(15, 5) == 0.0
    assert speed_score(None, 5) is None
