from anciana.llm import TemplateProvider, TurnContext, keeps_required_terms
from anciana.safety import SafetyCategory, screen


def test_safety_categories():
    assert screen("I just fell and I can't get up").category is SafetyCategory.EMERGENCY
    assert screen("sometimes I want to die").category is SafetyCategory.SELF_HARM
    assert screen("I'm so scared").category is SafetyCategory.DISTRESS
    assert screen("apple, bread, milk") is None


def test_self_harm_response_mentions_988():
    assert "9 8 8" in screen("I want to end my life").response


def test_required_terms_guardrail():
    assert keeps_required_terms("You have 20 dollars and buy bread for 3", ["20", "3"])
    assert not keeps_required_terms("You have twenty dollars", ["20"])
    assert not keeps_required_terms("I have 200 dollars", ["20"])


def test_template_provider_feedback_and_script():
    p = TemplateProvider()
    out = p.phrase(
        "How many animals?", [], TurnContext("Ada", previous_result="partial", previous_detail="there were 3 animals")
    )
    assert out.endswith("How many animals?")
    assert "There were 3 animals." in out
