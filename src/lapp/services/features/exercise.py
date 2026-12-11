from datetime import datetime
from typing import Optional
from sqlalchemy import or_
from sqlalchemy.orm import Session

import logging

from flask import g, has_request_context, request

from ...core.database import db_manager, transactional, resolve_related
from ...models.features import Calligraphy, Exercise, Grammar, Vocabulary
from ...schemas.features import ExerciseDict
from ...schemas.data_collection.progress_tracking import ProgressTrackingDict
from ...models.data_collection import ProgressTracking
from ...models.system_data import Tag, Source, Score, OverrideFlag
from statistics import mean

from ...utils.element_kinds import kind_of
from ...utils.learner_clock import learner_today
from ...utils.scoring import CORRECT_AT, DAY_GAIN_CAP, hint_cap, hint_steps, hint_types, level_for
from ..containers import LessonService
from ..data_collection.study_activity import StudyActivity
from ..system_data import ScoreService
from .calligraphy import CalligraphyService
from .grammar import GrammarService
from .study_goal import StudyGoalService
from .studied_types import studied_types
from .vocabulary import VocabularyService
from ..exercises.credit import plan_credit
from ..exercises.content import normalise_exercise

logger = logging.getLogger(__name__)

lesson_service = LessonService()
calligraphy_service = CalligraphyService()
grammar_service = GrammarService()
vocabulary_service = VocabularyService()
study_activity = StudyActivity()
score_service = ScoreService()

NO_LINK_REASON = "no association found"      # EG-24: the flag an unlinked exercise always carries


class ExerciseLinkError(ValueError):
    """A user-facing save broke the link rules; `code` is the API error, `ids` the offending element ids."""
    def __init__(self, code: str, ids: list[str] | None = None):
        super().__init__(code)
        self.code, self.ids = code, ids or []


