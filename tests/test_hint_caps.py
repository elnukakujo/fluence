"""Hints lower the credit per kind (hint-choice, round 4): the server holds the table and the caps, the client sends the list of types."""
import pytest

from lapp.models.system_data import User, Score
from lapp.models.containers import Language, Lesson
from lapp.models.components import Word, Character
from lapp.models.data_collection import ProgressTracking
from lapp.models.features import Vocabulary, Grammar, Calligraphy, Exercise
from lapp.services.auth import AuthService
from lapp.services.system_data import ScoreService
from lapp.utils.scoring import HINT_AFFECTS, hint_cap, hint_steps

U = "user_U1"
EXERCISE_KINDS = ("vocabulary", "grammar", "calligraphy")


def _client(app, db):
    with db.session_scope() as s:
        db.insert(User(id=U, username="a", email="a@x.com"), session=s, commit=False)
        db.insert(Language(id="lang_L1", user_id=U, name="Japanese", target_iso639_2t="jpn", source_iso639_2t="eng"), session=s, commit=False)
        db.insert(Lesson(id="lesson_L1", user_id=U, language_id="lang_L1", title="L1"), session=s, commit=False)
        for n in ("1", "2"):
            db.insert(Word(id=f"word_W{n}", language_id="lang_L1", word=f"w{n}"), session=s, commit=False)
            db.insert(Vocabulary(id=f"voc_V{n}", lesson_id="lesson_L1", word_id=f"word_W{n}"), session=s, commit=False)
        db.insert(Grammar(id="gram_G1", lesson_id="lesson_L1", title="g", explanation="e"), session=s, commit=False)
        db.insert(Character(id="char_C1", language_id="lang_L1", character="水"), session=s, commit=False)
        db.insert(Calligraphy(id="call_C1", lesson_id="lesson_L1", character_id="char_C1"), session=s, commit=False)
        ex = Exercise(id="ex_E1", lesson_id="lesson_L1", exercise_type="type_in_the_blank", question="a__b__c", answer="x, y",
                      content={"segments": ["a", "b", "c"], "blanks": []})
        db.insert(ex, session=s, commit=False)
        s.flush()
        ex.related_vocabulary.append(s.get(Vocabulary, "voc_V1"))  # V2 is not linked: a linked-but-unsent element would count as not used (D1)
        ex.related_grammar.append(s.get(Grammar, "gram_G1"))
        ex.related_calligraphy.append(s.get(Calligraphy, "call_C1"))
    c = app.test_client()
    c.set_cookie("session_token", AuthService().create_session(U, remember=False))
    return c


def _res(eid, q=1.0, skill="recall", evidence="typed"):
    return {"element_id": eid, "quality": q, "skill": skill, "evidence_type": evidence}


def _all(q=1.0):
    return [_res("voc_V1", q), _res("gram_G1", q, "recognition"), _res("call_C1", q)]


def _post(c, results, **over):
    return c.post("/api/exercise/score", json={"exercise_id": "ex_E1", "results": results, "attempt": 1, "final": True,
                                               "duration_ms": 10, **over})


def _score(eid):
    row = ScoreService().get(U, eid)
    return row.score if row else 0.0


def _gains(**over):
    return {e: _score(e) for e in ("voc_V1", "gram_G1", "call_C1")}


# ---- the pure table and caps -------------------------------------------------------------------------------------------

def test_caps_come_from_the_shared_constants():
    assert [hint_cap(n) for n in (0, 1, 2, 3, 9)] == [1, 0.75, 0.5, 0.5, 0.5]


def test_each_exercise_hint_concerns_one_kind_only():
    assert hint_steps("Vocabulary", ["vocabulary"]) == 1
    assert hint_steps("Grammar", ["vocabulary"]) == 0
    assert hint_steps("Calligraphy", ["calligraphy"]) == 1 and hint_steps("Vocabulary", ["calligraphy"]) == 0
    assert hint_steps("Vocabulary", ["vocabulary", "grammar", "calligraphy"]) == 1       # a kind takes at most one step on an exercise


def test_any_is_one_step_of_every_kind_and_components_never_count():
    assert all(hint_steps(k, ["any"]) == 1 for k in ("Vocabulary", "Grammar", "Calligraphy"))
    assert hint_steps("Character", ["any"]) == 0 and hint_steps("Exercise", ["any"]) == 0


def test_card_hints_count_the_different_types():
    assert hint_steps("Vocabulary", []) == 0
    assert hint_steps("Vocabulary", ["shape", "example"]) == 2
    assert hint_steps("Vocabulary", ["shape", "shape", "example", "word_type"]) == 3
    assert ("Calligraphy", "strokes") in HINT_AFFECTS and ("Vocabulary", "strokes") not in HINT_AFFECTS


def test_record_caps_the_quality_and_never_raises_it(app, db):
    _client(app, db)
    svc = ScoreService()
    svc.record(U, "call_C1", "recall", 1.0, "typed", hint_steps=1)
    svc.record(U, "voc_V1", "recall", 0.75, "typed")
    assert _score("call_C1") == _score("voc_V1") > 0
    svc.record(U, "voc_V2", "recall", 0.2, "typed", hint_steps=2)           # a wrong answer stays wrong: the cap never lifts it
    svc.record(U, "gram_G1", "recognition", 0.2, "typed")
    assert _score("voc_V2") == _score("gram_G1")


