"""Exercise credit follows pass/fail and the use of each linked element (owner decisions D1-D17, SC-35..39, INV-1).

Passed: used well = normal gain, used wrongly / not used = UNUSED_FACTOR x the gain, nothing goes down. Failed: used well gains, used wrongly loses,
not used loses UNUSED_FACTOR x the loss. Quizzes (no per-question tag) are all-or-nothing. An exercise linked to no element writes nothing."""
import logging
from datetime import datetime, timedelta

import pytest

from lapp.models.components import Word
from lapp.models.containers import Language, Lesson
from lapp.models.features import Exercise, Grammar, Vocabulary
from lapp.models.system_data import Score, User
from lapp.models.data_collection import ProgressTracking
from lapp.services.auth import AuthService
from lapp.services.system_data import ScoreService
from lapp.utils.scoring import UNUSED_FACTOR

U = "user_U1"
LINKED = ("voc_V1", "voc_V2", "gram_G1")


def _seed(db):
    with db.session_scope() as s:
        db.insert(User(id=U, username="a", email="a@x.com"), session=s, commit=False)
        db.insert(Language(id="lang_L1", user_id=U, name="Japanese", target_iso639_2t="jpn", source_iso639_2t="eng"), session=s, commit=False)
        db.insert(Lesson(id="lesson_L1", user_id=U, language_id="lang_L1", title="L1"), session=s, commit=False)
        for n in ("1", "2"):
            db.insert(Word(id=f"word_W{n}", language_id="lang_L1", word=f"w{n}"), session=s, commit=False)
            db.insert(Vocabulary(id=f"voc_V{n}", lesson_id="lesson_L1", word_id=f"word_W{n}"), session=s, commit=False)
        db.insert(Grammar(id="gram_G1", lesson_id="lesson_L1", title="g", explanation="e"), session=s, commit=False)
        blanks = {"segments": ["a", "b", "c"], "blanks": [{"answer": "x", "element_id": "voc_V1"}, {"answer": "y", "element_id": "voc_V2"}]}
        for eid, kind, content in (("ex_E1", "type_in_the_blank", blanks), ("ex_Q1", "quizz", {"options": ["a", "b"]}), ("ex_N1", "answering", None)):
            db.insert(Exercise(id=eid, lesson_id="lesson_L1", exercise_type=kind, question="q", answer="a", content=content), session=s, commit=False)
        s.flush()
        vs, g = [s.get(Vocabulary, "voc_V1"), s.get(Vocabulary, "voc_V2")], s.get(Grammar, "gram_G1")
        e1, q1 = s.get(Exercise, "ex_E1"), s.get(Exercise, "ex_Q1")
        e1.related_vocabulary.extend(vs)
        e1.related_grammar.append(g)
        q1.related_vocabulary.extend(vs)


@pytest.fixture()
def c(app, db):
    _seed(db)
    client = app.test_client()
    client.set_cookie("session_token", AuthService().create_session(U, remember=False))
    for eid in ("voc_V1", "voc_V2"):
        for side in ("front", "back"):
            ScoreService().record(U, f"{eid}#{side}", "recall" if side == "back" else "recognition", 0.9, "typed")
    ScoreService().record(U, "gram_G1", "practice", 0.9, "typed")
    with db.session_scope() as s:                                  # yesterday's gains: today's day cap (28) is not the thing under test here
        for row in s.query(Score).filter(Score.user_id == U):
            row.day_date = (datetime.now() - timedelta(days=1)).date()
    return client


def _res(eid, q, skill="recall"):
    return {"element_id": eid, "quality": q, "evidence_type": "typed", "skill": skill}


def _post(c, ex="ex_E1", results=(), passed=True, **over):
    body = {"exercise_id": ex, "results": list(results), "attempt": 1, "final": True, "duration_ms": 10, "hint_used": False, "hints": [], "passed": passed, **over}
    return c.post("/api/exercise/score", json=body)


def _now(eid):
    row = ScoreService().get(U, eid)
    return row.score if row else 0.0


def _snapshot():
    return {e: _now(e) for e in LINKED}


def _parts(r):
    return {p["element_id"]: p for p in r.json["summary"]["parts"]}


