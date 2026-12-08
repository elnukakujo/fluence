"""The pending review goes with its language and with its user (RC-29)."""
from datetime import date

from lapp.core.database import db_manager
from lapp.models.containers import Language
from lapp.models.data_collection import ReviewResume
from lapp.models.system_data import User


def _row(db, s, scope="daily"):
    return db.insert(ReviewResume(id=db.generate_new_id(ReviewResume, session=s), user_id="user_U1", language_id="lang_L1", scope_key=scope,
                                  session_id="s1", card_ids=["voc_V1#front"], queue_len=1, done=[], day=date(2026, 12, 8)), session=s, commit=False)


def _seed(db):
    with db.session_scope() as s:
        db.insert(User(id="user_U1", username="a", email="a@x.com"), session=s, commit=False)
        db.insert(Language(id="lang_L1", user_id="user_U1", name="J", target_iso639_2t="jpn"), session=s, commit=False)
        _row(db, s)


def test_row_round_trips_its_json(db):
    _seed(db)
    with db.session_scope() as s:
        r = s.query(ReviewResume).one()
        assert r.card_ids == ["voc_V1#front"] and r.queue_len == 1 and r.id.startswith("rres_R")


def test_deleting_the_language_removes_the_row(db):
    _seed(db)
    with db.session_scope() as s:
        s.execute(Language.__table__.delete().where(Language.id == "lang_L1"))
    with db.session_scope() as s:
        assert s.query(ReviewResume).count() == 0


def test_deleting_the_user_removes_the_row(db):
    _seed(db)
    with db.session_scope() as s:       # a collaborator's row: the language stays when that user goes
        db.insert(User(id="user_U2", username="b", email="b@x.com"), session=s, commit=False)
        s.flush()
        s.add(ReviewResume(id="rres_R9", user_id="user_U2", language_id="lang_L1", scope_key="daily", session_id="s2", card_ids=[], queue_len=0, done=[], day=date(2026, 12, 8)))
    with db.session_scope() as s:
        s.execute(User.__table__.delete().where(User.id == "user_U2"))
    with db.session_scope() as s:
        assert [r.id for r in s.query(ReviewResume)] == ["rres_R1"]


def test_only_one_row_per_learner_and_language(db):
    import pytest
    from sqlalchemy.exc import IntegrityError
    _seed(db)
    with pytest.raises(IntegrityError):
        with db.session_scope() as s:           # (db.insert would swallow the violation)
            s.add(ReviewResume(id="rres_R7", user_id="user_U1", language_id="lang_L1", scope_key="tag:tag_1", session_id="s2", card_ids=[], queue_len=0, done=[], day=date(2026, 12, 8)))
            s.flush()
