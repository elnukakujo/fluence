"""Pure scoring engine: decay on read, stability, evidence weights, day cap, levels, leech."""
from dataclasses import replace
from datetime import date, datetime, timedelta, timezone

import pytest

from lapp.utils.scoring import (
    EVIDENCE_WEIGHTS, ScoreState, apply_answer, effective_score, is_weak, level_for,
    grammar_blend, grammar_weight, is_replaced, UNUSED_FACTOR, PASS_BARS, CORRECT_AT,
)

T0 = datetime(2026, 1, 1, 12, 0)
DAY = timedelta(days=1)


def fresh(**kw):
    return ScoreState(score=kw.pop("score", 0.0), stability=kw.pop("stability", 2.0),
                      last_seen_at=kw.pop("last_seen_at", None), recent="", is_leech=False,
                      day_date=None, day_gain=0.0, **kw)


@pytest.mark.parametrize("score,stab,days,expected", [
    (80, 2, 2, 40), (80, 8, 8, 40), (80, 2, 4, 20), (80, 32, 32, 40), (80, 2, 1, 80 * 0.5 ** 0.5),
    (80, 2, 0, 80),
])
def test_effective_score_halves_every_stability(score, stab, days, expected):
    assert effective_score(score, stab, T0, T0 + days * DAY) == pytest.approx(expected)


def test_no_decay_without_or_before_last_seen():
    assert effective_score(80, 2, None, T0) == 80                 # aggregate row created with touch=False
    assert effective_score(80, 2, T0 + 3 * DAY, T0) == 80         # clock skew: last_seen in the future


@pytest.mark.parametrize("s,level", [(0, "learning"), (39.99, "learning"), (40, "learning"), (59.99, "learning"),
                                     (60, "known"), (84.99, "known"), (85, "mastered"), (100, "mastered")])
def test_level_for_boundaries(s, level):
    assert level_for(s) == level


def test_weak_below_40():
    assert is_weak(39.99) and not is_weak(40)


def test_first_answer_on_unscored_item_does_not_crash():
    s = apply_answer(fresh(), 1.0, EVIDENCE_WEIGHTS["typed"], T0)
    assert s.score == pytest.approx(28) and s.stability == 4 and s.last_seen_at == T0   # 0.3 x 100 = 30, capped at 28 a day


def test_stability_doubles_halves_and_caps():
    s = fresh()
    for i, want in enumerate((4, 8, 16, 32, 64, 128, 180, 180)):
        s = apply_answer(s, 1.0, 1.0, T0 + DAY * i)  # one answer a day: each is spaced, stability doubles
        assert s.stability == want
    assert apply_answer(fresh(stability=8, last_seen_at=T0), 1.0, 1.0, T0 + DAY / 4).stability == 8   # 6 h later: no growth (SC-31)
    w = apply_answer(fresh(stability=8), 0.0, 1.0, T0)
    assert w.stability == 4
    for _ in range(20):
        w = apply_answer(w, 0.0, 1.0, T0)
    assert w.stability > 0


def test_symmetric_delta_and_evidence_weight():
    base = fresh(score=50, last_seen_at=T0)
    up = apply_answer(base, 0.75, 1.0, T0).score - 50
    down = 50 - apply_answer(base, 0.25, 1.0, T0).score
    assert up == pytest.approx(down) and up > 0
    assert apply_answer(base, 0.5, 1.0, T0).score == pytest.approx(50)
    typed = apply_answer(base, 1.0, EVIDENCE_WEIGHTS["typed"], T0).score - 50
    self_grade = apply_answer(base, 1.0, EVIDENCE_WEIGHTS["self_grade"], T0).score - 50
    assert self_grade == pytest.approx(typed * 0.8)


def test_weights_table():
    assert EVIDENCE_WEIGHTS == {"typed": 1.0, "spoken": 1.0, "self_grade": 0.8, "multiple_choice": 0.6, "matching": 0.6}


def test_decay_applies_before_the_delta():
    s = apply_answer(fresh(score=80, stability=2, last_seen_at=T0), 0.5, 1.0, T0 + 2 * DAY)
    assert s.score == pytest.approx(40)


def test_same_day_gain_capped_losses_not():
    s = fresh(score=0, last_seen_at=T0)
    for _ in range(10):
        s = apply_answer(s, 1.0, 1.0, T0)
    assert s.score == pytest.approx(28)
    lost = apply_answer(s, 0.0, 1.0, T0)
    assert lost.score == pytest.approx(28 - 0.3 * 28)
    nxt = apply_answer(s, 1.0, 1.0, T0 + DAY)  # next learner-local day: cap resets
    assert nxt.score > s.score


