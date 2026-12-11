"""Spec 2 guards: the score maths and the write path live in one place each."""
import inspect
import re
from pathlib import Path

import lapp.services  # noqa: F401  (settles the import order)
from lapp.utils import helpers

SRC = Path(__file__).parent.parent / "src" / "lapp"
ENGINE = SRC / "utils" / "scoring.py"
DECAY = re.compile(r"0\.5 ?\*\*")      # the half-life form of forgetting
THRESHOLD = re.compile(r"\b(score|level)\w*\s*(>=|<=|>|<)\s*(30|40|60|75|85|90)\b")


def _sources():
    return [(p, p.read_text()) for p in SRC.rglob("*.py") if p != ENGINE]


def test_only_the_engine_computes_decay():
    assert [str(p) for p, t in _sources() if DECAY.search(t)] == []


def test_only_the_engine_holds_level_thresholds():
    assert [(str(p), m.group(0)) for p, t in _sources() for m in THRESHOLD.finditer(t)] == []


def test_the_old_score_helpers_and_status_are_gone():
    assert not any(hasattr(helpers, n) for n in ("update_score", "update_difficulty", "status_for"))


def test_every_score_route_goes_through_the_answer_payload(app):
    """Each POST `/api/**/score` or draw route validates with `answered(...)`; exercises post results (credit), passages are read-only."""
    routes = {r.rule: app.view_functions[r.endpoint] for r in app.url_map.iter_rules()
              if r.rule.startswith("/api") and "POST" in r.methods and re.search(r"/(score|draw)$", r.rule)}
    assert {"/api/vocabulary/score", "/api/grammar/score", "/api/calligraphy/score", "/api/calligraphy/draw"} <= set(routes)
    exempt = {"/api/exercise/score": "credit(", "/api/passage/score": "405"}
    for rule, fn in routes.items():
        src = inspect.getsource(fn)
        assert (exempt[rule] if rule in exempt else "answered(") in src, rule


def test_only_the_engine_holds_the_hint_caps_and_the_hint_table():
    """RC-25: which hint lowers which kind, and the cap values, live in utils/scoring.py (the numbers in shared/study-constants.json)."""
    pattern = re.compile(r"HINT_AFFECTS\s*=|EXERCISE_HINTS\s*=|CARD_HINTS\s*=|\[\"hints\"\]\[\"caps\"\]|HINT_CAPS\s*=")
    assert [str(p) for p, t in _sources() if pattern.search(t)] == []


def test_unused_factor_and_pass_bars_live_only_in_the_engine():
    """SC-37 / spec §8: `UNUSED_FACTOR` is defined, and the pass-bar literals are written, only in utils/scoring.py."""
    assert [str(p) for p, t in _sources() if re.search(r"UNUSED_FACTOR\s*=|PASS_BARS\s*=", t)] == []
    bars = re.compile(r"\"(speaking|type_in_the_blank|organize|translate|answering|conversation|essay|dictation)\"\s*:\s*0\.\d+")
    assert [str(p) for p, t in _sources() if bars.search(t)] == []


def test_no_feature_service_reads_a_stored_row_for_score_before():
    """Analysis R1 (D13): calligraphy, grammar and exercise log `score_before` from `ScoreService.record`'s `before` (decayed), never the raw row of `get(..., skill=)`."""
    for name in ("calligraphy", "grammar", "exercise"):
        text = (SRC / "services" / "features" / f"{name}.py").read_text()
        assert "previous_score = updated.before" in text and not re.search(r"previous_score\s*=\s*previous\.score", text), name
