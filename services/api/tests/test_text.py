import pytest

from anciana.engine import text


@pytest.mark.parametrize(
    "said, expected",
    [
        ("I counted 4", [4.0]),
        ("um, I think there were three", [3.0]),
        ("twenty five", [25.0]),
        ("three, no wait, four", [3.0, 4.0]),
    ],
)
def test_extract_numbers(said, expected):
    assert text.extract_numbers(said) == expected


@pytest.mark.parametrize(
    "said, expected",
    [
        ("$7.50", 7.5),
        ("seven fifty", 7.5),
        ("seven dollars and fifty cents", 7.5),
        ("I'd have 13 dollars left", 13.0),
        ("thirteen", 13.0),
        ("seventy five cents", 0.75),
    ],
)
def test_extract_money(said, expected):
    assert text.extract_money(said) == pytest.approx(expected)


@pytest.mark.parametrize(
    "said, expected",
    [
        ("1:45", (1, 45)),
        ("one forty five", (1, 45)),
        ("quarter to two", (1, 45)),
        ("half past three", (3, 30)),
        ("two o'clock", (2, 0)),
        ("I should leave at 12:50", (12, 50)),
    ],
)
def test_extract_time(said, expected):
    assert text.extract_time(said) == expected


@pytest.mark.parametrize(
    "said, expected",
    [
        ("Yes, it does", True),
        ("no it doesn't", False),
        ("hmm", None),
        ("nope", False),
    ],
)
def test_yes_no(said, expected):
    assert text.yes_no(said) is expected


def test_singular():
    assert text.singular("cherries") == "cherry"
    assert text.singular("apples") == "apple"
    assert text.singular("glass") == "glass"
