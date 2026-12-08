import re

from flask import Blueprint, jsonify, request

from ...services import ReviewService
from ...services.features.review_queue import Scope
from ...services.system_data import ScoreService
from ...services.data_collection import StudyActivity
from ...services.data_collection.session_stats import SessionStats
from ...services.data_collection.review_resume import ReviewResumeService, ScopeConflict
from ...services.data_collection.weekly_snapshot import WeeklySnapshotService
from ...services.system_data.prefs_view import prefs_for, remember_timezone
from ...core.auth import login_required, require_owns, require_write, current_user_id
from ...utils.element_kinds import kind_of

bp = Blueprint('review', __name__, url_prefix='/api/review')
review_service = ReviewService()


def _queue(language_id: str, scope: Scope):
    require_write(language_id)
    cards = review_service.get_review_cards(language_id, user_id=current_user_id(), as_dict=True, scope=scope)
    cards = ScoreService().merge(current_user_id(), cards)
    return jsonify(review_service.annotate_leeches(cards, current_user_id(), language_id))


SCOPES = ("daily", "lesson", "tag", "source", "type", "free")


@bp.route('/<language_id>/queue', methods=['GET'])
@login_required
def get_scoped_queue(language_id: str):
    """The review queue of one entry point, all in the same item shape.

    ---
    tags:
        - Review
    parameters:
        - {name: language_id, in: path, type: string, required: true}
        - {name: scope, in: query, type: string, enum: [daily, lesson, tag, source, type, free], required: true}
        - {name: lesson_id, in: query, type: string}
        - {name: tag_id, in: query, type: string}
        - {name: source_id, in: query, type: string}
        - {name: type, in: query, type: string, description: vocabulary, grammar, calligraphy, character or exercise}
        - {name: ids, in: query, type: string, description: comma-separated element ids (scope=free)}
    responses:
        200: {description: "Queue items: the card fields plus kind, skill, bonus, est_seconds, leech"}
        400: {description: unknown scope, or the scope's id is missing}
    """
    a = request.args
    kind = a.get('scope', 'daily')
    needs = {'lesson': 'lesson_id', 'tag': 'tag_id', 'source': 'source_id', 'type': 'type'}
    if kind not in SCOPES or (kind in needs and not a.get(needs[kind])) or (kind == 'free' and not a.get('ids')):
        return jsonify({'error': 'unknown scope or missing id'}), 400
    return _queue(language_id, Scope(kind=kind, lesson_id=a.get('lesson_id'), tag_id=a.get('tag_id'), source_id=a.get('source_id'),
                                     element_type=a.get('type'),
                                     ids=[i for i in a.get('ids', '').split(',') if i]))


@bp.route('/<language_id>', methods=['GET'])
@login_required
def get_review_cards(language_id: str):
    """Return today's daily-review flashcard queue for a language.

    ---
    tags:
        - Review
    parameters:
        - name: language_id
          in: path
          type: string
          required: true
          description: The ID of the language to build the review queue for
    responses:
        200:
            description: List of flashcards to review (mixed vocabulary/grammar/calligraphy)
            schema:
                type: array
                items:
                    type: object
    """
    return _queue(language_id, Scope())


NOTE_MAX = 500


@bp.route('/note/<element_id>', methods=['PUT'])
@login_required
def set_note(element_id: str):
    """Save the user's own note (mnemonic) on a card; an empty note clears it.
    ---
    tags:
        - Review
    parameters:
        - {name: element_id, in: path, type: string, required: true}
    responses:
        200: {description: saved}
        400: {description: note is not a string of at most 500 characters}
        404: {description: unknown element}
    """
    require_write(element_id)
    kind = kind_of(element_id)
    if not (kind and kind.bulkable):    # only vocabulary, grammar, calligraphy and exercises are studied: components and containers are never scored
        return jsonify({'error': 'notes go on vocabulary, grammar, calligraphy or exercises'}), 400
    note = (request.get_json(silent=True) or {}).get('note')
    if not isinstance(note, str) or len(note) > NOTE_MAX:
        return jsonify({'error': f'note must be text of at most {NOTE_MAX} characters'}), 400
    ScoreService().set_note(current_user_id(), element_id, note.strip())
    return jsonify({'ok': True})



@bp.route('/session/<session_id>', methods=['GET'])
@login_required
def session_summary(session_id: str):
    """What one review session came to: cards, correct, time, average score gained, average difficulty change, per type (ST-9), plus levels_crossed, to_revisit, hints_used, avg_seconds_per_card, goal_progress (RC-27).

    ---
    tags:
        - Review
    parameters:
        - {name: session_id, in: path, type: string, required: true}
    responses:
        200:
            description: "{cards, correct, duration_ms, avg_score_gain, avg_difficulty_change, by_type, levels_crossed, to_revisit, hints_used, avg_seconds_per_card, goal_progress}; zeros for an unknown session"
    """
    return jsonify(SessionStats().get(current_user_id(), session_id))


@bp.route('/<language_id>/complete', methods=['POST'])
@login_required
def complete_review(language_id: str):
    """The daily review queue was finished: validate today for the streak (once per day), if the learner answered at least once today.

    ---
    tags:
        - Review
    parameters:
        - name: language_id
          in: path
          type: string
          required: true
    responses:
        200:
            description: "{streak: current streak length, validated: whether today is a streak day, just_validated: this call made it one}"
    """
    require_write(language_id)
    remember_timezone(current_user_id(), request.headers.get('X-Timezone'))
    status = StudyActivity().complete_queue(current_user_id(), language_id)
    WeeklySnapshotService().catch_up(current_user_id(), prefs_for(current_user_id()).timezone)       # a missed week is written on the first visit after it closed
    return jsonify({"streak": status.streak, "validated": status.validated, "just_validated": status.just_validated})