# ---- the credit table (D1, SC-36) ---------------------------------------------------------------------------------------
def test_passed_used_well_gains_and_used_wrongly_and_not_used_get_a_quarter_nothing_falls(c):
    r = _post(c, results=[_res("voc_V1", 1.0), _res("voc_V2", 0.0)], not_used=["gram_G1"], passed=True)
    assert r.status_code == 200
    p = _parts(r)
    assert all(x["after"] >= x["before"] for x in p.values())                          # INV-1, per answered face (D16), not on the parent mean
    assert p["voc_V1"]["verdict"] == "used_well" and p["voc_V2"]["verdict"] == "used_wrong" and p["gram_G1"]["verdict"] == "not_used"
    assert p["voc_V2"]["small_step"] and p["gram_G1"]["small_step"] and not p["voc_V1"]["small_step"]
    assert p["voc_V2"]["after"] > p["voc_V2"]["before"]


def test_failed_used_well_still_gains_used_wrongly_loses_not_used_loses_a_quarter(c):
    r = _post(c, results=[_res("voc_V1", 1.0), _res("voc_V2", 0.0)], not_used=["gram_G1"], passed=False)
    p = _parts(r)
    assert p["voc_V1"]["after"] > p["voc_V1"]["before"] and p["voc_V2"]["after"] < p["voc_V2"]["before"] and p["gram_G1"]["after"] < p["gram_G1"]["before"]
    assert p["voc_V2"]["verdict"] == "used_wrong" and not p["voc_V2"]["small_step"] and p["gram_G1"]["small_step"]
    drop = lambda k: p[k]["before"] - p[k]["after"]
    assert 0 < drop("gram_G1") < drop("voc_V2")


def test_the_not_used_step_is_a_quarter_of_the_used_well_gain_at_the_same_score(c):
    ScoreService().record(U, "gram_G1", "practice", 0.9, "typed")
    base = _now("gram_G1")
    r = _post(c, ex="ex_E1", results=[_res("voc_V1", 1.0), _res("voc_V2", 1.0)], not_used=["gram_G1"], passed=True)
    ref = ScoreService().get(U, "gram_G1", skill="practice")
    assert ref.score - base == pytest.approx(UNUSED_FACTOR * 0.3 * (100 - base), rel=0.05)    # the step: 0.25 x GAIN_K x headroom (the two blanks are v, not g)
    assert _parts(r)["gram_G1"]["small_step"] is True


@pytest.mark.parametrize("passed", [True, False])
def test_a_quiz_is_all_or_nothing(c, passed):
    r = _post(c, ex="ex_Q1", results=[], passed=passed)
    assert r.status_code == 200
    for p in r.json["summary"]["parts"]:
        assert (p["after"] > p["before"]) if passed else (p["after"] < p["before"])
    assert {p["verdict"] for p in r.json["summary"]["parts"]} == {"used_well" if passed else "used_wrong"}
    assert not any(p["small_step"] for p in r.json["summary"]["parts"])
    assert "presumed" not in str(r.json)                                                # D2: no "presumed" anywhere


def test_exercise_row_is_one_when_passed_and_zero_when_failed(c):
    _post(c, ex="ex_Q1", results=[], passed=True)
    assert _now("ex_Q1") > 0
    first = _now("ex_Q1")
    _post(c, ex="ex_Q1", results=[], passed=False)
    assert _now("ex_Q1") < first


def test_not_used_changes_the_score_only_not_stability_or_the_leech_window(c, db):
    with db.session_scope() as s:
        g = s.query(Score).filter(Score.user_id == U, Score.element_id == "gram_G1").one()
        stab, recent = g.stability, g.recent
    _post(c, results=[_res("voc_V1", 1.0), _res("voc_V2", 1.0)], not_used=["gram_G1"], passed=False)
    with db.session_scope() as s:
        g = s.query(Score).filter(Score.user_id == U, Score.element_id == "gram_G1").one()
        assert (g.stability, g.recent) == (stab, recent)                                # D7


# ---- an exercise linked to nothing (D6) ---------------------------------------------------------------------------------
def test_an_exercise_linked_to_no_element_writes_nothing(c, db):
    r = _post(c, ex="ex_N1", results=[], passed=True)
    assert r.status_code == 200 and r.json["scored"] is False and r.json["summary"]["parts"] == [] and r.json["total"] == 0
    with db.session_scope() as s:
        assert s.query(Score).filter(Score.user_id == U, Score.element_id == "ex_N1").count() == 0
        assert s.query(ProgressTracking).filter(ProgressTracking.element_id == "ex_N1").count() == 0


