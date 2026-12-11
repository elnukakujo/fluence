"""Pure scoring engine (spec 2): decay on read, stability, evidence weights, day cap, levels, leech.

No I/O, no database: every formula of the score model lives here so it can be unit-tested.
Numbers come from the owner's decisions (docs/superpowers/specs/2026-11-14-scoring-and-data-model-design.md)
and are read from shared/study-constants.json; only the TODO(owner) ones below live here.

Gain is proportional to the headroom (SC-31): a perfect answer closes GAIN_K of the gap to 100, a miss loses GAIN_K of the score.
"""
from __future__ import annotations

import json
from dataclasses import dataclass, replace
from datetime import date, datetime, tzinfo
from pathlib import Path
from typing import Literal

# The one source for the numbers shared with the client (shared/study-constants.json).
_SHARED = json.loads((Path(__file__).resolve().parents[3] / "shared" / "study-constants.json").read_text(encoding="utf-8"))

INITIAL_STABILITY_DAYS = _SHARED["score"]["initialStabilityDays"]
STABILITY_CAP_DAYS = _SHARED["score"]["stabilityCapDays"]
DAY_GAIN_CAP = _SHARED["score"]["dayGainCap"]
EVIDENCE_WEIGHTS = _SHARED["score"]["evidenceWeights"]
WEAK_BELOW = _SHARED["levels"]["weakBelow"]
KNOWN_FROM = _SHARED["levels"]["knownFrom"]
MASTERED_FROM = _SHARED["levels"]["masteredFrom"]
LEECH_WRONG = _SHARED["leech"]["enter"]["wrong"]
LEECH_WINDOW = _SHARED["leech"]["enter"]["window"]
LEECH_LEAVE_IN_ROW = _SHARED["leech"]["leaveCorrectInRow"]
GRAMMAR_MIN_ANSWERS = _SHARED["grammarBlend"]["minAnswers"]
GRAMMAR_ANCHOR = _SHARED["grammarBlend"]["anchorScore"]
GRAMMAR_FLOOR = _SHARED["grammarBlend"]["floorWeight"]
GAIN_K = _SHARED["score"]["gainK"]                     # share of the headroom (right) or of the score (wrong) one full answer moves
GROWTH_GAP_DAYS = _SHARED["score"]["growthGapHours"] / 24   # stability grows only when this long has passed since the last answer
DECAY_FLOOR = _SHARED["score"]["decayFloor"]           # an answered row never fades below this (it stays Weak, not Unseen)
# TODO(owner): quality at/above which an answer counts as correct (stability x2, leech streak). 0.5 = "hard" is a pass that earns nothing.
CORRECT_AT = 0.5
# Exercise credit (SC-35..39, owner decision D1): the small step an element gets when it is not used (or, on a passed exercise, used wrongly) is this share of
# a perfect answer's gain / a miss's loss. TODO(owner): "about a quarter".
UNUSED_FACTOR = 0.25
# Pass bars of the evaluated exercise kinds (strict `>` on the blended score, spec §8): the ONE place. Closed kinds have no bar (the runner decides).
# TODO(owner): quality at/above which an evaluated answer passes; dictation 0.80 mirrors translate until the user sets it (was TODO(user)).
PASS_BARS = {"speaking": 0.70, "type_in_the_blank": 0.70, "organize": 0.65, "translate": 0.80, "answering": 0.55,
             "conversation": 0.50, "essay": 0.45, "dictation": 0.80}
DEFAULT_PASS_BAR = 0.5
# TODO(owner): smallest stability after repeated wrong answers (÷2 each time); never reaches 0.
MIN_STABILITY_DAYS = 0.5

# Hints (hint-choice, round 4). TODO(user): the cap values are stand-ins, `hints.caps` = best quality after 0 / 1 / 2+ hint steps.
HINT_CAPS = _SHARED["hints"]["caps"]
# What each element kind can be given on a card, by API name; a grammar card has no hint menu yet.
CARD_HINTS = {"Vocabulary": ("shape", "phonetic", "example", "word_type"), "Calligraphy": ("strokes", "phonetic", "shape_meaning"), "Grammar": ()}
# What an exercise hint concerns: its API name -> the element kind whose credit it lowers (the related-characters hint credits calligraphy, characters are components).
EXERCISE_HINTS = {"vocabulary": "Vocabulary", "grammar": "Grammar", "calligraphy": "Calligraphy"}
# (element kind, hint type) -> that hint lowers that kind's credit. Today every card hint falls on the answered face's skill (TODO(user): a
# pronunciation or listening skill would take the phonetic entries); "any" (an assisted multiple-choice answer, a legacy body) is every kind.
HINT_AFFECTS = frozenset({(k, t) for k, ts in CARD_HINTS.items() for t in ts} | {(k, t) for t, k in EXERCISE_HINTS.items()})
ANY_HINT = "any"

Level = Literal["learning", "known", "mastered"]


def hint_steps(kind: str, hints) -> int:
    """How many hint steps lower `kind`'s credit: one per different hint type that concerns it (`any` counts once, for every kind)."""
    return sum(t == ANY_HINT and kind in CARD_HINTS or (kind, t) in HINT_AFFECTS for t in set(hints or ()))