def test_losses_give_allowance_back_so_a_bad_streak_can_be_climbed_out_of_the_same_day():
    """SC-34: the cap counts the day's net gain. Gain 28, lose some, and the lost part can be won again the same day."""
    s = fresh(score=0, last_seen_at=T0)
    for _ in range(10):
        s = apply_answer(s, 1.0, 1.0, T0)
    assert s.day_gain == pytest.approx(28)
    s = apply_answer(s, 0.0, 1.0, T0)                        # 28 -> 19.6
    assert s.score == pytest.approx(19.6) and s.day_gain == pytest.approx(19.6)
    s = apply_answer(s, 1.0, 1.0, T0)                        # back to the cap, no further
    assert s.score == pytest.approx(28) and s.day_gain == pytest.approx(28)
    assert apply_answer(s, 1.0, 1.0, T0).score == pytest.approx(28)


def test_a_loss_before_any_gain_does_not_bank_allowance():
    s = apply_answer(fresh(score=50, last_seen_at=T0), 0.0, 1.0, T0)
    assert s.day_gain == 0.0                                  # never negative: the day cannot gain more than 28 net of nothing


def test_cap_resets_at_learner_local_midnight():
    tz = timezone(timedelta(hours=9))
    late_utc = datetime(2026, 1, 1, 14, 30, tzinfo=timezone.utc)   # 23:30 local (+9)
    s = fresh(score=0, last_seen_at=late_utc)
    for _ in range(5):
        s = apply_answer(s, 1.0, 1.0, late_utc, tz)
    assert s.score == pytest.approx(28) and s.day_date == date(2026, 1, 1)
    after = apply_answer(s, 1.0, 1.0, late_utc + timedelta(hours=1), tz)  # 00:30 local, new day
    assert after.day_date == date(2026, 1, 2) and after.score == pytest.approx(28 + 0.3 * 72, abs=0.5)


def test_leech_enters_on_fourth_wrong_in_last_eight_and_leaves_after_three_correct():
    s = fresh(score=50, last_seen_at=T0)
    for _ in range(3):
        s = apply_answer(s, 0.0, 1.0, T0)
    assert not s.is_leech
    s = apply_answer(s, 0.0, 1.0, T0)
    assert s.is_leech
    s = apply_answer(s, 1.0, 1.0, T0); s = apply_answer(s, 1.0, 1.0, T0)
    assert s.is_leech                       # two in a row is not enough
    s = apply_answer(s, 1.0, 1.0, T0)
    assert not s.is_leech
    for _ in range(10):
        s = apply_answer(s, 1.0, 1.0, T0)
    assert len(s.recent) == 8 and set(s.recent) == {"1"}


def test_old_wrongs_outside_window_do_not_count():
    s = fresh(score=50, last_seen_at=T0)
    for _ in range(3):
        s = apply_answer(s, 0.0, 1.0, T0)
    for _ in range(6):
        s = apply_answer(s, 1.0, 1.0, T0)
    s = apply_answer(s, 0.0, 1.0, T0)
    assert not s.is_leech


def test_weight_ramps_one_fifth_per_answer():
    """D15 (analysis R3): the exercise weight takes over step by step from the 1st to the 5th answer, not all at the 5th."""
    assert grammar_weight(90, 0) == 1.0
    assert [grammar_weight(60, n) for n in range(1, 6)] == pytest.approx([1 - 0.9 * n / 5 for n in range(1, 6)])
    assert grammar_weight(90, 4) == pytest.approx(1 - 0.9 * 0.8)


def test_no_single_answer_drops_a_grammar_like_the_old_65_to_49_step():
    """D15: reading 65, exercises at 33: the blend used to read 65 at the 4th answer and 49 at the 5th (-16)."""
    blends = [grammar_blend(65, 33, n) for n in range(1, 9)]
    assert max(a - b for a, b in zip([65.0] + blends, blends)) < 5


def test_weight_is_one_when_practice_is_zero():
    assert grammar_weight(0, 8) == 1.0


def test_weight_slides_linearly_to_the_floor():
    assert grammar_weight(30, 5) == pytest.approx(0.55)
    assert grammar_weight(60, 5) == pytest.approx(0.10)
    assert grammar_weight(100, 8) == pytest.approx(0.10)


def test_blend_is_the_reading_alone_without_practice():
    assert grammar_blend(70, None, 0) == 70


