from datetime import date, datetime
from sqlalchemy import JSON, Column, Date, DateTime, ForeignKey, Integer, String, UniqueConstraint

from ...core.database import Base


class ReviewResume(Base):
    """The one pending review of a learner in a language, whatever its scope (RC-29): the live pile of card ids, the answered ones, the session id."""
    __tablename__ = 'review_resume'
    __table_args__ = (UniqueConstraint('user_id', 'language_id', name='uq_review_resume_language'),)

    id = Column(String, primary_key=True, index=True)
    user_id = Column(String, ForeignKey('user.id', ondelete='CASCADE'), nullable=False)
    language_id = Column(String, ForeignKey('language.id', ondelete='CASCADE'), nullable=False)
    scope_key = Column(String, nullable=False)                        # daily, free, lesson:<id>, tag:<id>, source:<id>, type:<type>: what is pending, not part of the key
    session_id = Column(String, nullable=False)
    card_ids = Column(JSON, nullable=False)                           # the pile in order: queue slots, then spares; a swap edits it in place
    queue_len = Column(Integer, nullable=False)                       # leading entries of card_ids that are queue slots
    swaps = Column(Integer, nullable=False, default=0)                # swaps applied to the pile so far: the newer pile of one session has more
    done = Column(JSON, nullable=False, default=list)                 # answered card ids, a subset of card_ids
    day = Column(Date, nullable=False)                                # the learner's day of the last write
    updated_at = Column(DateTime, default=datetime.now, onupdate=datetime.now, nullable=False)
