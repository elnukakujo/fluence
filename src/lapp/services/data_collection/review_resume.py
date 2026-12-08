"""The one pending review of a learner per language, whatever its scope (RC-29): one row, merged by the rules of the spec (review-resume-server-design)."""
from datetime import datetime
from typing import Optional

from sqlalchemy.orm import Session

from ...core.database import db_manager, transactional
from ...models.containers import Lesson
from ...models.data_collection import ReviewResume
from ...models.system_data import Source, Tag
from ...utils.learner_clock import learner_today
from ..system_data.prefs_view import prefs_for


class ScopeConflict(Exception):
    """A write that would turn the pending review into another scope without a restart (HTTP 409)."""


def merge_piles(stored: tuple[list[str], int, int], sent: tuple[list[str], int, int], done: list[str]) -> tuple[list[str], int, int]:
    """The pile two writes of one session end up with; each is (card ids, slots, swaps made so far). A `sent` list that is not a permutation of
    `stored`, or counts the slots differently, is ignored. Otherwise one whole list wins (never a mix, so no card is duplicated or lost):
    the one with more swaps (the newer pile of one device), then the one with more answered cards inside its slots, then the smaller JSON text.
    Symmetric: arrival order is irrelevant. Two devices that swapped differently keep one device's swaps; the other's rejected card can be swapped again."""
    (ids, q, _), (new_ids, new_q, _) = stored, sent
    if new_q != q or sorted(new_ids) != sorted(ids):
        return stored
    done_set = set(done)
    return min(stored, sent, key=lambda t: (-t[2], -len(done_set.intersection(t[0][:q])), ",".join(t[0])))


class ReviewResumeService:
    def _today(self, user_id: str, language_id: str, now: Optional[datetime], session: Session):
        return learner_today(prefs_for(user_id, language_id, session).timezone, now)

    def _row(self, user_id: str, language_id: str, today, session: Session) -> Optional[ReviewResume]:
        """The live row of the language; one from an earlier learner day is deleted on sight (no job)."""
        row = session.query(ReviewResume).filter_by(user_id=user_id, language_id=language_id).first()
        if row is not None and row.day != today:
            session.delete(row)
            session.flush()
            return None
        return row

    @staticmethod
    def _full(row: ReviewResume) -> dict:
        return {"session_id": row.session_id, "card_ids": row.card_ids, "queue_len": row.queue_len, "swaps": row.swaps, "done": row.done}

    @staticmethod
    def _name(row: ReviewResume, session: Session) -> Optional[str]:
        """What a lesson, tag or source scope is called, for the Resume button; only the learner's own (the id came from the client), else None."""
        kind, _, ident = row.scope_key.partition(":")
        col = {"lesson": (Lesson.title, Lesson.language_id == row.language_id), "tag": (Tag.name, Tag.user_id == row.user_id),
               "source": (Source.title, Source.user_id == row.user_id)}.get(kind)
        return None if col is None else session.query(col[0]).filter(col[0].class_.id == ident, col[1]).scalar()

    def _count(self, row: ReviewResume, session: Session) -> dict:
        return {"scope_key": row.scope_key, "session_id": row.session_id, "total": row.queue_len, "name": self._name(row, session),
                "done": len(set(row.done).intersection(row.card_ids[:row.queue_len]))}

    @transactional
    def pending(self, user_id: str, language_id: str, now: Optional[datetime] = None, session: Optional[Session] = None) -> list[dict]:
        today = self._today(user_id, language_id, now, session)
        row = self._row(user_id, language_id, today, session)
        return [] if row is None else [self._count(row, session)]

    @transactional
    def get(self, user_id: str, language_id: str, scope_key: Optional[str] = None, now: Optional[datetime] = None, session: Optional[Session] = None) -> Optional[dict]:
        """The pending review, or None; with a `scope_key` only when that is the scope that is pending."""
        row = self._row(user_id, language_id, self._today(user_id, language_id, now, session), session)
        return None if row is None or (scope_key and row.scope_key != scope_key) else self._full(row)

    @transactional
    def put(self, user_id: str, language_id: str, scope_key: str, session_id: str, card_ids: list[str], queue_len: int, swaps: int, done: list[str],
            now: Optional[datetime] = None, session: Optional[Session] = None) -> dict:
        today = self._today(user_id, language_id, now, session)
        row = self._row(user_id, language_id, today, session)
        if row is not None and row.scope_key != scope_key and (row.session_id == session_id or scope_key == "free"):
            raise ScopeConflict(row.scope_key)         # one review per language: a custom one (or a client bug) never replaces another scope; a restart comes first
        if row is None:
            row = ReviewResume(id=db_manager.generate_new_id(ReviewResume, session=session), user_id=user_id, language_id=language_id)
            session.add(row)
        elif row.session_id == session_id:            # the same session on another device (or the same again): nothing is lost
            done = [*row.done, *(d for d in done if d not in row.done)]
            card_ids, queue_len, swaps = merge_piles((row.card_ids, row.queue_len, row.swaps), (card_ids, queue_len, swaps), done)
        row.scope_key, row.session_id, row.card_ids, row.queue_len, row.swaps, row.day = scope_key, session_id, list(card_ids), queue_len, swaps, today
        pile = set(row.card_ids)
        row.done = [d for d in dict.fromkeys(done) if d in pile]
        session.flush()
        return self._full(row)

    @transactional
    def clear(self, user_id: str, language_id: str, scope_key: Optional[str] = None, session: Optional[Session] = None) -> bool:
        """Drop the pending review (of that scope only, when given)."""
        q = session.query(ReviewResume).filter_by(user_id=user_id, language_id=language_id)
        return bool((q.filter_by(scope_key=scope_key) if scope_key else q).delete())
