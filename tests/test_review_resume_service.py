"""The pending review (RC-29): same session unions `done`, a swap edits the pile and two devices merge deterministically, another session replaces, expiry at the learner's midnight."""
from datetime import datetime, timezone
from itertools import permutations

import pytest

from lapp.models.containers import Language
from lapp.models.system_data import User, UserPreferences
from lapp.services.data_collection.review_resume import ReviewResumeService, ScopeConflict, merge_piles

U, L = "user_U1", "lang_L1"
PILE = ["a", "b", "c", "d", "s1", "s2"]          # four slots, two spares
NOON = datetime(2026, 12, 8, 12, 0, tzinfo=timezone.utc)


def seed(db, tz=None):
    with db.session_scope() as s:
        db.insert(User(id=U, username="a", email="a@x.com"), session=s, commit=False)
        db.insert(Language(id=L, user_id=U, name="J", target_iso639_2t="jpn"), session=s, commit=False)
        if tz:
            s.add(UserPreferences(id="up_1", user_id=U, timezone=tz))


def put(sid="s", ids=PILE, q=4, swaps=0, done=(), now=NOON, scope="daily"):
    return ReviewResumeService().put(U, L, scope, sid, list(ids), q, swaps, list(done), now=now)


def test_first_write_inserts_and_the_list_counts_slots(db):
    seed(db)
    put(done=["a", "b"])
    assert ReviewResumeService().pending(U, L, now=NOON) == [{"scope_key": "daily", "session_id": "s", "done": 2, "total": 4, "name": None}]
    assert ReviewResumeService().get(U, L, "daily", now=NOON)["card_ids"] == PILE


def test_same_session_unions_done_in_any_order(db):
    seed(db)
    put(done=["a"]); put(done=["b"]); put(done=["a"])
    assert sorted(ReviewResumeService().get(U, L, "daily", now=NOON)["done"]) == ["a", "b"]
    ReviewResumeService().clear(U, L, "daily")
    put(done=["b"]); put(done=["a"])
    assert sorted(ReviewResumeService().get(U, L, "daily", now=NOON)["done"]) == ["a", "b"]


def test_done_is_cut_to_the_pile(db):
    seed(db)
    put(done=["a", "zzz"])
    assert ReviewResumeService().get(U, L, "daily", now=NOON)["done"] == ["a"]


def test_another_session_replaces_the_row(db):
    seed(db)
    put(sid="old", done=["a", "b"])
    put(sid="new", ids=["x", "y"], q=2, swaps=0, done=["x"])
    row = ReviewResumeService().get(U, L, "daily", now=NOON)
    assert (row["session_id"], row["card_ids"], row["queue_len"], row["done"]) == ("new", ["x", "y"], 2, ["x"])


def test_one_pending_review_per_language_another_scope_replaces_a_different_session(db):
    seed(db)
    put(sid="old", scope="daily", done=["a"])
    put(sid="new", scope="lesson:les_1", ids=["x", "y"], q=2)
    svc = ReviewResumeService()
    assert svc.pending(U, L, now=NOON) == [{"scope_key": "lesson:les_1", "session_id": "new", "done": 0, "total": 2, "name": None}]
    assert svc.get(U, L, "daily", now=NOON) is None                      # a scope that is not the pending one reads as nothing
    assert svc.get(U, L, "lesson:les_1", now=NOON)["session_id"] == "new"
    assert svc.get(U, L, None, now=NOON)["session_id"] == "new"


def test_the_same_session_under_another_scope_is_refused_and_leaves_the_row(db):
    seed(db)
    put(sid="s", scope="daily", done=["a"])
    with pytest.raises(ScopeConflict):
        put(sid="s", scope="tag:tag_1", done=["b"])
    assert ReviewResumeService().get(U, L, "daily", now=NOON)["done"] == ["a"]


def test_a_custom_review_never_replaces_another_pending_scope(db):
    seed(db)
    put(sid="old", scope="daily", done=["a"])
    with pytest.raises(ScopeConflict):
        put(sid="new", scope="free", ids=["x"], q=1)
    assert ReviewResumeService().get(U, L, "daily", now=NOON)["session_id"] == "old"
    assert ReviewResumeService().clear(U, L)                             # after a restart it starts
    put(sid="new", scope="free", ids=["x"], q=1, done=["x"])
    assert ReviewResumeService().get(U, L, "free", now=NOON)["session_id"] == "new"
    put(sid="again", scope="free", ids=["y"], q=1)                       # a second custom review replaces the first
    assert ReviewResumeService().get(U, L, "free", now=NOON)["card_ids"] == ["y"]


def test_a_swap_is_kept(db):
    seed(db)
    put(done=["a"])
    swapped = ["a", "b", "s1", "d", "c", "s2"]       # c rejected, spare s1 took its slot
    put(ids=swapped, swaps=1, done=["a"])
    assert ReviewResumeService().get(U, L, "daily", now=NOON)["card_ids"] == swapped


def test_a_list_that_is_not_a_permutation_is_ignored_but_done_merges(db):
    seed(db)
    put(done=["a"])
    put(ids=["a", "b", "q", "d", "s1", "s2"], done=["b"])
    row = ReviewResumeService().get(U, L, "daily", now=NOON)
    assert row["card_ids"] == PILE and sorted(row["done"]) == ["a", "b"]
    put(ids=PILE, q=2, done=[])                     # another slot count: ignored too
    assert ReviewResumeService().get(U, L, "daily", now=NOON)["queue_len"] == 4


