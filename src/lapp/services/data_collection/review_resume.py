"""The pending review of a learner per language and scope (RC-29): one row, merged by the rules of the spec (review-resume-server-design)."""
from datetime import datetime
from typing import Optional

from sqlalchemy.orm import Session

from ...core.database import db_manager, transactional
from ...models.data_collection import ReviewResume
from ...utils.learner_clock import learner_today
from ..system_data.prefs_view import prefs_for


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

    def _row(self, user_id: str, language_id: str, scope_key: str, today, session: Session) -> Optional[ReviewResume]:
        """The live row; one from an earlier learner day is deleted on sight (no job)."""
        row = session.query(ReviewResume).filter_by(user_id=user_id, language_id=language_id, scope_key=scope_key).first()
        if row is not None and row.day != today:
            session.delete(row)
            session.flush()
            return None
        return row

    @staticmethod
    def _full(row: ReviewResume) -> dict:
        return {"session_id": row.session_id, "card_ids": row.card_ids, "queue_len": row.queue_len, "swaps": row.swaps, "done": row.done}

    @staticmethod
    def _count(row: ReviewResume) -> dict:
        return {"scope_key": row.scope_key, "session_id": row.session_id, "total": row.queue_len,
                "done": len(set(row.done).intersection(row.card_ids[:row.queue_len]))}

    @transactional
    def pending(self, user_id: str, language_id: str, now: Optional[datetime] = None, session: Optional[Session] = None) -> list[dict]:
        today = self._today(user_id, language_id, now, session)
        rows = session.query(ReviewResume).filter_by(user_id=user_id, language_id=language_id).order_by(ReviewResume.scope_key).all()
        return [self._count(r) for r in rows if self._row(user_id, language_id, r.scope_key, today, session) is not None]

    @transactional
    def get(self, user_id: str, language_id: str, scope_key: str, now: Optional[datetime] = None, session: Optional[Session] = None) -> Optional[dict]:
        row = self._row(user_id, language_id, scope_key, self._today(user_id, language_id, now, session), session)
        return None if row is None else self._full(row)

    @transactional
    def put(self, user_id: str, language_id: str, scope_key: str, session_id: str, card_ids: list[str], queue_len: int, swaps: int, done: list[str],
            now: Optional[datetime] = None, session: Optional[Session] = None) -> dict:
        today = self._today(user_id, language_id, now, session)
        row = self._row(user_id, language_id, scope_key, today, session)
        if row is None:
            row = ReviewResume(id=db_manager.generate_new_id(ReviewResume, session=session), user_id=user_id, language_id=language_id, scope_key=scope_key)
            session.add(row)
        elif row.session_id == session_id:            # the same session on another device (or the same again): nothing is lost
            done = [*row.done, *(d for d in done if d not in row.done)]
            card_ids, queue_len, swaps = merge_piles((row.card_ids, row.queue_len, row.swaps), (card_ids, queue_len, swaps), done)
        row.session_id, row.card_ids, row.queue_len, row.swaps, row.day = session_id, list(card_ids), queue_len, swaps, today
        pile = set(row.card_ids)
        row.done = [d for d in dict.fromkeys(done) if d in pile]
        session.flush()
        return self._full(row)

    @transactional
    def clear(self, user_id: str, language_id: str, scope_key: str, session: Optional[Session] = None) -> bool:
        return bool(session.query(ReviewResume).filter_by(user_id=user_id, language_id=language_id, scope_key=scope_key).delete())
