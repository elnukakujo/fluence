"""Server guard for exercise links (ticket exercise-links-backfill, owner rule 2026-12-11).

User-facing create/update (routes) refuse: no link, unknown ids, a NEW link to another lesson's element.
Internal callers (ingestion, generator, scripts) keep working but an unlinked exercise is always flagged.
"""
from lapp.models.components import Word
from lapp.models.containers import Language, Lesson
from lapp.models.features import Exercise, Vocabulary
from lapp.models.system_data import User
from lapp.schemas import ExerciseDict
from lapp.services import ExerciseService
from lapp.services.auth import AuthService

BODY = {"lesson_id": "lesson_L1", "exercise_type": "essay", "question": "q", "answer": "a"}


def _seed(db):
    with db.session_scope() as s:
        db.insert(User(id="user_U1", username="a", email="a@x.com"), session=s, commit=False)
        db.insert(Language(id="lang_L1", user_id="user_U1", name="J", target_iso639_2t="jpn"), session=s, commit=False)
        for n in (1, 2):
            db.insert(Lesson(id=f"lesson_L{n}", user_id="user_U1", language_id="lang_L1", title="L", position=n), session=s, commit=False)
            db.insert(Word(id=f"word_W{n}", language_id="lang_L1", word=f"w{n}"), session=s, commit=False)
            db.insert(Vocabulary(id=f"voc_V{n}", lesson_id=f"lesson_L{n}", word_id=f"word_W{n}"), session=s, commit=False)


def _client(app):
    c = app.test_client()
    c.set_cookie("session_token", AuthService().create_session("user_U1", remember=False))
    return c


def _links(db, ex_id):
    with db.session_scope() as s:
        return [v.id for v in s.get(Exercise, ex_id).related_vocabulary]


def _count(db):
    with db.session_scope() as s:
        return s.query(Exercise).count()


def _err(r, code):
    assert r.status_code == 400 and r.get_json()["error"] == code, r.get_json()
    return r.get_json()


def test_create_without_link_is_refused(app, db):
    _seed(db)
    _err(_client(app).post("/api/exercise/", json=BODY), "exercise_link_required")
    _err(_client(app).post("/api/exercise/", json={**BODY, "related_vocabulary": []}), "exercise_link_required")
    assert _count(db) == 0


def test_create_with_unknown_ids_is_refused_and_names_them(app, db):
    _seed(db)
    r = _client(app).post("/api/exercise/", json={**BODY, "related_vocabulary": ["voc_V1", "voc_NOPE"]})
    assert _err(r, "unknown_link_ids")["ids"] == ["voc_NOPE"]
    assert _count(db) == 0


def test_create_with_a_link_to_another_lesson_is_refused(app, db):
    _seed(db)
    r = _client(app).post("/api/exercise/", json={**BODY, "related_vocabulary": ["voc_V2"]})
    assert _err(r, "link_other_lesson")["ids"] == ["voc_V2"]
    assert _count(db) == 0


def test_create_with_a_link_of_its_own_lesson_works(app, db):
    _seed(db)
    r = _client(app).post("/api/exercise/", json={**BODY, "related_vocabulary": ["voc_V1"]})
    assert r.status_code == 201 and r.get_json()["exercise"]["review_reason"] is None


def _linked(app, db):
    _seed(db)
    return _client(app).post("/api/exercise/", json={**BODY, "related_vocabulary": ["voc_V1"]}).get_json()["exercise"]["id"]


def test_update_that_empties_the_links_is_refused_and_changes_nothing(app, db):
    ex = _linked(app, db)
    _err(_client(app).put(f"/api/exercise/{ex}", json={**BODY, "question": "new", "related_vocabulary": []}), "exercise_link_required")
    assert _links(db, ex) == ["voc_V1"]
    with db.session_scope() as s:
        assert s.get(Exercise, ex).question == "q"


def test_update_with_unknown_id_or_new_foreign_link_is_refused(app, db):
    ex = _linked(app, db)
    _err(_client(app).put(f"/api/exercise/{ex}", json={**BODY, "related_vocabulary": ["voc_V1", "voc_NOPE"]}), "unknown_link_ids")
    _err(_client(app).put(f"/api/exercise/{ex}", json={**BODY, "related_vocabulary": ["voc_V1", "voc_V2"]}), "link_other_lesson")
    assert _links(db, ex) == ["voc_V1"]


def test_update_keeps_a_foreign_link_already_stored(app, db):
    _seed(db)
    with db.session_scope() as s:   # an old exercise linked across lessons
        ex = Exercise(id="ex_E1", lesson_id="lesson_L1", exercise_type="essay", question="q", answer="a")
        ex.related_vocabulary = [s.get(Vocabulary, "voc_V2")]
        db.insert(ex, session=s, commit=False)
    r = _client(app).put("/api/exercise/ex_E1", json={**BODY, "question": "edited", "related_vocabulary": ["voc_V2"]})
    assert r.status_code == 200 and _links(db, "ex_E1") == ["voc_V2"]


def test_update_without_links_sent_keeps_links_but_refuses_an_unlinked_exercise(app, db):
    ex = _linked(app, db)
    assert _client(app).put(f"/api/exercise/{ex}", json={**BODY, "question": "n"}).status_code == 200
    with db.session_scope() as s:
        db.insert(Exercise(id="ex_E9", lesson_id="lesson_L1", exercise_type="essay", question="q", answer="a", review_reason="no association found"), session=s, commit=False)
    _err(_client(app).put("/api/exercise/ex_E9", json={**BODY, "review_reason": None}), "exercise_link_required")


def test_internal_create_without_link_is_flagged(db):
    _seed(db)
    ex = ExerciseService().create(ExerciseDict(**BODY), as_dict=True)
    assert ex["review_reason"] == "no association found" and ex["needs"] == ["review"]


def test_internal_create_keeps_its_own_reason_and_unlinked_updates_get_flagged(db):
    _seed(db)
    own = ExerciseService().create(ExerciseDict(**BODY, review_reason="links to confirm: x"), as_dict=True)
    assert own["review_reason"] == "links to confirm: x"
    linked = ExerciseService().create(ExerciseDict(**BODY, related_vocabulary=["voc_V2"]), as_dict=True)   # internal: any lesson
    assert linked["review_reason"] is None
    with db.session_scope() as s:   # a link-less exercise saved by a script path
        db.insert(Exercise(id="ex_E5", lesson_id="lesson_L1", exercise_type="essay", question="q", answer="a"), session=s, commit=False)
    assert ExerciseService().update("ex_E5", ExerciseDict(**{**BODY, "question": "q2"}), as_dict=True)["review_reason"] == "no association found"