# --- The pending review (RC-29) ---------------------------------------------------------------------------------------------------------
SCOPE_KEY = re.compile(r"daily|free|(lesson|tag|source):[A-Za-z0-9_-]{1,64}|type:(vocabulary|grammar|calligraphy|character|exercise)")
SESSION_ID = re.compile(r"[A-Za-z0-9_-]{1,64}")
MAX_CARDS, MAX_ID = 1000, 80


def _scope_arg():
    key = request.args.get('scope', '')
    return key if SCOPE_KEY.fullmatch(key) else None


def _id_list(v):
    return isinstance(v, list) and len(v) <= MAX_CARDS and all(isinstance(i, str) and 0 < len(i) <= MAX_ID for i in v)


def _int(v, top):
    return isinstance(v, int) and not isinstance(v, bool) and 0 <= v <= top


@bp.route('/<language_id>/resume', methods=['GET'])
@login_required
def list_resume(language_id: str):
    """The pending reviews of the learner in this language, or one of them in full (`scope`).

    ---
    tags:
        - Review
    parameters:
        - {name: language_id, in: path, type: string, required: true}
        - {name: scope, in: query, type: string, description: "daily, free, lesson:<id>, tag:<id>, source:<id> or type:<type>; omitted = every pending scope"}
    responses:
        200: {description: "at most one [{scope_key, session_id, done, total, name}], or {session_id, card_ids, queue_len, swaps, done} / null for one scope"}
        400: {description: unknown scope key}
    """
    require_write(language_id)
    if 'scope' not in request.args:
        return jsonify(ReviewResumeService().pending(current_user_id(), language_id))
    key = _scope_arg()
    return (jsonify(ReviewResumeService().get(current_user_id(), language_id, key)) if key else (jsonify({'error': 'unknown scope'}), 400))


@bp.route('/<language_id>/resume/queue', methods=['GET'])
@login_required
def resume_queue(language_id: str):
    """The pending review of one scope rebuilt as cards, in its stored order (a vocabulary on its stored side, spares flagged), with `done`.

    ---
    tags:
        - Review
    parameters:
        - {name: language_id, in: path, type: string, required: true}
        - {name: scope, in: query, type: string, required: true}
    responses:
        200: {description: "{session_id, done, swaps, items} or null when nothing is pending"}
        400: {description: unknown scope key}
    """
    require_write(language_id)
    key = _scope_arg()
    if not key:
        return jsonify({'error': 'unknown scope'}), 400
    user_id = current_user_id()
    row = ReviewResumeService().get(user_id, language_id, key)
    if row is None:
        return jsonify(None)
    cards = review_service.cards_for_ids(language_id, user_id, row['card_ids'], row['queue_len'])
    cards = review_service.annotate_leeches(ScoreService().merge(user_id, cards), user_id, language_id)
    return jsonify({'session_id': row['session_id'], 'done': row['done'], 'swaps': row['swaps'], 'items': cards})


@bp.route('/<language_id>/resume', methods=['PUT'])
@login_required
def put_resume(language_id: str):
    """Save the pending review (one per language): same session, `done` unions and a swapped pile is merged; another session replaces it, except a custom review (`free`), which never replaces another scope.

    ---
    tags:
        - Review
    parameters:
        - {name: language_id, in: path, type: string, required: true}
        - in: body
          name: body
          schema:
              type: object
              required: [scope_key, session_id, card_ids, queue_len, swaps, done]
              properties:
                  scope_key: {type: string}
                  session_id: {type: string}
                  card_ids: {type: array, items: {type: string}}
                  queue_len: {type: integer}
                  swaps: {type: integer}
                  done: {type: array, items: {type: string}}
    responses:
        200: {description: "the stored row after the merge"}
        400: {description: malformed body (scope key, session id, id lists or counts)}
        409: {description: "review_pending: another scope is pending and this write would replace it (same session id, or a custom review): start over first"}
    """
    require_write(language_id)
    b = request.get_json(silent=True) or {}
    key, sid, ids, done = b.get('scope_key'), b.get('session_id'), b.get('card_ids'), b.get('done')
    if not (isinstance(key, str) and SCOPE_KEY.fullmatch(key) and isinstance(sid, str) and SESSION_ID.fullmatch(sid)
            and _id_list(ids) and _id_list(done) and _int(b.get('queue_len'), len(ids or [])) and _int(b.get('swaps'), 100000)):
        return jsonify({'error': 'invalid resume body'}), 400
    try:
        return jsonify(ReviewResumeService().put(current_user_id(), language_id, key, sid, ids, b['queue_len'], b['swaps'], done))
    except ScopeConflict as e:
        return jsonify({'error': 'review_pending', 'scope_key': str(e)}), 409


@bp.route('/<language_id>/resume', methods=['DELETE'])
@login_required
def delete_resume(language_id: str):
    """Drop the pending review (the queue was finished, or the learner started over). Without `scope` the language's one pending review goes; with it, only that scope's. A missing row is not an error.

    ---
    tags:
        - Review
    parameters:
        - {name: language_id, in: path, type: string, required: true}
        - {name: scope, in: query, type: string, description: "only drop the review when it is of this scope"}
    responses:
        200: {description: "{ok: true}"}
        400: {description: unknown scope key}
    """
    require_write(language_id)
    key = _scope_arg() if 'scope' in request.args else None
    if 'scope' in request.args and not key:
        return jsonify({'error': 'unknown scope'}), 400
    ReviewResumeService().clear(current_user_id(), language_id, key)
    return jsonify({'ok': True})