class ExerciseService:
    def _serialize(self, exercise: Exercise | None, as_dict: bool, include_relations: bool) -> Exercise | dict | None:
        if not as_dict or exercise is None:
            return exercise
        return exercise.to_dict(include_relations=include_relations)

    def _serialize_list(self, exercises: list[Exercise], as_dict: bool, include_relations: bool) -> list[Exercise] | list[dict]:
        if not as_dict:
            return exercises
        return [exercise.to_dict(include_relations=include_relations) for exercise in exercises]

    def _resolve_associations(
        self,
        calligraphy: Optional[list[str]],
        vocabulary: Optional[list[str]],
        grammar: Optional[list[str]],
        session: Optional[Session],
    ) -> tuple[list, list, list]:
        calligraphies = [
            c
            for cid in (calligraphy or [])
            if (c := calligraphy_service.get_by_id(calligraphy_id=cid, session=session))
        ]
        vocabularies = [
            v
            for vid in (vocabulary or [])
            if (v := vocabulary_service.get_by_id(voc_id=vid, session=session))
        ]
        grammars = [
            g
            for gid in (grammar or [])
            if (g := grammar_service.get_by_id(grammar_id=gid, session=session))
        ]
        return calligraphies, vocabularies, grammars

    @staticmethod
    def _check_links(lesson_id: str, asked: list[str], found: list, kept: set[str]) -> None:
        """Strict (user-facing) rules on a link set: known ids, own lesson (links already stored are `kept`), at least one."""
        have = {o.id for o in found}
        if missing := [i for i in dict.fromkeys(asked) if i not in have]:
            raise ExerciseLinkError("unknown_link_ids", missing)
        if foreign := [o.id for o in found if o.lesson_id != lesson_id and o.id not in kept]:
            raise ExerciseLinkError("link_other_lesson", foreign)     # owner rule 2026-12-11
        if not found:
            raise ExerciseLinkError("exercise_link_required")

    @transactional
    def get_all(
        self,
        language_id: Optional[str] = None,
        lesson_id: Optional[str] = None,
        session: Optional[Session] = None,
        as_dict: bool = False,
        include_relations: bool = True,
    ) -> list[Exercise] | list[dict]:
        assert not (language_id and lesson_id), f"language_id and lesson_id can't both be specified: {language_id}, {lesson_id}"
        if language_id:
            lessons = lesson_service.get_all(language_id=language_id, session=session)
            exercises: list[Exercise] = []
            for lesson in lessons:
                exercises.extend(
                    db_manager.find_all(
                        model_class=Exercise,
                        filters={"lesson_id": lesson.id},
                        session=session,
                    )
                )
        elif lesson_id:
            exercises = db_manager.find_all(
                model_class=Exercise,
                filters={"lesson_id": lesson_id},
                session=session,
            )
        else:
            raise ValueError(f"Requires either language_id or lesson_id but got: {language_id}, {lesson_id}")

        return self._serialize_list(exercises, as_dict, include_relations)

    @transactional
    def get_by_id(
        self,
        ex_id: str,
        session: Optional[Session] = None,
        as_dict: bool = False,
        include_relations: bool = True,
    ) -> Exercise | dict | None:
        exercise = db_manager.find_by_attr(
            model_class=Exercise,
            attr_values={"id": ex_id},
            session=session,
        )
        return self._serialize(exercise, as_dict, include_relations)

    @transactional
    def get_by_level(
        self,
        level: str,
        language_id: Optional[str] = None,
        lesson_id: Optional[str] = None,
        session: Optional[Session] = None,
        as_dict: bool = False,
        include_relations: bool = True,
    ) -> list[Exercise] | list[dict]:
        assert not (language_id and lesson_id), f"language_id and lesson_id can't both be specified: {language_id}, {lesson_id}"

        if language_id:
            lessons = lesson_service.get_all(language_id=language_id, session=session)
            exercises: list[Exercise] = []
            for lesson in lessons:
                exercises.extend(
                    db_manager.find_all(
                        model_class=Exercise,
                        filters={"lesson_id": lesson.id, "level": level},
                        session=session,
                    )
                )
        elif lesson_id:
            exercises = db_manager.find_all(
                model_class=Exercise,
                filters={"lesson_id": lesson_id, "level": level},
                session=session,
            )
        else:
            raise ValueError(f"Requires either language_id or lesson_id but got: {language_id}, {lesson_id}")

        return self._serialize_list(exercises, as_dict, include_relations)

    @transactional
    def create(
        self,
        data: ExerciseDict,
        session: Optional[Session] = None,
        as_dict: bool = False,
        include_relations: bool = True,
        strict: bool = False,
    ) -> Exercise | dict | None:
        """`strict` is for user-facing routes (raises ExerciseLinkError); internal callers keep an unlinked exercise, flagged."""
        lesson = lesson_service.get_by_id(data.lesson_id, session=session)
        if not lesson:
            logger.warning(f"Cannot create exercise, lesson not found: {data.lesson_id}")
            return None

        exercise_data = normalise_exercise(data.model_dump(exclude={'difficulty', 'status', 'score', 'created_at', 'last_seen_at'}, exclude_none=True))

        related_calligraphy = exercise_data.pop("related_calligraphy", None)
        related_vocabulary = exercise_data.pop("related_vocabulary", None)
        related_grammar = exercise_data.pop("related_grammar", None)

        exercise = Exercise(
            id=db_manager.generate_new_id(model_class=Exercise, session=session),
            lesson_id=lesson.id,
            exercise_type=exercise_data.get("exercise_type"),
            question=exercise_data.get("question"),
            answer=exercise_data.get("answer") or "",
            text_support=exercise_data.get("text_support", ""),
            accepted_answers=exercise_data.get("accepted_answers"),
            content=exercise_data.get("content"),
            category=exercise_data.get("category"),
            generation_batch_id=exercise_data.get("generation_batch_id"),
            review_reason=exercise_data.get("review_reason"),
            machine_made=bool(exercise_data.get("machine_made")),
            draft=bool(exercise_data.get("draft")),
            image_files=data.image_files or [],
            audio_files=data.audio_files or [],
            tags=resolve_related(data.tags, Tag, session, anchor=data),
            sources=resolve_related(data.sources, Source, session, anchor=data)
        )
        exercise.related_calligraphy, exercise.related_vocabulary, exercise.related_grammar = self._resolve_associations(
            calligraphy=related_calligraphy,
            vocabulary=related_vocabulary,
            grammar=related_grammar,
            session=session,
        )
        links = [*exercise.related_calligraphy, *exercise.related_vocabulary, *exercise.related_grammar]
        if strict:
            self._check_links(lesson.id, [*(related_calligraphy or []), *(related_vocabulary or []), *(related_grammar or [])], links, set())
        elif not links and not exercise.review_reason:
            exercise.review_reason = NO_LINK_REASON

        result = db_manager.insert(obj=exercise, session=session, commit=False)
        return self._serialize(result, as_dict, include_relations)

    @transactional
    def update(
        self,
        ex_id: str,
        data: ExerciseDict,
        session: Optional[Session] = None,
        as_dict: bool = False,
        include_relations: bool = True,
        strict: bool = False,
    ) -> Exercise | dict | None:
        existing = self.get_by_id(ex_id, session=session)
        if not existing:
            logger.warning(f"Exercise not found: {ex_id}")
            return None

        update_data = normalise_exercise(data.model_dump(exclude={'id', 'lesson_id', 'score', 'difficulty', 'status', 'created_at', 'last_seen_at', 'tags', 'sources'}, exclude_none=True))

        related_calligraphy = update_data.pop("related_calligraphy", None)
        related_vocabulary = update_data.pop("related_vocabulary", None)
        related_grammar = update_data.pop("related_grammar", None)

        given = (related_calligraphy, related_vocabulary, related_grammar)
        current = (existing.related_calligraphy, existing.related_vocabulary, existing.related_grammar)
        # only the lists present in the payload are replaced; an omitted list keeps what it has (owner 2026-12-11)
        final = tuple(n if g is not None else list(c) for g, n, c in zip(given, self._resolve_associations(*given, session), current))
        if strict:      # before any write; links already stored stay allowed even if they cross lessons
            kept = {o.id for c in current for o in c}
            self._check_links(existing.lesson_id, [i for g in given for i in (g or [])], [o for f in final for o in f], kept)

        for key, value in update_data.items():
            setattr(existing, key, value)
        if "category" in data.model_fields_set and data.category is None:
            existing.category = None     # exclude_none above would otherwise make a category impossible to clear
        if "answer" in data.model_fields_set and data.answer is None:
            existing.answer = ""         # the column is NOT NULL: a cleared answer is ""
        if "review_reason" in data.model_fields_set and data.review_reason is None:
            existing.review_reason = None   # accepting a generated exercise clears its reason

        if any(g is not None for g in given):
            existing.related_calligraphy, existing.related_vocabulary, existing.related_grammar = final

        if not (existing.related_calligraphy or existing.related_vocabulary or existing.related_grammar) and not existing.review_reason:
            existing.review_reason = NO_LINK_REASON     # internal paths only: strict refused above

        if data.tags is not None:
            existing.tags = resolve_related(data.tags, Tag, session, anchor=existing)
        if data.sources is not None:
            existing.sources = resolve_related(data.sources, Source, session, anchor=existing)

        result = db_manager.modify(existing, session=session, commit=False)
        return self._serialize(result, as_dict, include_relations)

    @staticmethod
    def flag_orphans(element_ids: list[str], session: Session) -> None:
        """Call BEFORE deleting elements: an exercise left with no link is kept and flagged (owner 2026-12-11), so it leaves the daily review."""
        ids = set(element_ids)
        rows = session.query(Exercise).filter(or_(Exercise.related_vocabulary.any(Vocabulary.id.in_(ids)), Exercise.related_grammar.any(Grammar.id.in_(ids)),
                                                  Exercise.related_calligraphy.any(Calligraphy.id.in_(ids)))).all()
        for ex in rows:
            if not ex.review_reason and all(o.id in ids for o in [*ex.related_vocabulary, *ex.related_grammar, *ex.related_calligraphy]):
                ex.review_reason = NO_LINK_REASON

    @transactional
    def delete(self, ex_id: str, session: Optional[Session] = None) -> bool:
        existing = self.get_by_id(ex_id, session=session)
        if not existing:
            return False
        success = db_manager.delete(existing, session=session, commit=False)
        if success:
            score_service.delete_for([ex_id], session=session)     # its scores go with it (SC-17, EM-2)
        return success

    def add_line_audio(self, ex_id: str, line_index: int, api: dict, tts=None) -> dict:
        """Generate, with the user's TTS endpoint, the clip of one line of a reading / dictation and store it
        (appended to audio_files, `audioIndex` set on the line). A line that already has a clip is returned as is.
        Raises FileNotFoundError (no such exercise), ValueError (wrong type / line). TTS failures propagate."""
        from ...utils import get_language_by_iso2t
        from ..containers import LanguageService
        from ..tts import TTSService

        ex = self.get_by_id(ex_id, as_dict=True)
        if not ex:
            raise FileNotFoundError(ex_id)
        content = ex.get("content") or {}
        lines = content.get("lines") if ex.get("exercise_type") in ("reading", "dictation") else None
        if not lines or not (0 <= line_index < len(lines)):
            raise ValueError("not a reading / dictation line")
        files = list(ex.get("audio_files") or [])
        line = lines[line_index]
        if isinstance(line.get("audioIndex"), int) and line["audioIndex"] < len(files):
            return {"audio_files": files, "content": content}

        lesson = lesson_service.get_by_id(ex["lesson_id"], as_dict=True)
        language = LanguageService().get_by_id(lesson["language_id"], as_dict=True)
        iso = get_language_by_iso2t(language["target_iso639_2t"]).iso1 if language.get("target_iso639_2t") else None
        path = (tts or TTSService()).generate_audio(text=line["text"], language_code=iso, api=api)
        files.append(path)
        line["audioIndex"] = len(files) - 1
        self.update(ex_id, ExerciseDict(exercise_type=ex["exercise_type"], question=ex["question"], answer=ex["answer"],
                                        content=content, audio_files=files))
        return {"audio_files": files, "content": content}

    @transactional
    def update_score(
        self,
        ex_id: str,
        score: float,
        duration_ms: float,
        session: Optional[Session] = None,
        hint_used: bool = False,
        hints: Optional[list[str]] = None,
        attempt_number: Optional[int] = None,
        user_id: Optional[str] = None,
        evidence_type: str = "typed",
        skill: Optional[str] = None,
    ) -> Score | None:
        exercise = self.get_by_id(ex_id, session=session)
        if not exercise:
            logger.warning(f"Exercise not found: {ex_id}")
            return None

        previous = score_service.get(user_id, ex_id, skill=skill or "recall", session=session)
        updated = score_service.record(user_id, ex_id, skill or "recall", score, evidence_type, session=session)
        previous_score = updated.before

        study_activity.record(
            user_id, exercise.lesson.language_id, ProgressTrackingDict(
                element_id=ex_id,
                element_type="exercise",
                element_status=level_for(updated.score),
                score_before=previous_score,
                score_after=updated.score,
                difficulty_before=previous.difficulty if previous else 0.5,
                difficulty_after=updated.difficulty,
                result=score >= CORRECT_AT,      # the row is the outcome (1 passed / 0 failed, SC-39), not whether it moved
                duration_ms=duration_ms,
                hint_used=hint_used,
                hint_types=hint_types(hints),
                attempt_number=attempt_number,
            ),
            session=session,
        )

        return updated

    @transactional
    def credit(self, ex_id: str, results: list[dict], user_id: str, duration_ms: float, hint_used: bool = False,
               attempt: int = 1, hints: Optional[list[str]] = None, passed: Optional[bool] = None, not_used: Optional[list[str]] = None,
               skill: str = "recall", evidence_type: Optional[str] = None, complete: bool = True, session: Optional[Session] = None) -> dict | None:
        """Credit each linked element of the final attempt by the outcome and its verdict (`plan_credit`, SC-35/36): used well gains, used wrongly or not
        used take the small step on a pass and lose on a fail, an element nothing says is used follows the outcome. One update per (element, skill)
        (DM-57). The exercise's own row is 1 (passed) / 0 (failed, SC-39). An exercise linked to no studied element writes nothing (D6).
        `passed` None = an old client: guessed from the mean quality of its results and logged (D9). `complete=False` (override) credits the results only.
        Returns {correct, total, scored, summary}, None if the exercise is missing; ValueError for a bad element or a missing outcome.
        `summary.parts`: one entry per credited element: its before / after (the score of that day, D13; a vocabulary reads its answered faces' own
        move, D14, with `combined` under it), whether a hint lowered it, its `verdict` and whether it was a `small_step`. `hints` = the hint types
        taken: each step is capped by its own element's kind before the factor, the other kinds keep their credit."""
        exercise = self.get_by_id(ex_id, session=session)
        if not exercise:
            return None
        every, linked = self._linked(exercise, user_id, session)
        not_used = list(not_used or [])
        if not {r["element_id"] for r in results} <= {*every, ex_id} or not set(not_used) <= set(every) or {r["element_id"] for r in results} & set(not_used):
            raise ValueError("a result names an element the exercise is not linked to, or an element is both used and not used")
        results = [r for r in results if r["element_id"] in linked]
        if not linked:
            return {"correct": 0, "total": 0, "scored": False, "summary": {"before": 0.0, "after": 0.0, "level": "learning", "level_up": False, "parts": []}}
        if passed is None:
            if not results:
                raise ValueError("passed is required")
            passed = mean(r["quality"] for r in results) >= CORRECT_AT
            logger.info("exercise.score.passed_guessed exercise=%s passed=%s", ex_id, passed)     # D9: an old client; removed one release later
        if has_request_context():
            g.review_card_id = ex_id             # every row this exercise writes is one card (ST-9)
        started = datetime.now()
        try:
            # RC-25: each result is capped by its kind BEFORE the element is averaged (a capped mean of 0.5 would pass; 0.75 and 0 does not)
            cap = lambda r: min(r["quality"], hint_cap(hint_steps(kind_of(r["element_id"]).name, hints or [])))
            capped = [{**r, "quality": cap(r)} for r in results]
            steps = plan_credit(list(linked), capped, not_used, passed, skill=skill, evidence_type=evidence_type or (results[0]["evidence_type"] if results else "typed"),
                                complete=complete)
            lowered, faces = self._credit_steps(ex_id, steps, linked, passed, user_id, duration_ms, hint_used, hints or [], attempt,
                                                 evidence_type or (results[0]["evidence_type"] if results else "typed"), session)
            lowered |= {r["element_id"] for r in results if cap(r) < r["quality"]}
        finally:
            if has_request_context():
                g.review_card_id = None
        outcomes = {st["element_id"]: {**st, "faces": faces.get(st["element_id"])} for st in steps}
        return {"correct": sum(r["quality"] >= CORRECT_AT for r in results), "total": len(results), "scored": True,
                "summary": self._summary(ex_id, user_id, started, list(linked), lowered, outcomes, session)}

    @staticmethod
    def _linked(exercise, user_id: str, session: Session) -> tuple[dict, dict]:
        """({linked id: service}, the same without the types the course does not study: a hidden type neither trains nor gates)."""
        every = {e.id: svc for related, svc in ((exercise.related_vocabulary, vocabulary_service), (exercise.related_grammar, grammar_service),
                                                (exercise.related_calligraphy, calligraphy_service)) for e in related}
        studied = studied_types(user_id, exercise.lesson.language_id, session=session)
        return every, {i: svc for i, svc in every.items() if kind_of(i).name.lower() in studied}

    @staticmethod
    def _summary(ex_id: str, user_id: str, since: datetime, link_order: list[str], lowered: set[str], outcomes: dict, session: Session) -> dict | None:
        """The rows this credit wrote (one card, ST-9): the same parts the session summary averages."""
        session.flush()
        rows = session.query(ProgressTracking).filter(ProgressTracking.user_id == user_id, ProgressTracking.card_id == ex_id,
                                                      ProgressTracking.created_at >= since).all()
        credited = sorted((r for r in rows if r.element_type != "exercise"), key=lambda r: link_order.index(r.element_id))
        parts = credited or rows
        if not parts:
            return None
        before, after = mean(r.score_before for r in parts), mean(r.score_after for r in parts)
        return {"before": before, "after": after, "level": level_for(after),
                "level_up": any(level_for(r.score_after) != level_for(r.score_before) and level_for(r.score_after) != "learning" for r in parts),
                "parts": [ExerciseService._part(r, user_id, r.element_id in lowered, outcomes.get(r.element_id, {}), session) for r in credited]}

    @staticmethod
    def _part(row: ProgressTracking, user_id: str, hint_capped: bool, outcome: dict, session: Session) -> dict:
        """One credited element for the bar's details: what it was and how it moved. `capped` = nothing gained because it earned the day's limit already.
        A vocabulary shows what its answered faces did on their own (a new face reads 0 -> 28, D14) and the combined score as `combined`."""
        today = learner_today(request.headers.get("X-Timezone") if has_request_context() else None)
        held = session.query(Score).filter(Score.user_id == user_id, Score.element_id.like(f"{row.element_id}%"), Score.day_date == today,
                                           Score.day_gain >= DAY_GAIN_CAP).first()
        faces = outcome.get("faces")
        before, after = (mean(f["before"] for f in faces), mean(f["after"] for f in faces)) if faces else (row.score_before, row.score_after)
        part = {"element_id": row.element_id, "kind": row.element_type, "label": StudyGoalService._describe(row.element_id, session)[0],
                "before": before, "after": after, "level_before": level_for(before), "level_after": level_for(after),
                "capped": bool(held and after <= before), "hint_capped": hint_capped,
                "verdict": outcome.get("verdict"), "small_step": bool(outcome.get("small_step"))}
        if faces:
            part["combined"] = {"before": row.score_before, "after": row.score_after}
        return part

    def _credit_steps(self, ex_id, steps, linked, passed, user_id, duration_ms, hint_used, hints, attempt, evidence_type, session) -> tuple[set[str], dict]:
        """Write the steps of `plan_credit` and the exercise's own row. Returns (ids whose credit a hint lowered, {element id: faces the write touched}).
        Each step is capped by its own kind BEFORE the small-step factor (the linked service caps again with the same list: a `min`, so once)."""
        lowered, faces = set(), {}
        for st in steps:
            q = min(st["quality"], hint_cap(hint_steps(kind_of(st["element_id"]).name, hints)))
            if q < st["quality"]:
                lowered.add(st["element_id"])
            # a grammar takes exercise credit on its own "practice" row (SC-30); a vocabulary takes the skill the client sent (RD-126)
            face_skill = "practice" if kind_of(st["element_id"]).name == "Grammar" else st["skill"]
            row = linked[st["element_id"]].update_score(st["element_id"], score=q, duration_ms=duration_ms, hint_used=hint_used, hints=hints, user_id=user_id,
                                                        skill=face_skill, evidence_type=st["evidence_type"], unused=st["unused"], session=session)
            faces[st["element_id"]] = getattr(row, "faces", None)
        self.update_score(ex_id, 1.0 if passed else 0.0, duration_ms, hint_used=hint_used, hints=hints, attempt_number=attempt,
                          user_id=user_id, evidence_type=evidence_type, session=session)
        return lowered, faces

    @transactional
    def override(self, ex_id: str, user_id: str, attempt_id: str, results: list[dict], duration_ms: float,
                 hint_used: bool = False, attempt: int = 1, hints: Optional[list[str]] = None, passed: Optional[bool] = None,
                 not_used: Optional[list[str]] = None, skill: str = "recall", evidence_type: Optional[str] = None, session: Optional[Session] = None) -> dict | None:
        """The learner says a wrong answer was right: credit what fell short at full quality (hints still cap each kind), once per attempt.
        What fell short = the results below CORRECT_AT and, when the attempt FAILED, the linked elements the failure was presumed on (a quiz, an unsure AI, D2/D3).
        An element found not used keeps its step; nothing is credited when nothing fell short or the attempt was overridden before; a score never goes down."""
        exercise = self.get_by_id(ex_id, session=session)
        if not exercise:
            return None
        _, linked = self._linked(exercise, user_id, session)
        named, skipped = {r["element_id"] for r in results}, set(not_used or [])
        wrong = [{**r, "quality": 1.0} for r in results if r["quality"] < CORRECT_AT]
        if passed is False:
            wrong += [{"element_id": i, "quality": 1.0, "skill": skill, "evidence_type": evidence_type or "multiple_choice"} for i in linked if i not in named | skipped]
        seen = session.query(OverrideFlag).filter_by(user_id=user_id, exercise_id=ex_id, attempt_id=attempt_id).first()
        if not wrong or seen:
            return {"credited": False}
        counts = self.credit(ex_id, wrong, user_id, duration_ms, hint_used, attempt, hints=hints, passed=True, complete=False, session=session)
        if counts is None:
            return None
        session.add(OverrideFlag(id=db_manager.generate_new_id(OverrideFlag, session=session),
                                 user_id=user_id, exercise_id=ex_id, attempt_id=attempt_id))
        return {"credited": True, **counts}
