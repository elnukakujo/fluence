"""Rule checks and the judge reply parser (spec §5, §10; D3, D4): deterministic first, the AI only for the rest, a reply is never trusted."""
import json

import pytest

from lapp.services.exercises.verdicts import Element, parse_judge, rule_verdict, split_elements

V = Element("voc_1", "vocabulary", "学习", "学习", "to study")
G = Element("gram_1", "grammar", None, "Verb + 了", "completed action")


@pytest.mark.parametrize("kind,answer,reference,expected", [
    ("translate", "我喜欢学习中文", "我学习中文", "used_well"),        # found, and in the reference
    ("translate", "我喜欢习学", "我学习中文", "used_wrong"),           # near: the characters are swapped
    ("translate", "我喜欢吃饭", "我学习中文", "not_used"),             # absent from a free-form answer
    ("dictation", "我吃饭", "我吃饭中文", "not_used"),                 # absent, and the reference does not contain it either
    ("dictation", "我吃饭", "我学习", "used_wrong"),                   # the learner had to write it and left it out
    ("essay", "我喜欢学习中文", "", None),                              # found, no reference: only the AI can say whether it is correct
    ("essay", "我喜欢吃饭", "", "not_used"),
    ("speaking", "我学习", "我学习", "used_well"),
])
def test_rule_verdict_found_near_absent(kind, answer, reference, expected):
    assert rule_verdict(kind, "学习", answer, reference) == expected


def test_a_grammar_is_for_the_ai_only_where_the_kind_allows_it():
    assert split_elements("translate", [V, G], "我学习", "我学习") == ({"voc_1": "used_well"}, [G])
    assert split_elements("organize", [V, G], "我学习", "我学习") == ({"voc_1": "used_well"}, [])          # grammar presumed used: no AI for organize


def test_essay_asks_the_ai_about_what_is_present():
    rules, ask = split_elements("essay", [V, G], "我喜欢学习", "")
    assert rules == {} and ask == [V, G]
    rules, ask = split_elements("essay", [V], "我喜欢吃饭", "")
    assert rules == {"voc_1": "not_used"} and ask == []


def _reply(**over):
    return json.dumps({"feedback": "ok", "elements": [{"n": 1, "verdict": "used_well", "quote": "学习", "note": "good"}], **over})


def test_a_valid_reply_gives_feedback_and_a_verdict_with_its_quote():
    fb, got = parse_judge(_reply(), [V], "我学习", {})
    assert fb == "ok" and got == {"voc_1": {"verdict": "used_well", "quote": "学习", "note": "good"}}


def test_a_fenced_reply_is_read():
    assert parse_judge("```json\n" + _reply() + "\n```", [V], "我学习", {})[1].keys() == {"voc_1"}


@pytest.mark.parametrize("raw", ["", "not json", "[1, 2]", '{"elements": "x"}', "null"])
def test_junk_gives_no_verdict(raw):
    assert parse_judge(raw, [V], "我学习", {})[1] == {}


@pytest.mark.parametrize("item", [
    {"n": 2, "verdict": "used_well", "quote": "学习"},                 # not asked
    {"n": 1, "verdict": "great", "quote": "学习"},                      # not a verdict
    {"n": 1, "verdict": "unsure"},                                      # D3: unsure = no verdict = used
    {"n": 1, "verdict": "used_well", "quote": "吃饭"},                  # the quote is not in the answer
    {"n": 1, "verdict": "used_wrong"},                                  # no quote
    {"n": "1", "verdict": "used_well", "quote": "学习"},
])
def test_an_untrusted_item_is_dropped(item):
    assert parse_judge(json.dumps({"feedback": "ok", "elements": [item]}), [V], "我学习", {})[1] == {}


def test_the_first_item_per_n_wins_and_a_long_note_is_cut():
    items = [{"n": 1, "verdict": "used_well", "quote": "学习", "note": "x" * 500}, {"n": 1, "verdict": "used_wrong", "quote": "学习"}]
    got = parse_judge(json.dumps({"elements": items}), [V], "我学习", {})[1]["voc_1"]
    assert got["verdict"] == "used_well" and len(got["note"]) == 160


def test_a_rule_beats_an_ai_not_used():
    items = [{"n": 1, "verdict": "not_used"}]
    assert parse_judge(json.dumps({"elements": items}), [V], "我学习", {"voc_1": "used_well"})[1] == {}
    assert parse_judge(json.dumps({"elements": items}), [V], "我吃", {})[1]["voc_1"]["verdict"] == "not_used"


def test_an_empty_feedback_is_none():
    assert parse_judge(_reply(feedback="  "), [V], "我学习", {})[0] is None


def test_the_evaluator_builds_elements_from_the_exercise_and_skips_blank_named_ones():
    from types import SimpleNamespace as N
    from lapp.services.evaluator import EvaluatorService
    voc = lambda i, w: N(id=i, word=N(word=w, translation="t"))
    ex = N(exercise_type="type_in_the_blank", content={"blanks": [{"element_id": "voc_a"}]}, related_vocabulary=[voc("voc_a", "学习"), voc("voc_b", "吃饭")],
           related_grammar=[N(id="gram_1", title="了", explanation="e")], related_calligraphy=[])
    rules, ask, shown = EvaluatorService._elements(ex, "我吃饭", "我学习吃饭")
    assert [e.id for e in shown] == ["voc_b", "gram_1"] and rules == {"voc_b": "used_well"} and ask == []      # grammar of a type_in_the_blank: presumed, no AI
