"""Per-element verdicts of an evaluated exercise (spec §5, §10; owner decisions D3, D4): rules first, the AI only for what rules cannot decide.

A verdict is `used_well`, `used_wrong` or `not_used`. An element nothing can place gets NO verdict: the server then counts it as used and it follows
the outcome (D3), so "unsure", a verdict without a quote found in the answer, junk and an outage all end the same way, by omission."""
import json
import re
from typing import NamedTuple, Optional

from ...utils.scoring import CORRECT_AT
from ...utils.typed_similarity import closeness, normalize

VERDICTS = ("used_well", "used_wrong", "not_used")
FREE_FORM = frozenset({"translate", "answering", "essay", "conversation"})        # the learner chooses the words: a missing element was simply not used
EXPECTED = frozenset({"type_in_the_blank", "organize", "dictation", "speaking"})   # the learner had to produce the expected text: a missing element is wrong
NO_REFERENCE = frozenset({"essay", "conversation"})            # a found element cannot be checked against a reference: the AI says whether it was used correctly
AI_GRAMMAR = frozenset({"translate", "answering", "essay", "conversation"})        # grammar has only a title and an explanation (N6): no rule, AI where the kind allows it
NOTE_MAX = 160


class Element(NamedTuple):
    id: str
    kind: str                  # vocabulary | grammar | calligraphy
    written: Optional[str]     # the word / the glyph; None for a grammar
    label: str                 # what the AI is told (title, or the word)
    gloss: str = ""            # its meaning / explanation


def _near(written: str, answer: str) -> float:
    """Best closeness of `written` to any stretch of `answer` about its length (a typo, a wrong character, a wrong reading)."""
    n = len(written)
    return max((closeness(answer[i:i + k], written, phonetic=False) for k in (n - 1, n, n + 1) if k > 0 for i in range(max(1, len(answer) - k + 1))), default=0.0)


def rule_verdict(exercise_type: str, written: Optional[str], answer: str, reference: str) -> Optional[str]:
    """The rule check of one vocabulary / calligraphy element against the learner's text (spec §5); None = the rules cannot say."""
    w, a, r = normalize(written or ""), normalize(answer), normalize(reference)
    if not w:
        return None
    if w in a:
        return None if exercise_type in NO_REFERENCE else "used_well" if w in r else None
    if _near(w, a) >= CORRECT_AT:                               # N8: the cut is CORRECT_AT, no new number
        return "used_wrong"
    return "used_wrong" if exercise_type in EXPECTED and w in r else "not_used"


def split_elements(exercise_type: str, elements: list[Element], answer: str, reference: str) -> tuple[dict[str, str], list[Element]]:
    """({element id: rule verdict}, the elements left for the AI judge)."""
    rules, ask = {}, []
    for e in elements:
        if e.kind == "grammar":
            if exercise_type in AI_GRAMMAR:
                ask.append(e)
            continue
        v = rule_verdict(exercise_type, e.written, answer, reference)
        if v:
            rules[e.id] = v
        elif exercise_type in NO_REFERENCE:
            ask.append(e)
    return rules, ask


def parse_judge(raw: str, asked: list[Element], answer: str, rules: dict[str, str]) -> tuple[Optional[str], dict[str, dict]]:
    """(feedback text or None, {element id: {verdict, quote, note}}) from the model's reply. Never trusted: junk gives (None, {}).
    An item counts only if its `n` was asked, its verdict is valid, and used_well / used_wrong carry a quote found in the answer; a not_used for an element
    a rule found written in the answer is dropped (a rule beats the AI)."""
    text = re.sub(r"^```(?:json)?|```$", "", (raw or "").strip(), flags=re.M).strip()
    try:
        data = json.loads(text)
    except ValueError:
        return None, {}
    if not isinstance(data, dict) or not isinstance(data.get("elements", []), list):
        return None, {}
    feedback = data.get("feedback") if isinstance(data.get("feedback"), str) and data["feedback"].strip() else None
    out, seen = {}, set()
    for item in data.get("elements", []):
        if not isinstance(item, dict) or not isinstance(item.get("n"), int) or not 1 <= item["n"] <= len(asked) or item["n"] in seen:
            continue
        seen.add(item["n"])
        element, verdict, quote = asked[item["n"] - 1], item.get("verdict"), item.get("quote")
        if verdict not in VERDICTS or (verdict != "not_used" and not (isinstance(quote, str) and normalize(quote) and normalize(quote) in normalize(answer))):
            continue
        if verdict == "not_used" and rules.get(element.id) in ("used_well", "used_wrong"):
            continue
        note = item.get("note")
        out[element.id] = {"verdict": verdict, "quote": quote if verdict != "not_used" else None, "note": note[:NOTE_MAX] if isinstance(note, str) else ""}
    return feedback, out
