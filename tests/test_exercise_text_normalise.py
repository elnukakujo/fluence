"""Write-time normaliser: one shape for stored exercise text (owner decision 2026-12-09, ui-polish-exercises-nav-heatmap)."""
import importlib.util
from pathlib import Path

from lapp.models.containers import Language, Lesson
from lapp.models.features import Exercise
from lapp.models.system_data import User
from lapp.schemas.features import ExerciseDict
from lapp.services.exercises.content import normalise_exercise, normalise_text
from lapp.services.features.exercise import ExerciseService

spec = importlib.util.spec_from_file_location("dry", Path(__file__).parents[1] / "scripts" / "normalise_exercise_text_dry_run_2026_12_09.py")
dry = importlib.util.module_from_spec(spec)
spec.loader.exec_module(dry)


def test_text_rules():
    assert normalise_text("  a\r\nb\\nc \n") == "a\nb\nc"
    assert normalise_text(" \n\t ") == ""
    assert normalise_text("one\ntwo") == "one\ntwo"          # single breaks are kept (owner)


def test_blank_segments_keep_their_edge_spaces():
    out = normalise_exercise({"question": " q ", "content": {"segments": ["I ", "\\n he ", " x"], "blanks": [{"answer": "a"}, {"answer": "b"}]}})
    assert out["question"] == "q"
    assert out["content"]["segments"] == ["I ", "\n he ", " x"] and out["content"]["blanks"][0] == {"answer": "a"}


def test_idempotent():
    once = normalise_exercise({"question": "a\\nb ", "text_support": "  ", "answer": " x"})
    assert normalise_exercise(once) == once


def _lesson(db):
    with db.session_scope() as s:
        db.insert(User(id="user_N", username="n", email="n@x.com"), session=s, commit=False)
        s.flush()
        db.insert(Language(id="lang_N", user_id="user_N", name="l", target_iso639_2t="jpn"), session=s, commit=False)
        s.flush()
        db.insert(Lesson(id="lesson_N", user_id="user_N", language_id="lang_N", title="t"), session=s, commit=False)


def test_service_create_and_update_normalise(db):
    _lesson(db)
    ex = ExerciseService().create(ExerciseDict(lesson_id="lesson_N", exercise_type="essay", question="  Write\\nnow ", answer="a", text_support="   "), as_dict=True)
    assert (ex["question"], ex["text_support"]) == ("Write\nnow", "")
    up = ExerciseService().update(ex["id"], ExerciseDict(lesson_id="lesson_N", exercise_type="essay", question="b\r\nc "), as_dict=True)
    assert up["question"] == "b\nc"


def test_dry_run_lists_only_what_would_change_and_writes_nothing(db):
    _lesson(db)
    with db.session_scope() as s:
        s.add(Exercise(id="ex_dirty", lesson_id="lesson_N", exercise_type="essay", question="a\\nb", answer="x"))
        s.add(Exercise(id="ex_clean", lesson_id="lesson_N", exercise_type="essay", question="a\nb", answer="x"))
    with db.engine.connect() as c:
        assert dry.dry_run(c) == ["ex_dirty"]
        assert dry.dry_run(c) == ["ex_dirty"]           # nothing was written, so the second run sees the same
    with db.session_scope() as s:
        assert s.get(Exercise, "ex_dirty").question == "a\\nb"