# ---- exercises: per kind -------------------------------------------------------------------------------------------------

def test_a_vocabulary_hint_lowers_only_the_vocabulary(app, db):
    c = _client(app, db)
    out = _post(c, _all(), hints=["vocabulary"]).get_json()
    g = _gains()
    assert g["voc_V1"] < g["gram_G1"] and g["gram_G1"] == g["call_C1"] > 0
    flags = {p["element_id"]: p["hint_capped"] for p in out["summary"]["parts"]}
    assert flags == {"voc_V1": True, "gram_G1": False, "call_C1": False}


def test_a_grammar_hint_lowers_only_the_grammar(app, db):
    c = _client(app, db)
    out = _post(c, _all(), hints=["grammar"]).get_json()
    g = _gains()
    assert g["gram_G1"] < g["voc_V1"] and g["voc_V1"] == g["call_C1"]
    assert {p["element_id"]: p["hint_capped"] for p in out["summary"]["parts"]} == {"voc_V1": False, "gram_G1": True, "call_C1": False}


def test_a_characters_hint_lowers_the_calligraphy(app, db):
    c = _client(app, db)
    _post(c, _all(), hints=["calligraphy"])
    g = _gains()
    assert g["call_C1"] < g["voc_V1"] == g["gram_G1"]


def test_both_none_empty_and_any(app, db):
    c = _client(app, db)
    out = _post(c, _all(), hints=["vocabulary", "grammar"]).get_json()
    g = _gains()
    assert g["call_C1"] > g["voc_V1"] == g["gram_G1"] > 0
    assert [p["hint_capped"] for p in out["summary"]["parts"]] == [True, True, False]
    for hints in (None, []):
        assert not any(p["hint_capped"] for p in _post(c, _all(), **({} if hints is None else {"hints": hints})).get_json()["summary"]["parts"])
    assert all(p["hint_capped"] for p in _post(c, _all(), hints=["any"]).get_json()["summary"]["parts"])


def test_the_note_shows_only_when_the_cap_really_lowered_the_result(app, db):
    c = _client(app, db)
    out = _post(c, [_res("voc_V1", 0.6), _res("gram_G1", 1.0, "recognition")], hints=["vocabulary", "grammar"]).get_json()
    assert {p["element_id"]: p["hint_capped"] for p in out["summary"]["parts"]} == {"voc_V1": False, "gram_G1": True, "call_C1": False}


def test_legacy_hint_used_without_a_list_means_every_kind(app, db):
    c = _client(app, db)
    out = _post(c, _all(), hint_used=True).get_json()
    assert all(p["hint_capped"] for p in out["summary"]["parts"])


def test_an_empty_list_wins_over_a_flip_flag(app, db):
    c = _client(app, db)
    out = _post(c, _all(), hint_used=True, hints=[]).get_json()
    assert not any(p["hint_capped"] for p in out["summary"]["parts"])


def test_each_result_is_capped_before_the_element_is_averaged(app, db):
    c = _client(app, db)
    _post(c, [_res("voc_V1", 1.0), _res("voc_V1", 0.0)], hints=["vocabulary"], passed=False)        # (0.75 + 0) / 2 = 0.375: a miss; capping the mean 0.5 would pass
    with db.session_scope() as s:
        assert s.query(Score).filter(Score.element_id == "voc_V1#front").one().stability < 5


def test_the_exercises_own_row_is_the_outcome_not_a_mean(app, db):
    # D7 (SC-28 replaced): the hidden exercise row is 1 passed / 0 failed; the hint cap lowers the elements, never the outcome
    c = _client(app, db)
    _post(c, [_res("voc_V1", 1.0), _res("gram_G1", 1.0, "recognition")], hints=["vocabulary", "grammar"], passed=True)
    with db.session_scope() as s:
        own = s.query(Score).filter(Score.element_id == "ex_E1").one()
    ScoreService().record(U, "voc_V2", "recall", 1.0, "typed")
    assert own.score == pytest.approx(_score("voc_V2"))


def test_i_was_right_respects_the_hints(app, db):
    c = _client(app, db)
    body = {"attempt_id": "a1", "results": _all(0.0), "attempt": 1, "duration_ms": 10}
    c.post("/api/exercise/ex_E1/override", json={**body, "hints": ["vocabulary"]})
    g = _gains()
    assert 0 < g["voc_V1"] < g["gram_G1"] == g["call_C1"]


def test_the_hint_types_are_stored_on_the_progress_rows(app, db):
    c = _client(app, db)
    _post(c, _all(), hints=["vocabulary", "grammar"])
    with db.session_scope() as s:
        assert {r.hint_types for r in s.query(ProgressTracking).all()} == {"vocabulary,grammar"}


