"""ST-10 recount of `learner_day.answers`: cards only, answers only, never up, never touching the streak."""
import importlib.util
from datetime import date, datetime
from pathlib import Path

from sqlalchemy import text

from lapp.models.containers import Language
from lapp.models.data_collection import LearnerDay, ProgressTracking
from lapp.models.system_data import User

spec = importlib.util.spec_from_file_location("recount", Path(__file__).parents[1] / "scripts" / "recount_learner_day_2026_12_06.py")
recount = importlib.util.module_from_spec(spec)
spec.loader.exec_module(recount)

U = "user_R1"


def _seed(db):
    with db.session_scope() as s:
        db.insert(User(id=U, username="r", email="r@x.com"), session=s, commit=False)
        s.flush()
        db.insert(Language(id="lang_R1", user_id=U, name="R", target_iso639_2t="jpn"), session=s, commit=False)
        s.flush()
        # day 1: 2 cards + 3 linked rows of one exercise, row says 5 (the bug), validated streak day, length 7
        # day 2: 1 legacy row (no card_id), row says 1: already right
        # day 3: no progress rows at all (language deleted later), row says 4: cannot be recounted
        for n, (day, answers, valid, streak) in enumerate([(date(2026, 11, 2), 5, True, 7), (date(2026, 11, 3), 1, False, 0), (date(2026, 11, 4), 4, True, 9)]):
            s.add(LearnerDay(id=f"lday_D{n}", user_id=U, day=day, answers=answers, validated=valid, streak_length=streak))
        rows = [("voc_1", "voc_1", 2), ("voc_2", "voc_2", 2), ("voc_1", "ex_E1", 2), ("voc_2", "ex_E1", 2), ("ex_E1", "ex_E1", 2), ("voc_3", None, 3)]
        for n, (el, card, d) in enumerate(rows):
            s.add(ProgressTracking(id=f"pt_P{n}", user_id=U, language_id="lang_R1", element_id=el, element_type="vocabulary", element_status="seen",
                                   score_before=0, score_after=1, result=True, duration_ms=1, card_id=card, created_at=datetime(2026, 11, d, 12)))


def _state(db):
    with db.session_scope() as s:
        return {r.day.day: (r.answers, r.validated, r.streak_length) for r in s.query(LearnerDay).all()}


def test_dry_run_reports_and_writes_nothing(db):
    _seed(db)
    before = _state(db)
    with db.engine.connect() as c:
        assert recount.recount(c, U) == [(date(2026, 11, 2), 5, 3)]      # 2 cards + the exercise's own row, not 5 rows
    assert _state(db) == before


def test_apply_fixes_answers_only_and_keeps_streaks_and_unverifiable_days(db):
    _seed(db)
    with db.engine.connect() as c:
        recount.recount(c, U, apply=True)
        c.commit()
    assert _state(db) == {2: (3, True, 7), 3: (1, False, 0), 4: (4, True, 9)}
