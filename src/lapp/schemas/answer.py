from typing import Literal, Optional

from pydantic import BaseModel, Field, StrictBool

from ..utils.element_kinds import kind_of
from ..utils.scoring import ANY_HINT, CARD_HINTS, EXERCISE_HINTS


def _hint_list(hints: Optional[list], allowed) -> Optional[list]:
    """`hints` is the authority when present (even empty); an unknown or wrong-kind type is a 400, duplicates collapse."""
    if hints is None:
        return None
    bad = [h for h in hints if h not in (*allowed, ANY_HINT)]
    if bad:
        raise ValueError(f"hint type {bad[0]!r} is not valid here")
    return list(dict.fromkeys(hints))


class AnswerPayload(BaseModel):
    """One graded answer, as every score route receives it. Out-of-range input is a 400, never clamped silently."""
    similarity: float = Field(ge=0, le=1)
    skill: Literal["recognition", "recall"]
    evidence_type: Literal["typed", "spoken", "self_grade", "multiple_choice", "matching"]
    duration_ms: int = Field(ge=0, le=600_000)
    hint_used: bool = False
    hints: Optional[list[str]] = Field(default=None, max_length=8)     # hint types taken (RC-25); None = an old client
    side: Optional[Literal["front", "back"]] = None
    attempt_number: Optional[int] = Field(default=None, ge=1)     # exercises only


def parse_answer(element_id: str, data: dict) -> AnswerPayload:
    """Validate a score body for an element; ValueError (pydantic's included) means HTTP 400."""
    payload = AnswerPayload.model_validate(data)
    kind = kind_of(element_id)
    if payload.skill not in ((kind.skills if kind else ()) or ("recall",)):     # exercises keep the one `recall` row
        raise ValueError(f"skill {payload.skill!r} is not valid for {kind.name if kind else element_id}")
    payload.hints = _hint_list(payload.hints, CARD_HINTS.get(kind.name, ()) if kind else ())
    return payload


class ExerciseResult(BaseModel):
    """What one blank / pair / whole exercise says about one element."""
    element_id: str
    quality: float = Field(ge=0, le=1)
    skill: Literal["recognition", "recall"]
    evidence_type: Literal["typed", "spoken", "self_grade", "multiple_choice", "matching"]


class ExerciseAnswer(BaseModel):
    """An exercise attempt: the server credits only the `final` one (EX-D2)."""
    results: list[ExerciseResult] = Field(default_factory=list)       # the parts that name an element; empty for a quiz (all-or-nothing, D2)
    passed: Optional[StrictBool] = None            # the runner's / the evaluator's outcome (SC-38); None = an old client, the server guesses and logs it
    not_used: list[str] = Field(default_factory=list, max_length=200)    # linked ids a part, a rule or the AI found not used
    skill: Literal["recognition", "recall"] = "recall"        # what the exercise type trains on a vocabulary that no part names
    evidence_type: Optional[Literal["typed", "spoken", "self_grade", "multiple_choice", "matching"]] = None    # how the answer was given (the exercise's own row)
    attempt: int = Field(ge=1)
    final: bool
    duration_ms: int = Field(ge=0, le=600_000)
    hint_used: bool = False
    hints: Optional[list[str]] = Field(default=None, max_length=8)     # `vocabulary` | `grammar` | `calligraphy` | `any`; None = an old client

    @property
    def hint_types(self) -> list[str]:
        """The list the server caps from: an old client's `hint_used` means every kind."""
        return self.hints if self.hints is not None else ([ANY_HINT] if self.hint_used else [])


def parse_exercise_answer(data: dict) -> ExerciseAnswer:
    """Validate an exercise score body; ValueError (pydantic's included) means HTTP 400. Each result's skill must exist for its element's kind."""
    answer = ExerciseAnswer.model_validate(data)
    answer.hints = _hint_list(answer.hints, EXERCISE_HINTS)
    for r in answer.results:
        parse_answer(r.element_id, {"similarity": r.quality, "skill": r.skill, "evidence_type": r.evidence_type, "duration_ms": answer.duration_ms})
    return answer