# ---- the body (D9, SC-38) -----------------------------------------------------------------------------------------------
def test_passed_must_be_a_boolean(c):
    assert _post(c, results=[_res("voc_V1", 1.0)], passed="yes").status_code == 400


def test_not_used_must_be_linked_and_not_also_a_result(c):
    assert _post(c, results=[_res("voc_V1", 1.0)], not_used=["voc_V9"]).status_code == 400
    assert _post(c, results=[_res("voc_V1", 1.0)], not_used=["voc_V1"]).status_code == 400


def test_an_old_client_without_passed_is_guessed_from_its_results_and_logged(c, caplog):
    body = {"exercise_id": "ex_E1", "results": [_res("voc_V1", 1.0), _res("voc_V2", 0.0)], "attempt": 1, "final": True, "duration_ms": 10, "hint_used": False}
    with caplog.at_level(logging.INFO):
        r = c.post("/api/exercise/score", json=body)
    assert r.status_code == 200 and "exercise.score.passed_guessed" in caplog.text
    assert all(x["after"] >= x["before"] for x in r.json["summary"]["parts"])           # mean 0.5 -> guessed passed: nothing falls


# ---- D13 / D14 / D16: effective before, the face's own move, INV-1 per answered face --------------------------------------
def _age(db, element_id, days, score):
    with db.session_scope() as s:
        for row in s.query(Score).filter(Score.user_id == U, Score.element_id.like(f"{element_id}%")):
            row.score, row.last_seen_at, row.stability = score, datetime.now() - timedelta(days=days), 2.0


def test_a_decayed_row_shows_its_effective_score_as_before_and_does_not_fall(c, db):
    _age(db, "gram_G1", 20, 100.0)                                                      # stored 100, really ~10 today (analysis C1)
    r = _post(c, results=[_res("voc_V1", 1.0), _res("voc_V2", 1.0)], not_used=["gram_G1"], passed=True)
    p = _parts(r)["gram_G1"]
    assert p["before"] < 20 and p["after"] >= p["before"]


def test_a_decayed_calligraphy_style_row_never_shows_a_fall_on_a_pass(c, db):
    _age(db, "voc_V2", 30, 100.0)
    r = _post(c, results=[_res("voc_V1", 1.0), _res("voc_V2", 0.0)], not_used=["gram_G1"], passed=True)
    assert all(p["after"] >= p["before"] for p in r.json["summary"]["parts"])


def test_a_phantom_100_row_never_falls_on_a_pass(c, db):
    with db.session_scope() as s:                                                        # never answered, stored 100 (analysis R5, data untouched)
        g = s.query(Score).filter(Score.user_id == U, Score.element_id == "gram_G1").one()
        g.score, g.last_seen_at = 100.0, None
    r = _post(c, results=[_res("voc_V1", 1.0), _res("voc_V2", 0.0)], not_used=["gram_G1"], passed=True)
    assert all(p["after"] >= p["before"] for p in r.json["summary"]["parts"])


def test_a_new_face_shows_its_own_move_with_the_combined_score_under_it(c, db):
    with db.session_scope() as s:
        s.query(Score).filter(Score.user_id == U, Score.element_id.like("voc_V1%")).delete(synchronize_session=False)
    r = _post(c, results=[_res("voc_V1", 1.0), _res("voc_V2", 1.0)], not_used=["gram_G1"], passed=True)
    p = _parts(r)["voc_V1"]
    assert p["before"] == 0 and p["after"] == pytest.approx(28.0) and "combined" in p       # D14: 0 -> 28, not the parent mean dipping


def test_a_grammar_crossing_five_answers_does_not_drop_on_a_pass(c, db):
    for _ in range(4):
        _post(c, results=[_res("voc_V1", 1.0), _res("voc_V2", 1.0)], not_used=["gram_G1"], passed=True)
    r = _post(c, results=[_res("voc_V1", 1.0), _res("voc_V2", 1.0), _res("gram_G1", 1.0, "recognition")], passed=True)
    assert all(p["after"] >= p["before"] for p in r.json["summary"]["parts"])


