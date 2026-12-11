"""Exercise links, round 2 (exercise-links-backfill, owner 2026-12-11): O1 generator own-lesson links, O2a partial update,
O2b clone keeps mapped links, O2c deleting an element flags the exercise it orphans."""
from lapp.models.components import Word
from lapp.models.containers import Language, Lesson
from lapp.models.features import Exercise, Grammar, Vocabulary
from lapp.models.system_data import User
from lapp.schemas import ExerciseDict
from lapp.services import ExerciseService
from lapp.services.exercise_generation.planner import PoolItem
from lapp.services.system_data import CollaborationService

NO = "no association found"
BASE = {"exercise_type": "essay", "question": "q", "answer": "a"}


def _seed(db):
    with db.session_scope() as s:
        db.insert(User(id="user_U1", username="a", email="a@x.com"), session=s, commit=False)
        db.insert(User(id="user_U2", username="b", email="b@x.com"), session=s, commit=False)
        db.insert(Language(id="lang_L1", user_id="user_U1", name="J", target_iso639_2t="jpn", source_iso639_2t="eng"), session=s, commit=False)
        db.insert(Lesson(id="lesson_L1", user_id="user_U1", language_id="lang_L1", title="L1", position=1), session=s, commit=False)
        db.insert(Word(id="word_W1", language_id="lang_L1", word="w1"), session=s, commit=False)
        db.insert(Vocabulary(id="voc_V1", lesson_id="lesson_L1", word_id="word_W1"), session=s, commit=False)
        db.insert(Grammar(id="gram_G1", lesson_id="lesson_L1", title="g", explanation="e"), session=s, commit=False)
        ex = Exercise(id="ex_E1", lesson_id="lesson_L1", exercise_type="essay", question="q", answer="a")
        ex.related_vocabulary = [s.get(Vocabulary, "voc_V1")]
        ex.related_grammar = [s.get(Grammar, "gram_G1")]
        db.insert(ex, session=s, commit=False)


def test_generator_links_only_own_lesson_elements_and_flags_the_rest():
    from lapp.services.exercise_generation.generate import keep_own_links, link_reason
    pool = [PoolItem("vocabulary", "voc_own", "cat", 0, True), PoolItem("vocabulary", "voc_far", "dog", 0, False)]
    item = {"related_vocabulary": ["voc_own", "voc_far"], "related_grammar": [], "related_calligraphy": []}
    only_far = {"related_vocabulary": ["voc_far"], "related_grammar": [], "related_calligraphy": []}
    keep_own_links([item, only_far], pool)
    assert item["related_vocabulary"] == ["voc_own"]
    assert only_far["related_vocabulary"] == [] and link_reason(only_far, pool) == NO


def test_update_with_only_some_lists_keeps_the_omitted_ones(db):
    _seed(db)
    with db.session_scope() as s:
        ExerciseService().update("ex_E1", ExerciseDict(lesson_id="lesson_L1", **BASE, related_vocabulary=["voc_V1"]), session=s, strict=True)
    with db.session_scope() as s:
        e = s.get(Exercise, "ex_E1")
        assert [g.id for g in e.related_grammar] == ["gram_G1"] and [v.id for v in e.related_vocabulary] == ["voc_V1"]


def test_update_with_an_explicit_empty_list_clears_only_that_list(db):
    _seed(db)
    with db.session_scope() as s:
        ExerciseService().update("ex_E1", ExerciseDict(lesson_id="lesson_L1", **BASE, related_grammar=[]), session=s, strict=True)
    with db.session_scope() as s:
        e = s.get(Exercise, "ex_E1")
        assert e.related_grammar == [] and [v.id for v in e.related_vocabulary] == ["voc_V1"]


def _fork(db):
    c = CollaborationService().invite("user_U1", "user_U2", "language", "lang_L1")
    CollaborationService().accept(c.id)
    CollaborationService().remove(c.id)


def test_clone_keeps_links_mapped_to_the_cloned_elements(db):
    _seed(db)
    _fork(db)
    with db.session_scope() as s:
        copy = s.query(Exercise).join(Lesson, Exercise.lesson_id == Lesson.id).filter(Lesson.user_id == "user_U2").one()
        assert [v.lesson_id for v in copy.related_vocabulary] == [copy.lesson_id]
        assert [v.id for v in copy.related_vocabulary] != ["voc_V1"] and len(copy.related_grammar) == 1
        assert not copy.review_reason


def test_clone_without_any_link_is_flagged(db):
    _seed(db)
    with db.session_scope() as s:
        s.get(Exercise, "ex_E1").related_vocabulary = []
        s.get(Exercise, "ex_E1").related_grammar = []
    _fork(db)
    with db.session_scope() as s:
        copy = s.query(Exercise).join(Lesson, Exercise.lesson_id == Lesson.id).filter(Lesson.user_id == "user_U2").one()
        assert copy.review_reason == NO


def test_deleting_the_last_linked_element_keeps_and_flags_the_exercise(db):
    from lapp.services import GrammarService, VocabularyService
    _seed(db)
    with db.session_scope() as s:
        VocabularyService().delete("voc_V1", session=s)
    with db.session_scope() as s:
        assert not s.get(Exercise, "ex_E1").review_reason        # a grammar is still linked
        GrammarService().delete("gram_G1", session=s)
    with db.session_scope() as s:
        assert s.get(Exercise, "ex_E1").review_reason == NO


def test_bulk_delete_flags_the_orphan_too(db):
    from lapp.services.bulk import BulkElementService
    _seed(db)
    with db.session_scope() as s:
        BulkElementService().delete(["voc_V1", "gram_G1"], session=s)
    with db.session_scope() as s:
        assert s.get(Exercise, "ex_E1").review_reason == NO
