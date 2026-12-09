from sqlalchemy import Column, String, Integer, Float, Boolean

from ..base import BaseDataCollectionModel
from ...core.database import db_manager
from ...utils import resolve_element_model

class ProgressTracking(BaseDataCollectionModel):
    __tablename__ = 'progress_tracking'

    element_type = Column(String, nullable=False)
    element_status = Column(String, nullable=False)
    score_before = Column(Float, nullable=False)
    score_after = Column(Float, nullable=False)
    result = Column(Boolean, nullable=False)
    duration_ms = Column(Float, nullable=False)
    hint_used = Column(Boolean, nullable=True)
    hint_types = Column(String, nullable=True)      # comma-separated hint types taken (RC-25); NULL = not recorded (old rows, old clients)
    attempt_number = Column(Integer, nullable=True)
    daily_goal_reached_before = Column(Boolean, nullable=True)     # the learner's day was already validated when this answer came in (was `session_completed`)
    skill = Column(String, nullable=True)
    evidence_type = Column(String, nullable=True)
    level_before = Column(String, nullable=True)
    level_after = Column(String, nullable=True)
    session_id = Column(String, nullable=True, index=True)       # one review session (ST-9)
    card_id = Column(String, nullable=True)                      # the card these rows belong to: the exercise id for every row an exercise wrote
    difficulty_before = Column(Float, nullable=True)
    difficulty_after = Column(Float, nullable=True)

    # Foreign keys
    element_id = Column(String, nullable=False)  # No FK — BaseElementModel is abstract

    @property
    def counts_as_card(self) -> bool:
        """RC-27/ST-10: the one definition of "an answer" for every counter (daily stats, learner day). A row an exercise wrote for a
        linked element is scored, not counted; legacy rows without `card_id` count."""
        return self.card_id is None or self.element_id == self.card_id

    def get_element(self):
        """Resolve element_id to its concrete model instance."""
        if not self.element_id:
            return None

        model_class = resolve_element_model(self.element_id)
        if model_class is None:
            raise ValueError(f"Unknown element prefix in id '{self.element_id}'")

        # Reuse self's own session (see the equivalent comment on
        # BaseElementModel.get_progress_tracking in models/base.py) — an
        # "independent" session here would really be the same thread-local
        # scoped session as an active caller transaction, and closing it
        # prematurely silently discards that transaction's pending writes.
        from sqlalchemy.orm import object_session
        return db_manager.find_by_attr(model_class, {"id": self.element_id}, session=object_session(self))

    def to_dict(self, include_relations: bool = True) -> dict:
        base = {
            **super().to_dict(),
            "element_id": self.element_id,
            "element_type": self.element_type,
            "element_status": self.element_status,
            "score_before": self.score_before,
            "score_after": self.score_after,
            "result": self.result,
            "duration_ms": self.duration_ms,
            "hint_used": self.hint_used,
            "attempt_number": self.attempt_number,
            "daily_goal_reached_before": self.daily_goal_reached_before,
        }
        if include_relations:
            base["element"] = self.get_element().to_dict() if self.get_element() else None
        return base