def test_an_older_pile_never_undoes_a_swap_whatever_arrives_first(db):
    seed(db)
    swapped = ["a", "b", "s1", "d", "c", "s2"]
    put(ids=swapped, swaps=1); put(ids=PILE, swaps=0)          # the stale device writes after
    assert ReviewResumeService().get(U, L, "daily", now=NOON)["card_ids"] == swapped
    assert ReviewResumeService().get(U, L, "daily", now=NOON)["swaps"] == 1


def test_two_devices_swapping_differently_merge_the_same_whatever_arrives_first():
    a = (["a", "b", "s1", "d", "c", "s2"], 4, 1)          # device 1: c -> s1
    b = (["a", "b", "c", "s2", "s1", "d"], 4, 1)          # device 2: d -> s2
    done = ["a", "b"]
    first = merge_piles(a, b, done)
    assert first == merge_piles(b, a, done)
    assert sorted(first[0]) == sorted(PILE)               # never a duplicate, never a loss


def test_more_swaps_win_then_more_progress_in_the_slots():
    three = (["s1", "s2", "c", "d", "a", "b"], 4, 2)
    one = (["a", "b", "s1", "d", "c", "s2"], 4, 1)
    assert merge_piles(one, three, [])[0] == three[0] == merge_piles(three, one, [])[0]
    moved_out = (["a", "x", "c", "d", "b", "s2"], 4, 1)   # b (answered) sent to the spares
    kept = (["a", "b", "c", "d", "x", "s2"], 4, 1)
    for one_, two in permutations([moved_out, kept]):
        assert merge_piles(one_, two, ["a", "b"])[0] == kept[0]


def test_merge_is_total_and_symmetric_on_random_swaps():
    import random
    rnd = random.Random(1)
    for _ in range(200):
        x, y = PILE[:], PILE[:]
        for lst in (x, y):
            i, j = rnd.randrange(4), rnd.randrange(4, 6)
            lst[i], lst[j] = lst[j], lst[i]
        done = rnd.sample(PILE, 3)
        sx, sy = (x, 4, rnd.randint(0, 2)), (y, 4, rnd.randint(0, 2))
        assert merge_piles(sx, sy, done) == merge_piles(sy, sx, done)
        assert sorted(merge_piles(sx, sy, done)[0]) == sorted(PILE)


def test_expiry_follows_the_learners_midnight_in_other_timezones(db):
    seed(db, tz="Pacific/Auckland")                  # UTC+13 in December
    put(now=datetime(2026, 12, 8, 10, 0, tzinfo=timezone.utc))        # Dec 8, 23:00 in Auckland
    svc = ReviewResumeService()
    assert svc.get(U, L, "daily", now=datetime(2026, 12, 8, 10, 59, tzinfo=timezone.utc)) is not None   # 23:59 still Dec 8
    assert svc.get(U, L, "daily", now=datetime(2026, 12, 8, 11, 0, tzinfo=timezone.utc)) is None        # 00:00 Dec 9: gone
    assert svc.pending(U, L, now=NOON) == []            # and deleted, not just hidden


def test_expiry_uses_the_day_of_the_last_write(db):
    seed(db, tz="America/Los_Angeles")               # UTC-8
    put(now=datetime(2026, 12, 8, 6, 0, tzinfo=timezone.utc))         # Dec 7, 22:00 in LA
    put(now=datetime(2026, 12, 8, 9, 0, tzinfo=timezone.utc), done=["a"])    # Dec 8, 01:00: rewritten the next day
    assert ReviewResumeService().get(U, L, "daily", now=datetime(2026, 12, 8, 20, 0, tzinfo=timezone.utc)) is not None   # Dec 8, 12:00 LA
    assert ReviewResumeService().get(U, L, "daily", now=datetime(2026, 12, 9, 8, 0, tzinfo=timezone.utc)) is None        # Dec 9, 00:00 LA


def test_clear_of_a_missing_row_is_a_no_op_and_clear_removes(db):
    seed(db)
    svc = ReviewResumeService()
    assert svc.clear(U, L, "daily") is False
    put(); assert svc.clear(U, L, "daily") is True and svc.get(U, L, "daily", now=NOON) is None
    put(); assert svc.clear(U, L, "lesson:les_1") is False and svc.get(U, L, "daily", now=NOON) is not None     # another scope is not touched
    assert svc.clear(U, L) is True and svc.pending(U, L, now=NOON) == []                                      # no scope: the language's row


def test_the_pending_entry_names_a_lesson_tag_or_source_of_the_learner_only(db):
    from lapp.models.containers import Lesson
    from lapp.models.system_data import Source, Tag
    seed(db)
    with db.session_scope() as s:
        db.insert(User(id="user_U2", username="b", email="b@x.com"), session=s, commit=False)
        s.flush()
        s.add_all([Lesson(id="les_1", language_id=L, user_id=U, title="Greetings"), Tag(id="tag_1", user_id=U, name="food"), Tag(id="tag_2", user_id="user_U2", name="secret"),
                   Source(id="src_1", user_id=U, title="HSK textbook", source_type="textbook")])
    svc = ReviewResumeService()
    for scope, name in [("lesson:les_1", "Greetings"), ("tag:tag_1", "food"), ("source:src_1", "HSK textbook"), ("tag:tag_2", None), ("tag:tag_gone", None), ("type:vocabulary", None)]:
        put(sid=scope, scope=scope)
        assert svc.pending(U, L, now=NOON)[0]["name"] == name, scope
