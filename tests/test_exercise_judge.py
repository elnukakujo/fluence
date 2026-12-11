"""The judge call (D4): it REPLACES the feedback call, goes through `model_api.chat_completion`, has a JSON contract, and falls back to 'used' (D3)."""
import json

import pytest

from lapp.services import feedback as feedback_module
from lapp.services.exercises.verdicts import Element
from lapp.services.feedback import FeedbackService
from lapp.utils.model_api import ModelAPIError

V = Element("voc_1", "vocabulary", "学习", "学习", "to study")
G = Element("gram_1", "grammar", None, "Verb + 了", "completed action")
API = {"base_url": "http://x", "model": "m", "api_key": "k"}
CTX = {"exercise_type": "essay", "source_lang_code": "eng", "target_lang_code": "zho", "score": 0.3, "threshold": 0.45, "correct": False, "user_input": "我学习了",
       "question": "q", "reference_answer": "", "input_type": "text", "metrics": {}}


def _fake(monkeypatch, *replies):
    calls = []

    def fake(**kw):
        calls.append(kw)
        r = replies[min(len(calls), len(replies)) - 1]
        if isinstance(r, Exception):
            raise r
        return r
    monkeypatch.setattr(feedback_module, "chat_completion", fake)
    return calls


def _ok(**over):
    return json.dumps({"feedback": "Nice use of 学习, but it was not enough.", "elements": [{"n": 1, "verdict": "used_wrong", "quote": "学习", "note": "wrong form"},
                                                                                         {"n": 2, "verdict": "not_used"}], **over})


def test_one_call_returns_the_feedback_and_the_verdicts(monkeypatch):
    calls = _fake(monkeypatch, _ok())
    text, got = FeedbackService().judge(CTX, [V, G], "我学习了", {}, API)
    assert len(calls) == 1 and text.startswith("Nice use") and got["voc_1"]["verdict"] == "used_wrong" and got["gram_1"]["verdict"] == "not_used"


def test_the_prompt_carries_passed_rules_and_numbers_never_real_ids(monkeypatch):
    calls = _fake(monkeypatch, _ok())
    FeedbackService().judge({**CTX, "rule_text": "习惯 not_used"}, [V, G], "我学习了", {}, API)
    prompt = json.dumps(calls[0]["messages"], ensure_ascii=False)
    assert "PASSED: false" in prompt and "RULE_VERDICTS: 习惯 not_used" in prompt and "voc_1" not in prompt and "gram_1" not in prompt
    assert "never say everything was right" in prompt.lower()


@pytest.mark.parametrize("bad", ["junk", "[]", ModelAPIError("server", 500, "boom")])
def test_junk_or_an_error_is_retried_once_then_everything_counts_as_used(monkeypatch, bad):
    calls = _fake(monkeypatch, bad, bad)
    text, got = FeedbackService().judge(CTX, [V, G], "我学习了", {}, API)
    assert len(calls) == 2 and got == {} and text                                  # the stub feedback, never empty


def test_a_second_try_that_works_is_used(monkeypatch):
    calls = _fake(monkeypatch, "junk", _ok())
    assert FeedbackService().judge(CTX, [V, G], "我学习了", {}, API)[1]["voc_1"]["verdict"] == "used_wrong" and len(calls) == 2


def test_no_endpoint_means_no_verdict_and_the_stub_feedback():
    text, got = FeedbackService().judge(CTX, [V], "我学习了", {}, None)
    assert got == {} and text == FeedbackService()._fallback_feedback(CTX)


def test_the_fallback_of_a_failed_answer_is_never_the_correct_text():
    assert "correct" not in FeedbackService()._fallback_feedback({**CTX, "correct": False}).lower().split("exercise.")[0]
