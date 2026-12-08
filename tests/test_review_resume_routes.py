"""/api/review/<language>/resume: the pending review of a learner, validated at the boundary and private to its owner (RC-29)."""
import pytest

from test_study_goal import _seed
from lapp.services.auth import AuthService

URL = "/api/review/lang_L1/resume"
BODY = {"scope_key": "daily", "session_id": "s1", "card_ids": ["voc_V0#front", "gram_G0", "ex_E0"], "queue_len": 2, "swaps": 0, "done": ["voc_V0#front"]}


def client(app, user="user_U1"):
    c = app.test_client()
    c.set_cookie("session_token", AuthService().create_session(user, remember=False))
    return c


def test_put_get_list_delete(app, db):
    _seed(db)
    c = client(app)
    assert c.put(URL, json=BODY).status_code == 200
    assert c.get(URL).get_json() == [{"scope_key": "daily", "session_id": "s1", "done": 1, "total": 2, "name": None}]
    one = c.get(URL + "?scope=daily").get_json()
    assert one["card_ids"] == BODY["card_ids"] and one["done"] == ["voc_V0#front"] and one["queue_len"] == 2
    assert c.delete(URL + "?scope=daily").status_code == 200
    assert c.get(URL + "?scope=daily").get_json() is None and c.get(URL).get_json() == []
    assert c.delete(URL + "?scope=daily").status_code == 200        # a missing row is a no-op


@pytest.mark.parametrize("patch", [
    {"scope_key": "lesson:"}, {"scope_key": "type:word"}, {"scope_key": "tag:a b"}, {"scope_key": 5},
    {"session_id": "bad id!"}, {"session_id": "x" * 65}, {"session_id": ""},
    {"card_ids": ["x" * 81]}, {"card_ids": [f"c{i}" for i in range(1001)]}, {"card_ids": "nope"}, {"card_ids": [1]},
    {"queue_len": -1}, {"queue_len": 9}, {"queue_len": "2"}, {"swaps": -1}, {"swaps": "a"}, {"done": "x"}, {"done": [3]},
])
def test_malformed_bodies_are_refused(app, db, patch):
    _seed(db)
    assert client(app).put(URL, json={**BODY, **patch}).status_code == 400


def test_read_and_delete_validate_the_scope_too(app, db):
    _seed(db)
    c = client(app)
    assert c.get(URL + "?scope=nope").status_code == 400
    assert c.delete(URL + "?scope=nope").status_code == 400
    assert c.delete(URL + "?scope=").status_code == 400


def test_anonymous_gets_401_and_a_stranger_403(app, db):
    _seed(db)
    assert app.test_client().get(URL).status_code == 401
    other = client(app, "user_U2")
    assert other.get(URL).status_code == 403 and other.put(URL, json=BODY).status_code == 403
    assert client(app).put("/api/review/lang_missing/resume", json=BODY).status_code == 404


def test_another_users_row_is_never_visible_or_overwritten(app, db):
    _seed(db)
    client(app).put(URL, json=BODY)
    # A collaborator has a row of their own: the owner's row is untouched by their writes.
    from lapp.services.data_collection.review_resume import ReviewResumeService
    ReviewResumeService().put("user_U2", "lang_L1", "daily", "theirs", ["gram_G1"], 1, 0, [])
    assert client(app).get(URL + "?scope=daily").get_json()["session_id"] == "s1"
    assert ReviewResumeService().get("user_U2", "lang_L1", "daily")["session_id"] == "theirs"


def test_resume_queue_serves_the_pile_as_cards(app, db):
    _seed(db)
    c = client(app)
    assert c.get(URL + "/queue?scope=daily").get_json() is None
    c.put(URL, json={**BODY, "card_ids": ["voc_V1#back", "gram_G0", "voc_V1#front", "gone_X9"], "queue_len": 3, "done": ["gram_G0", "gone_X9"]})
    body = c.get(URL + "/queue?scope=daily").get_json()
    assert body["session_id"] == "s1" and body["done"] == ["gram_G0", "gone_X9"]
    assert [i.get("card_id") or i["id"] for i in body["items"]] == ["voc_V1#back", "gram_G0", "voc_V1#front"]
    assert [i["spare"] for i in body["items"]] == [False, False, False]
    assert "score" in body["items"][0] or "is_leech" in body["items"][0]       # merged with the learner's scores like any queue


def test_one_pending_review_per_language_409_for_the_same_session_and_for_a_custom_one(app, db):
    _seed(db)
    c = client(app)
    c.put(URL, json=BODY)
    assert c.put(URL, json={**BODY, "scope_key": "tag:tag_1"}).status_code == 409                    # same session, another scope
    assert c.put(URL, json={**BODY, "scope_key": "free", "session_id": "s2"}).status_code == 409     # a custom review while another is pending
    assert c.get(URL).get_json()[0]["scope_key"] == "daily"
    assert c.put(URL, json={**BODY, "scope_key": "tag:tag_1", "session_id": "s2"}).status_code == 200  # another session of another scope replaces
    assert c.get(URL).get_json() == [{"scope_key": "tag:tag_1", "session_id": "s2", "done": 1, "total": 2, "name": None}]
    assert c.get(URL + "?scope=daily").get_json() is None
    assert c.delete(URL).status_code == 200 and c.get(URL).get_json() == []                           # no scope: drops the language's row


def test_the_custom_review_is_stored_too_one_per_language(app, db):
    """`free` (a custom review's explicit ids, frozen as its pile) is a scope like the others; a second custom review replaces the first."""
    _seed(db)
    c = client(app)
    assert c.put(URL, json={**BODY, "scope_key": "free"}).status_code == 200
    assert c.put(URL, json={**BODY, "scope_key": "free", "session_id": "s2", "card_ids": ["gram_G0"], "queue_len": 1, "done": []}).status_code == 200
    assert c.get(URL).get_json() == [{"scope_key": "free", "session_id": "s2", "done": 0, "total": 1, "name": None}]
    assert c.get(URL + "?scope=free").get_json()["card_ids"] == ["gram_G0"]
    assert c.delete(URL + "?scope=free").status_code == 200 and c.get(URL).get_json() == []