def test_blend_mixes_by_weight():
    assert grammar_blend(80, 60, 5) == pytest.approx(0.1 * 80 + 0.9 * 60)


def test_is_replaced_only_at_the_floor():
    assert is_replaced(0.1) and not is_replaced(0.55) and not is_replaced(1.0)


def _days(n_per_day, quality, days=7, off=0):
    s, t = fresh(stability=5), T0
    for d in range(days):
        for k in range(n_per_day):
            s = apply_answer(s, quality, 1.0, T0 + DAY * d + timedelta(hours=k * 6))
    return effective_score(s.score, s.stability, s.last_seen_at, T0 + DAY * (days - 1 + off) + timedelta(hours=6 * n_per_day))


@pytest.mark.parametrize("n, quality, want", [(1, 1.0, 80), (1, 0.75, 60), (2, 1.0, 80)])   # 0.75 = best grade after one hint
def test_a_week_of_daily_reviews_meets_the_objective(n, quality, want):
    assert _days(n, quality) >= want


def test_three_days_off_after_a_week_still_known():
    assert _days(1, 0.75, off=3) >= 60


def test_answered_row_fades_to_the_floor_not_to_zero_and_unseen_row_stays_zero():
    assert effective_score(60, 5, T0, T0 + 400 * DAY) == pytest.approx(10)
    assert effective_score(0, 5, T0, T0 + 400 * DAY) == 0
    assert effective_score(4, 5, T0, T0 + 400 * DAY) == pytest.approx(4)   # the floor never raises


# ---- exercise credit pass/fail (D1, D7, SC-37) ------------------------------------------------------------------------
def _gain(state, q, unused=False):
    return apply_answer(state, q, 1.0, T0, unused=unused)


def test_unused_factor_is_a_quarter_next_to_correct_at():
    assert UNUSED_FACTOR == 0.25 and CORRECT_AT == 0.5


@pytest.mark.parametrize("start", [10, 52, 90])
def test_small_gain_is_a_quarter_of_a_perfect_answers_gain(start):
    base = fresh(score=start, last_seen_at=T0)
    full, small = _gain(base, 1.0), _gain(base, 1.0, unused=True)
    assert small.score - start == pytest.approx(UNUSED_FACTOR * (full.score - start))


def test_small_loss_is_a_quarter_of_a_misses_loss():
    base = fresh(score=52, last_seen_at=T0)
    assert 52 - _gain(base, 0.0, unused=True).score == pytest.approx(UNUSED_FACTOR * (52 - _gain(base, 0.0).score))


def test_small_step_example_52_is_plus_3_6_and_minus_3_9():
    base = fresh(score=52, last_seen_at=T0)
    assert _gain(base, 1.0, unused=True).score == pytest.approx(52 + 3.6)
    assert _gain(base, 0.0, unused=True).score == pytest.approx(52 - 3.9)


def test_small_step_is_score_only_stability_leech_recent_untouched():
    base = replace(fresh(score=50, stability=8, last_seen_at=T0), recent="0101", is_leech=False)
    for q in (1.0, 0.0):
        after = _gain(base, q, unused=True)
        assert (after.stability, after.recent, after.is_leech) == (8, "0101", False)
        assert after.last_seen_at == T0                       # same instant here; a later one is set (next test)


def test_small_step_still_decays_and_stamps_last_seen():
    base = fresh(score=80, stability=2, last_seen_at=T0)
    after = apply_answer(base, 1.0, 1.0, T0 + 2 * DAY, unused=True)
    assert after.last_seen_at == T0 + 2 * DAY and after.score == pytest.approx(40 + 0.25 * 0.3 * 60)   # decayed once, then the step


def test_small_step_gain_is_capped_after_the_factor_by_the_day_cap():
    base = replace(fresh(score=20, last_seen_at=T0), day_date=T0.date(), day_gain=26.0)
    assert _gain(base, 1.0, unused=True).score == pytest.approx(22)       # the step (4.8) is cut to what is left of the day (2)


def test_small_loss_gives_day_allowance_back():
    base = replace(fresh(score=50, last_seen_at=T0), day_date=T0.date(), day_gain=10.0)
    assert _gain(base, 0.0, unused=True).day_gain == pytest.approx(10 - 0.25 * 0.3 * 50)


def test_pass_bars_live_in_one_place_values_kept():
    assert PASS_BARS == {"speaking": 0.70, "type_in_the_blank": 0.70, "organize": 0.65, "translate": 0.80, "answering": 0.55,
                         "conversation": 0.50, "essay": 0.45, "dictation": 0.80}
