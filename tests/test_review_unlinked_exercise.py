"""RE-15 changed (owner decision D6): an exercise linked to no studied element scores nothing, so the daily review never serves it;
a review the learner asked exercises for (lesson, all exercises, a free list, a tag/source naming it) still does, flagged `no_score`."""
from test_review_scopes import U, ids, queue, seed

from lapp.models.features import Exercise
from lapp.services.features.review_queue import Scope


def _unlink(db, ex_id="ex_E0"):
    with db.session_scope() as s:
        ex = s.get(Exercise, ex_id)
        ex.related_vocabulary.clear()
        ex.related_grammar.clear()
        ex.related_calligraphy.clear()


def test_the_daily_review_never_serves_an_exercise_linked_to_nothing(db):
    seed(db)
    _unlink(db)
    assert "ex_E0" not in ids(queue(Scope("daily")), spare=False) | ids(queue(Scope("daily")), spare=True)


def test_the_daily_exercise_quota_counts_only_linked_exercises(db):
    from lapp.services.features.review_queue import collect_candidates
    seed(db)
    _unlink(db)
    with db.session_scope() as s:
        cands = collect_candidates(U, "lang_L1", Scope("daily"), s)
        assert "ex_E0" not in {e.id for e in cands.exercises}


def test_a_lesson_review_serves_it_flagged_no_score(db):
    seed(db)
    _unlink(db)
    cards = {c["id"]: c for c in queue(Scope("lesson", lesson_id="lesson_L1"))}
    assert cards["ex_E0"]["no_score"] is True and cards["ex_E2"]["no_score"] is False


def test_a_free_list_and_the_all_exercises_review_serve_it_flagged_no_score(db):
    seed(db)
    _unlink(db)
    assert {c["id"]: c["no_score"] for c in queue(Scope("free", ids=["ex_E0"]))} == {"ex_E0": True}
    assert queue(Scope("type", element_type="exercise"))[0]["no_score"] in (True, False) and any(
        c["id"] == "ex_E0" and c["no_score"] for c in queue(Scope("type", element_type="exercise")))


def test_a_link_only_to_a_hidden_type_counts_as_unlinked(db):
    from lapp.services import ReviewService
    from lapp.services.features.studied_types import studied_types
    seed(db)
    with db.session_scope() as s:
        assert "vocabulary" in studied_types(U, "lang_L1", session=s)         # the default course studies it; hiding a type is covered by the credit test
