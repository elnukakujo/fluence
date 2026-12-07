from ingestion_seeds import client_for, make_language, make_user
from lapp.models.features import Exercise
from lapp.services.ingestion.exercises import link_to_elements
from lapp.services.ingestion.jobs import IngestionJobService

VOC = [("voc_V1", "bonjour"), ("voc_V2", "chat")]
GRAM = [("gram_G1", "Present tense")]
CALL = [("call_C1", "中")]


def test_an_exercise_links_every_element_it_mentions():
    fields = {"question": "Say Bonjour in the present tense", "answer": "", "text_support": None, "content": None}
    assert link_to_elements(fields, VOC, GRAM, CALL) == {"related_vocabulary": ["voc_V1"], "related_grammar": ["gram_G1"], "related_calligraphy": []}
    fields = {"question": "Which is 中?", "answer": "chat", "text_support": None, "content": {"options": ["chat"], "correct": [0]}}
    out = link_to_elements(fields, VOC, GRAM, CALL)
    assert out["related_vocabulary"] == ["voc_V2"] and out["related_calligraphy"] == ["call_C1"]


def test_an_unrelated_exercise_links_nothing():
    out = link_to_elements({"question": "Describe your day", "answer": "x", "text_support": None, "content": None}, VOC, GRAM, CALL)
    assert out == {"related_vocabulary": [], "related_grammar": [], "related_calligraphy": []}


def _accept(app, db, media_root, elements):
    make_user(db, "user_U1")
    make_language(db, "user_U1")
    client = client_for(app, "user_U1")
    job_id = client.post("/api/ingestion", data={"language_id": "lang_L1", "file": (__import__("io").BytesIO(b"%PDF-1.4"), "n.pdf")},
                         content_type="multipart/form-data").get_json()["job_id"]
    IngestionJobService().update(job_id, status="ready")
    return client.post(f"/api/ingestion/{job_id}/accept", json={"lesson_id": "lesson_L1", "items": [{"word": "hello"}], "elements": elements})


def _ex(question):
    return {"kind": "exercise", "fields": {"exercise_type": "answering", "question": question, "answer": "A", "text_support": None, "content": None}}


def test_accept_links_an_exercise_to_the_vocabulary_and_grammar_of_the_same_import(app, db, media_root, scheduled):
    grammar = {"kind": "grammar", "fields": {"title": "Greeting", "explanation": "Used to greet", "example_sentences": []}}
    res = _accept(app, db, media_root, [_ex("Use Greeting with hello"), grammar])   # exercise listed before the grammar it needs
    assert res.status_code == 200
    with db.session_scope() as s:
        ex = s.query(Exercise).filter(Exercise.lesson_id == "lesson_L1").one()
        assert [v.id for v in ex.related_vocabulary] and [g.title for g in ex.related_grammar] == ["Greeting"]


def test_accept_keeps_an_exercise_that_matches_no_element_flagged(app, db, media_root, scheduled):
    res = _accept(app, db, media_root, [_ex("Describe your day")])
    body = res.get_json()
    assert res.status_code == 200 and body["created_elements"] == 1
    assert any("matches no element" in n for n in body["notes"])
    with db.session_scope() as s:
        ex = s.query(Exercise).one()
        assert ex.review_reason == "no association found" and not ex.related_vocabulary


def test_an_imported_exercise_without_a_grammar_is_ready_when_the_lesson_has_one(app, db, media_root, scheduled):
    """The grammar rule belongs to the generator (EG-15); a parsed exercise linked to some element is not held for lacking a grammar."""
    grammar = {"kind": "grammar", "fields": {"title": "Greeting", "explanation": "Used to greet", "example_sentences": []}}
    res = _accept(app, db, media_root, [_ex("Say hello"), grammar])
    assert res.status_code == 200
    with db.session_scope() as s:
        ex = s.query(Exercise).filter(Exercise.lesson_id == "lesson_L1").one()
        assert not ex.related_grammar and ex.related_vocabulary and ex.review_reason is None


def test_an_imported_exercise_with_its_grammar_is_ready(app, db, media_root, scheduled):
    grammar = {"kind": "grammar", "fields": {"title": "Greeting", "explanation": "Used to greet", "example_sentences": []}}
    _accept(app, db, media_root, [_ex("Use Greeting with hello"), grammar])
    with db.session_scope() as s:
        assert s.query(Exercise).filter(Exercise.lesson_id == "lesson_L1").one().review_reason is None


def test_inflected_forms_link_but_unrelated_words_and_short_words_do_not():
    voc = [("voc_V1", "heißen"), ("voc_V2", "Guten Tag"), ("voc_V3", "ab"), ("voc_V4", "lernen")]
    f = lambda q: link_to_elements({"question": q, "answer": "", "text_support": None, "content": None}, voc, [], [])["related_vocabulary"]
    assert f("Ich heiße Anna.") == ["voc_V1"]                      # heißen → heiße
    assert f("Ich wünsche einen guten Tag!") == ["voc_V2"]          # every word of the label, inflected
    assert f("Wir lernten gestern.") == ["voc_V4"]                  # lernen → lernten
    assert f("Abends gehe ich heim.") == []                         # a short word must match whole: "ab" is not "Abends"
    assert f("Das ist ein Hund.") == []
