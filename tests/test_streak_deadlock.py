"""Finishing the queue while the last answer is still being written must not deadlock (500 on POST /review/<lang>/complete).

`StudyActivity.record` writes daily_stats -> commitment_log -> learner_day; `complete_queue` validated learner_day first and then
wrote daily_stats / commitment_log: opposite lock orders on the same rows. The test forces the interleaving that Postgres
turns into a deadlock (the client posts the last grade and calls /complete at the same moment)."""
import threading
from datetime import date
from unittest.mock import patch

from lapp.services.data_collection import StudyActivity     # services before schemas: import-order quirk
from lapp.services.data_collection import study_activity as sa
from lapp.models.containers import Language
from lapp.models.system_data import User
from lapp.schemas.data_collection.progress_tracking import ProgressTrackingDict

U, LANG, DAY = "user_D1", "lang_D1", date(2026, 11, 2)
CLOCK = "lapp.services.data_collection.study_activity.learner_today"


def _answer():
    return StudyActivity().record(U, LANG, ProgressTrackingDict(
        element_id="voc_1", element_type="vocabulary", element_status="learning",
        score_before=0.0, score_after=10.0, result=True, duration_ms=1000.0), tz="UTC")


def test_complete_while_the_last_answer_is_written_does_not_deadlock(app, db):
    with db.session_scope() as s:
        db.insert(User(id=U, username="d", email="d@x.com"), session=s, commit=False)
        s.flush()
        db.insert(Language(id=LANG, user_id=U, name=LANG, target_iso639_2t="jpn"), session=s, commit=False)
    with patch(CLOCK, return_value=DAY):
        _answer()                                           # a first answer: the day can validate on completion

    answer_holds_stats, complete_holds_day = threading.Event(), threading.Event()
    real_log, real_mark = sa.commitment_log_service.apply_progress_tracking, sa.daily_stats_service.mark_streak_day
    outcome: dict[str, object] = {}

    def log_then_wait(*a, **kw):           # the answer has written daily_stats and commitment_log; complete runs now, before the answer's learner_day write
        result = real_log(*a, **kw)
        answer_holds_stats.set()
        complete_holds_day.wait(5)
        return result

    def mark_after_signal(*a, **kw):       # complete holds learner_day (validated) and now writes the streak into daily_stats
        complete_holds_day.set()
        return real_mark(*a, **kw)

    def run(name, fn):
        with app.app_context():
            try:
                outcome[name] = fn()
            except Exception as e:              # noqa: BLE001 - the test reports whatever the database raised
                outcome[name] = e

    with patch(CLOCK, return_value=DAY), patch.object(sa.commitment_log_service, "apply_progress_tracking", log_then_wait), patch.object(sa.daily_stats_service, "mark_streak_day", mark_after_signal):   # one patch for both threads (patches are global)
        t1 = threading.Thread(target=run, args=("answer", _answer))
        t1.start()
        assert answer_holds_stats.wait(5)
        t2 = threading.Thread(target=run, args=("complete", lambda: StudyActivity().complete_queue(U, LANG, tz="UTC")))
        t2.start()
        t1.join(15), t2.join(15)

    assert not isinstance(outcome["answer"], Exception), outcome["answer"]
    assert not isinstance(outcome["complete"], Exception), outcome["complete"]
    assert outcome["complete"].validated                  # the finished queue still validates the day (streak kept)