def test_evidence_weight_still_applies_to_a_capped_answer(app, db):
    c = _client(app, db)
    with db.session_scope() as s:
        ex, v2 = s.get(Exercise, "ex_E1"), s.get(Vocabulary, "voc_V2")
        ex.related_vocabulary.append(v2)
    _post(c, [_res("voc_V1", 1.0, evidence="multiple_choice"), _res("voc_V2", 1.0)], hints=["vocabulary"], passed=True)
    assert 0 < _score("voc_V1") < _score("voc_V2")


@pytest.mark.parametrize("hints", [["bogus"], ["shape"], ["vocabulary", "bogus"], [f"x{i}" for i in range(9)], "vocabulary", [1]])
def test_exercise_routes_reject_bad_lists(app, db, hints):
    c = _client(app, db)
    assert _post(c, _all(), hints=hints).status_code == 400
    assert c.post("/api/exercise/ex_E1/override", json={"attempt_id": "a", "results": _all(0.0), "attempt": 1, "duration_ms": 1, "hints": hints}).status_code == 400


def test_duplicates_collapse(app, db):
    c = _client(app, db)
    assert _post(c, _all(), hints=["vocabulary", "vocabulary"]).status_code == 200


# ---- cards ---------------------------------------------------------------------------------------------------------------

def _voc(c, sim=1.0, **over):
    return c.post("/api/vocabulary/score", json={"vocabulary_id": "voc_V1", "similarity": sim, "evidence_type": "typed",
                                                 "duration_ms": 100, "side": "back", "skill": "recall", **over})


@pytest.mark.parametrize("hints,best", [([], 1.0), (["shape"], 0.75), (["shape", "example"], 0.5), (["shape", "example", "phonetic"], 0.5)])
def test_a_card_answer_is_capped_by_the_number_of_types(app, db, hints, best):
    c = _client(app, db)
    out = _voc(c, hints=hints).get_json()
    ScoreService().record(U, "voc_V2#back", "recall", best, "typed")
    assert _score("voc_V1") == pytest.approx(_score("voc_V2"))       # same answer on a fresh element at the cap
    assert out["hint_capped"] is (best < 1.0)


def test_a_card_note_needs_a_real_cap(app, db):
    c = _client(app, db)
    assert _voc(c, 0.6, hints=["shape"]).get_json()["hint_capped"] is False


def test_a_card_without_a_list_or_with_a_flip_is_not_capped(app, db):
    c = _client(app, db)
    assert _voc(c, hint_used=True).get_json()["hint_capped"] is False
    assert _voc(c, hint_used=True, hints=[]).get_json()["hint_capped"] is False


def test_an_assisted_card_answer_is_one_step(app, db):
    c = _client(app, db)
    assert _voc(c, hints=["any"]).get_json()["hint_capped"] is True


def test_a_calligraphy_drawing_and_a_self_grade_are_capped_too(app, db):
    c = _client(app, db)
    d = c.post("/api/calligraphy/draw", json={"calligraphy_id": "call_C1", "similarity": 1.0, "stroke_order_errors": 0, "duration_ms": 1, "hints": ["strokes", "phonetic"]})
    assert d.get_json()["hint_capped"] is True
    g = c.post("/api/calligraphy/score", json={"calligraphy_id": "call_C1", "similarity": 1.0, "skill": "recall", "evidence_type": "self_grade", "duration_ms": 1, "hints": ["strokes"]})
    assert g.get_json()["hint_capped"] is True


def test_the_card_types_are_stored(app, db):
    c = _client(app, db)
    _voc(c, hints=["shape", "example"])
    _voc(c, hint_used=True)                                     # a legacy body: nothing recorded
    _voc(c, hints=[])
    with db.session_scope() as s:
        rows = s.query(ProgressTracking).filter(ProgressTracking.element_id == "voc_V1").order_by(ProgressTracking.created_at).all()
        assert [r.hint_types for r in rows] == ["shape,example", None, ""]


@pytest.mark.parametrize("path,body,hints", [
    ("/api/vocabulary/score", {"vocabulary_id": "voc_V1", "skill": "recall", "side": "back"}, ["strokes"]),
    ("/api/vocabulary/score", {"vocabulary_id": "voc_V1", "skill": "recall", "side": "back"}, ["vocabulary"]),
    ("/api/vocabulary/score", {"vocabulary_id": "voc_V1", "skill": "recall", "side": "back"}, ["bogus"]),
    ("/api/vocabulary/score", {"vocabulary_id": "voc_V1", "skill": "recall", "side": "back"}, [f"shape{i}" for i in range(9)]),
    ("/api/calligraphy/score", {"calligraphy_id": "call_C1", "skill": "recall"}, ["shape"]),
    ("/api/grammar/score", {"grammar_id": "gram_G1", "skill": "recognition"}, ["shape"]),
])
def test_card_routes_reject_a_type_the_kind_does_not_have(app, db, path, body, hints):
    c = _client(app, db)
    r = c.post(path, json={**body, "similarity": 1.0, "evidence_type": "typed", "duration_ms": 1, "hints": hints})
    assert r.status_code == 400