# ---- hint cap before the factor, day cap after (D1) ---------------------------------------------------------------------
def test_hint_caps_before_the_factor(c):
    free = _post(c, results=[_res("voc_V1", 1.0)], not_used=["voc_V2", "gram_G1"], passed=True)
    step_free = _parts(free)["gram_G1"]
    hinted = _post(c, ex="ex_E1", results=[_res("voc_V1", 1.0)], not_used=["voc_V2", "gram_G1"], passed=True, hints=["grammar"])
    step_hint = _parts(hinted)["gram_G1"]
    assert step_hint["hint_capped"] and not step_free["hint_capped"]
    gain = lambda p, base: p["after"] - base
    assert gain(step_hint, step_hint["before"]) < gain(step_free, step_free["before"])      # cap 0.75 halves k, then the quarter: the step is smaller, still a gain
    assert gain(step_hint, step_hint["before"]) > 0


# ---- D10: the pass bars never decide an element's direction -------------------------------------------------------------
import inspect

from lapp.services.exercises.credit import plan_credit
from lapp.services.features import ExerciseService
from lapp.utils.scoring import PASS_BARS


@pytest.mark.parametrize("kind,bar", sorted(PASS_BARS.items()))
def test_a_passed_answer_at_its_bar_never_lowers_a_used_well_element(c, kind, bar):
    """The credit receives `passed` and verdicts only: an answer just above its kind's bar (a part quality of `bar`, `passed` true) leaves a used-well element up."""
    r = _post(c, results=[_res("voc_V1", max(bar, 0.5)), _res("voc_V2", 0.0)], not_used=["gram_G1"], passed=True)
    p = _parts(r)
    assert p["voc_V1"]["after"] >= p["voc_V1"]["before"] and all(x["after"] >= x["before"] for x in p.values())


def test_the_credit_never_receives_the_blended_evaluator_score():
    names = set(inspect.signature(ExerciseService.credit).parameters) | set(inspect.signature(plan_credit).parameters)
    assert not names & {"score", "similarity", "grammar_error_rate", "blended"}


@pytest.mark.parametrize("passed", [True, False])
def test_plan_credit_matrix(passed):
    steps = {s["element_id"]: s for s in plan_credit(["a", "b", "c", "d"], [{"element_id": "a", "quality": 1.0, "skill": "recall", "evidence_type": "typed"},
                                                                         {"element_id": "b", "quality": 0.0, "skill": "recall", "evidence_type": "typed"}],
                                                   ["c"], passed, skill="recall", evidence_type="typed")}
    assert steps["a"]["verdict"] == "used_well" and not steps["a"]["unused"] and steps["a"]["quality"] == 1.0
    assert steps["b"]["verdict"] == "used_wrong" and steps["b"]["unused"] is passed          # a pass: the small step; a fail: the normal loss
    assert steps["c"]["verdict"] == "not_used" and steps["c"]["unused"] and steps["c"]["quality"] == (1.0 if passed else 0.0)
    assert steps["d"]["verdict"] == ("used_well" if passed else "used_wrong") and not steps["d"]["unused"]    # nothing says: used, follows the outcome


def test_an_override_credits_the_results_only():
    steps = plan_credit(["a", "b"], [{"element_id": "a", "quality": 1.0, "skill": "recall", "evidence_type": "typed"}], [], True, skill="recall", evidence_type="typed", complete=False)
    assert [s["element_id"] for s in steps] == ["a"]


# ---- "I was right" (AE-8): lifts what fell short, once; a failed quiz is lifted too -----------------------------------------
def _override(c, ex, results=(), passed=False, **over):
    body = {"attempt_id": "att1", "results": list(results), "attempt": 1, "duration_ms": 10, "hint_used": False, "hints": [], "passed": passed, **over}
    return c.post(f"/api/exercise/{ex}/override", json=body)


def test_i_was_right_on_a_failed_quiz_lifts_the_presumed_elements_once(c):
    r1 = _post(c, ex="ex_Q1", results=[], passed=False)
    lost = {p["element_id"]: p["after"] for p in r1.json["summary"]["parts"]}
    o = _override(c, "ex_Q1")
    assert o.json["credited"] is True and all(p["after"] > lost[p["element_id"]] for p in o.json["summary"]["parts"])
    assert _override(c, "ex_Q1").json == {"success": True, "credited": False}


def test_i_was_right_does_not_lift_an_element_found_not_used(c):
    _post(c, results=[_res("voc_V1", 1.0), _res("voc_V2", 0.0)], not_used=["gram_G1"], passed=False)
    o = _override(c, "ex_E1", [_res("voc_V1", 1.0), _res("voc_V2", 0.0)], not_used=["gram_G1"])
    assert {p["element_id"] for p in o.json["summary"]["parts"]} == {"voc_V2"}