def hint_types(hints) -> str | None:
    """What `progress_tracking.hint_types` stores: the list as text, `""` for no hint, None when the client sent no list."""
    return None if hints is None else ",".join(hints)


def hint_cap(steps: int) -> float:
    """Best quality an answer can earn after `steps` hint steps; the last cap holds for more."""
    return HINT_CAPS[min(max(steps, 0), len(HINT_CAPS) - 1)]


@dataclass(frozen=True)
class ScoreState:
    score: float                       # as of last_seen_at (never pre-decayed)
    stability: float                   # days for the score to halve
    last_seen_at: datetime | None
    recent: str = ""                   # up to 8 chars "0"/"1", newest last
    is_leech: bool = False
    day_date: date | None = None       # learner-local day of day_gain
    day_gain: float = 0.0


def effective_score(score: float, stability: float, last_seen_at: datetime | None, now: datetime) -> float:
    """Score as of `now`: halves every `stability` days. No decay if never seen or last_seen is in the future."""
    if last_seen_at is None or last_seen_at >= now:
        return score
    days = (now - last_seen_at).total_seconds() / 86400
    return max(score * 0.5 ** (days / stability), min(score, DECAY_FLOOR))   # SC-32: never below the floor, never raised by it


def level_for(score: float) -> Level:
    return "mastered" if score >= MASTERED_FROM else "known" if score >= KNOWN_FROM else "learning"


def is_weak(score: float) -> bool:
    return score < WEAK_BELOW


def _local_day(now: datetime, tz: tzinfo | None) -> date:
    return (now.astimezone(tz) if tz else now).date()   # a naive `now` is server local time: astimezone converts it too


def apply_answer(state: ScoreState, quality: float, evidence_weight: float, now: datetime,
                 tz: tzinfo | None = None, *, unused: bool = False) -> ScoreState:
    """decay -> weighted symmetric delta -> same-day gain cap -> stability -> recent/leech.
    `unused` (SC-37): the small step of an element the exercise did not test: the delta is UNUSED_FACTOR of the normal one, and only the score moves
    (stability, recent, leech untouched); decay still applies and last_seen_at is set, otherwise the stored score would decay twice."""
    quality = min(max(quality, 0.0), 1.0)
    score = effective_score(state.score, state.stability, state.last_seen_at, now)

    today = _local_day(now, tz)
    day_gain = state.day_gain if state.day_date == today else 0.0
    k = (quality - 0.5) * 2 * evidence_weight * GAIN_K * (UNUSED_FACTOR if unused else 1.0)   # signed share of the headroom / of the score
    delta = k * (100.0 - score) if k > 0 else k * score
    if delta > 0:                                     # the cap limits the day's NET gain (SC-34); losses are never capped
        delta = min(delta, max(0.0, DAY_GAIN_CAP - day_gain))
    day_gain = max(0.0, day_gain + delta)             # a loss gives allowance back, so a bad streak can be climbed out of the same day
    score = min(max(score + delta, 0.0), 100.0)

    if unused:
        return replace(state, score=score, last_seen_at=now, day_date=today, day_gain=day_gain)
    correct = quality >= CORRECT_AT
    spaced = state.last_seen_at is None or (now - state.last_seen_at).total_seconds() / 86400 >= GROWTH_GAP_DAYS
    stability = (state.stability * 2 if spaced else state.stability) if correct else state.stability / 2   # SC-31
    stability = min(max(stability, MIN_STABILITY_DAYS), STABILITY_CAP_DAYS)

    recent = (state.recent + ("1" if correct else "0"))[-LEECH_WINDOW:]
    is_leech = state.is_leech
    if not is_leech and recent.count("0") >= LEECH_WRONG:
        is_leech = True
    elif is_leech and recent.endswith("1" * LEECH_LEAVE_IN_ROW):
        is_leech = False

    return replace(state, score=score, stability=stability, last_seen_at=now, recent=recent,
                   is_leech=is_leech, day_date=today, day_gain=day_gain)


def grammar_weight(practice_score: float | None, practice_answers: int) -> float:
    """Weight `w` of the reading card in a grammar's score (SC-30): the exercises take over step by step, one GRAMMAR_MIN_ANSWERS-th per
    graded answer (D15), as the exercise score reaches GRAMMAR_ANCHOR, down to GRAMMAR_FLOOR. Failed exercises keep it at 1."""
    if practice_score is None or practice_answers < 1:
        return 1.0
    progress = min(1.0, max(0.0, practice_score) / GRAMMAR_ANCHOR) * min(1.0, practice_answers / GRAMMAR_MIN_ANSWERS)
    return 1.0 - (1.0 - GRAMMAR_FLOOR) * progress


def grammar_blend(reading: float, practice: float | None, practice_answers: int) -> float:
    w = grammar_weight(practice, practice_answers)
    return reading if practice is None else w * reading + (1.0 - w) * practice


def is_replaced(weight: float) -> bool:
    """The reading card is fully replaced by exercises."""
    return weight <= GRAMMAR_FLOOR
