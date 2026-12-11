"""Per-element exercise credit: one update per (element, skill) from the average quality of its results (DM-57)."""
from collections import defaultdict
from statistics import mean


def group_results(results: list[dict]) -> dict[tuple[str, str], tuple[float, str]]:
    """{(element_id, skill): (mean quality, evidence of the first result)} for a list of `{element_id, quality, skill, evidence_type}`."""
    groups: dict[tuple[str, str], list[dict]] = defaultdict(list)
    for r in results:
        groups[(r["element_id"], r["skill"])].append(r)
    return {key: (mean(r["quality"] for r in rs), rs[0]["evidence_type"]) for key, rs in groups.items()}


def plan_credit(linked: list[str], results: list[dict], not_used: list[str], passed: bool, *, skill: str, evidence_type: str,
                complete: bool = True) -> list[dict]:
    """What each linked element is credited, from the outcome and its verdict (SC-35/36, owner decisions D1-D3; INV-1: nothing falls on a pass).
    One step per (element, skill): `{element_id, skill, quality, evidence_type, unused, verdict, small_step}`.
    An element with parts: used well (mean quality >= CORRECT_AT) gains at its quality; used wrongly is a small gain on a pass, its own loss on a fail.
    `not_used`: the small step up on a pass, down on a fail. Any other linked element is used and follows the outcome: passed -> used well,
    failed -> used wrongly (quizzes are all-or-nothing, an AI that cannot tell counts as used). `complete=False` (an override) credits the results only."""
    from ...utils.scoring import CORRECT_AT
    steps = []
    groups = group_results(results)
    for (element_id, sk), (q, evidence) in groups.items():
        if q >= CORRECT_AT:
            steps.append(dict(element_id=element_id, skill=sk, quality=q, evidence_type=evidence, unused=False, verdict="used_well", small_step=False))
        elif passed:
            steps.append(dict(element_id=element_id, skill=sk, quality=1.0, evidence_type=evidence, unused=True, verdict="used_wrong", small_step=True))
        else:
            steps.append(dict(element_id=element_id, skill=sk, quality=q, evidence_type=evidence, unused=False, verdict="used_wrong", small_step=False))
    if not complete:
        return steps
    named = {e for e, _ in groups}
    for element_id in linked:
        if element_id in named:
            continue
        if element_id in not_used:
            steps.append(dict(element_id=element_id, skill=skill, quality=1.0 if passed else 0.0, evidence_type=evidence_type, unused=True, verdict="not_used", small_step=True))
        else:
            steps.append(dict(element_id=element_id, skill=skill, quality=1.0 if passed else 0.0, evidence_type=evidence_type, unused=False,
                              verdict="used_well" if passed else "used_wrong", small_step=False))
    return steps
