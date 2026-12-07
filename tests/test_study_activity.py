"""The streak is per learner: 20 answers (or a finished queue) validate the learner's day, whatever the language."""
from datetime import date
from unittest.mock import patch

from lapp.services.data_collection import StudyActivity     # services before schemas: import-order quirk
from lapp.core.database import db_manager
from lapp.models.containers import Language
from lapp.models.data_collection import LearnerDay
from lapp.models.system_data import User
from lapp.schemas.data_collection.progress_tracking import ProgressTrackingDict

U = "user_S1"
CLOCK = "lapp.services.data_collection.study_activity.learner_today"


def _seed(db, languages=("lang_S1",)):
    with db.session_scope() as s:
        db.insert(User(id=U, username="s", email="s@x.com"), session=s, commit=False)
        s.flush()
        for lang in languages:
            db.insert(Language(id=lang, user_id=U, name=lang, target_iso639_2t="jpn"), session=s, commit=False)


def _answer(lang, day, n=1):
    with patch(CLOCK, return_value=day):
        for _ in range(n):
            status = StudyActivity().record(U, lang, ProgressTrackingDict(
                element_id="voc_1", element_type="vocabulary", element_status="learning",
                score_before=0.0, score_after=10.0, result=True, duration_ms=1000.0), tz="UTC")
    return status


def test_validates_at_20_not_19(db):
    _seed(db)
    assert not _answer("lang_S1", date(2026, 11, 2), 19).validated
    last = _answer("lang_S1", date(2026, 11, 2))
    assert last.validated and last.just_validated and last.streak == 1


def test_queue_completion_validates_with_fewer(db):
    _seed(db)
    _answer("lang_S1", date(2026, 11, 2), 3)
    with patch(CLOCK, return_value=date(2026, 11, 2)):
        status = StudyActivity().complete_queue(U, "lang_S1", tz="UTC")
        again = StudyActivity().complete_queue(U, "lang_S1", tz="UTC")
    assert status.validated and status.streak == 1
    assert not again.just_validated and again.streak == 1          # idempotent


def test_two_languages_one_validation_streak_continues(db):
    _seed(db, ("lang_S1", "lang_S2"))
    _answer("lang_S1", date(2026, 11, 2), 20)
    _answer("lang_S1", date(2026, 11, 3), 10)
    status = _answer("lang_S2", date(2026, 11, 3), 10)               # 20 together, across languages
    assert status.validated and status.streak == 2
    with db.session_scope() as s:
        assert s.query(LearnerDay).filter_by(user_id=U, validated=True).count() == 2


def test_gap_resets_streak(db):
    _seed(db)
    _answer("lang_S1", date(2026, 11, 2), 20)
    assert _answer("lang_S1", date(2026, 11, 4), 20).streak == 1


def test_deleting_a_language_keeps_the_streak(db):
    _seed(db, ("lang_S1", "lang_S2"))
    _answer("lang_S2", date(2026, 11, 2), 20)
    from lapp.services import LanguageService
    assert LanguageService().delete("lang_S2")
    with db.session_scope() as s:
        row = s.query(LearnerDay).filter_by(user_id=U, day=date(2026, 11, 2)).one()
        assert row.validated and row.streak_length == 1


def _linked(lang, day, element, card):
    from lapp.services.data_collection import study_activity
    with patch(CLOCK, return_value=day), patch.object(study_activity, "review_card_id", return_value=card):
        return StudyActivity().record(U, lang, ProgressTrackingDict(
            element_id=element, element_type="vocabulary", element_status="learning", score_before=0.0, score_after=10.0,
            result=True, duration_ms=1000.0), tz="UTC")


def _day_answers(day):
    with db_manager.session_scope() as s:
        return s.query(LearnerDay).filter_by(user_id=U, day=day).one().answers


def test_linked_element_rows_are_not_answers_and_do_not_validate_the_day(db):
    """ST-10: the streak minimum counts cards. 19 cards plus 19 rows an exercise wrote for its elements is still 19 answers."""
    _seed(db)
    day = date(2026, 11, 2)
    _answer("lang_S1", day, 19)
    for _ in range(19):
        status = _linked("lang_S1", day, "voc_2", "ex_E1")        # linked row: scored, not counted
    assert _day_answers(day) == 19 and not status.validated and status.answers == 19
    assert _answer("lang_S1", day).validated                  # the 20th card validates


def test_a_card_whose_element_is_the_card_counts_and_a_legacy_row_without_card_id_counts(db):
    _seed(db)
    day = date(2026, 11, 2)
    _linked("lang_S1", day, "voc_1", "voc_1")                      # the card itself
    _linked("lang_S1", day, "ex_E1", "ex_E1")                      # an exercise's own row
    with patch(CLOCK, return_value=day):
        StudyActivity().record(U, "lang_S1", ProgressTrackingDict(
            element_id="voc_9", element_type="vocabulary", element_status="learning", score_before=0.0, score_after=1.0,
            result=True, duration_ms=1.0), tz="UTC")
    with db_manager.session_scope() as s:                     # make the third row a legacy one (no card_id)
        from lapp.models.data_collection import ProgressTracking
        s.query(ProgressTracking).filter_by(element_id="voc_9").update({"card_id": None})
    assert _day_answers(day) == 3
