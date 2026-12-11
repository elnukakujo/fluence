"""Background generation job: plan, generate, judge, then save the whole batch in one transaction."""
import logging
import threading
import uuid

from flask import Flask

from ...core.database import db_manager
from ...schemas import ExerciseDict
from ...utils import get_language_by_iso2t
from ...services.capabilities import gated_api
from ..features.exercise import ExerciseService
from ..system_data import SourceService, UserPreferencesService
from .generate import KNOWN_MAX, add_mentioned_links, generate_batch, judge_batch, keep_own_links, link_reason
from .planner import plan_slots, plan_slots_from_mix
from .pool import is_advanced, known_words, lesson_pool

logger = logging.getLogger(__name__)
# ponytail: in-process state (lost on restart, not shared between workers); a multi-worker deployment needs a shared store
_jobs: dict[str, dict] = {}
_lock = threading.Lock()


def start_job(app: Flask, user_id: str, lesson_id: str, count: int, api: dict, target: str, source: str | None = None, mix: dict | None = None) -> str:
    job_id = "gen_" + uuid.uuid4().hex[:12]
    with _lock:
        _jobs[job_id] = {"user_id": user_id, "lesson_id": lesson_id, "state": "running", "done": 0, "total": count}
    threading.Thread(target=_run, args=(app, job_id, user_id, lesson_id, count, api, target, source, mix), daemon=True).start()
    return job_id


def get_job(job_id: str, user_id: str) -> dict | None:
    job = _jobs.get(job_id)
    return {k: v for k, v in job.items() if k not in ("user_id", "lesson_id")} if job and job["user_id"] == user_id else None


def active_job(user_id: str, lesson_id: str) -> dict | None:
    """The lesson's job a user left behind: still running, or failed (reported once, then forgotten). {job_id, ...job} or None."""
    with _lock:
        for job_id, job in reversed(list(_jobs.items())):
            if job["user_id"] == user_id and job["lesson_id"] == lesson_id and job["state"] in ("running", "failed"):
                found = {"job_id": job_id, **get_job(job_id, user_id)}
                if job["state"] == "failed":      # reported once, with any older failures of the lesson
                    for old in [j for j, v in _jobs.items() if v["user_id"] == user_id and v["lesson_id"] == lesson_id and v["state"] == "failed"]:
                        del _jobs[old]
                return found
    return None


def lesson_level(lesson_id: str, session) -> str | None:
    """The lesson's level as its language's own label (\"B1\", \"N3\"), so the prompt can keep exercises at that level; None when unknown."""
    from ...core.languages import language_for_iso2
    from ...models.containers import Lesson
    lesson = session.get(Lesson, lesson_id)
    language = language_for_iso2(lesson.language.target_iso639_2t) if lesson and lesson.language else None
    levels = language.levels if language else ()
    return levels[lesson.level] if lesson and 0 <= (lesson.level or 0) < len(levels) else None


def target_name(iso2t: str | None) -> str:
    language = get_language_by_iso2t(iso2t or "")
    return "the target language" if language.iso1 == "unknown" else language.name


def _run(app: Flask, job_id: str, user_id: str, lesson_id: str, count: int, api: dict, target: str, source: str | None, mix: dict | None = None) -> None:
    job = _jobs[job_id]
    with app.app_context():
        try:
            with db_manager.session_scope() as s:
                pool = lesson_pool(lesson_id, user_id, s)
                well_known = known_words(lesson_id, user_id, s)
                advanced = is_advanced(well_known)
                prefs = UserPreferencesService().get_by_user_id(user_id, session=s)
                tts = gated_api(prefs, "tts") is not None
                level = lesson_level(lesson_id, s)
                slots = plan_slots_from_mix(pool, mix) if mix else plan_slots(pool, count, prefs.exercise_type_prefs, tts, advanced=advanced)
            job["total"] = len(slots)
            known = list(dict.fromkeys(well_known + [p.label for p in pool]))[:KNOWN_MAX]       # what the learner knows, then this lesson's own elements
            items = generate_batch(slots, api, target, lambda: job.update(done=job["done"] + 1), source=source, known=known, advanced=advanced, level=level)
            add_mentioned_links(items, pool)
            keep_own_links(items, pool)
            reasons = [link_reason(i, pool) or r for i, r in zip(items, judge_batch(items, api, target, known=known, advanced=advanced, level=level))]   # EG-24
            batch_id = "batch_" + uuid.uuid4().hex[:12]
            created: list[tuple[str, str | None]] = []
            with db_manager.session_scope() as s:
                for item, reason in zip(items, reasons):
                    fields = {k: item[k] for k in ("exercise_type", "question", "answer", "text_support", "content",
                                                   "related_vocabulary", "related_grammar", "related_calligraphy")}
                    made = ExerciseService().create(ExerciseDict(lesson_id=lesson_id, generation_batch_id=batch_id, review_reason=reason, machine_made=True, draft=True, **fields),
                                                    session=s, as_dict=True)
                    created.append((made["id"], reason))
            with db_manager.session_scope() as s:
                SourceService().link_generated_exercises(user_id, lesson_id, session=s)    # one shared "AI generated" source per user
            job.update(state="done", done=job["total"], result={
                "batch_id": batch_id, "saved": sum(1 for _, r in created if not r), "flagged": [i for i, r in created if r]})
        except Exception as e:   # reported to the poller; the save is one transaction, so nothing half-saved
            logger.exception("Exercise generation %s failed", job_id)
            job.update(state="failed", error=str(e) or "Generation failed")
