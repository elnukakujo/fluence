"""RD-147 one-off: release only the exercises held for "no grammar linked"; every other reason stays."""
import importlib.util
from pathlib import Path

from sqlalchemy import text

from lapp.models.containers import Language, Lesson
from lapp.models.features import Exercise
from lapp.models.system_data import User

spec = importlib.util.spec_from_file_location("release", Path(__file__).parents[1] / "scripts" / "release_no_grammar_linked_2026_12_06.py")
release = importlib.util.module_from_spec(spec)
spec.loader.exec_module(release)

REASONS = {"ex_1": "no grammar linked", "ex_2": "no association found", "ex_3": "links to confirm: a", "ex_4": None, "ex_5": "no grammar linked"}


def _seed(db):
    with db.session_scope() as s:
        for u in ("user_A", "user_B"):
            db.insert(User(id=u, username=u, email=f"{u}@x.com"), session=s, commit=False)
        s.flush()
        for u, lang in (("user_A", "lang_A"), ("user_B", "lang_B")):
            db.insert(Language(id=lang, user_id=u, name=lang, target_iso639_2t="jpn"), session=s, commit=False)
            s.flush()
            db.insert(Lesson(id=f"lesson_{u}", user_id=u, language_id=lang, title="t"), session=s, commit=False)
        s.flush()
        for i, (eid, reason) in enumerate(REASONS.items()):
            lesson = "lesson_user_B" if eid == "ex_5" else "lesson_user_A"
            s.add(Exercise(id=eid, lesson_id=lesson, exercise_type="answering", question=f"q{i}", answer="a", review_reason=reason))


def _reasons(db):
    with db.session_scope() as s:
        return {e.id: e.review_reason for e in s.query(Exercise).all()}


def test_dry_run_lists_and_writes_nothing(db):
    _seed(db)
    with db.engine.connect() as c:
        assert [r[0] for r in release.release(c)] == ["ex_1", "ex_5"]
        assert [r[0] for r in release.release(c, "user_A")] == ["ex_1"]
    assert _reasons(db) == REASONS


def test_apply_clears_only_that_reason(db):
    _seed(db)
    with db.engine.connect() as c:
        release.release(c, apply=True)
        c.commit()
    assert _reasons(db) == {**REASONS, "ex_1": None, "ex_5": None}


def test_apply_for_one_user_leaves_the_other(db):
    _seed(db)
    with db.engine.connect() as c:
        release.release(c, "user_A", apply=True)
        c.commit()
    assert _reasons(db)["ex_1"] is None and _reasons(db)["ex_5"] == "no grammar linked"
