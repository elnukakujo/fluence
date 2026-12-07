"""EX-17 removed (RD-147): the parser no longer holds an exercise for lacking a grammar. Release the ones it already held:
clear `review_reason` where it is exactly "no grammar linked". Every other reason ("no association found", "links to confirm: ...", the judge's)
stays untouched, so those exercises keep waiting for review. Only ingestion ever wrote this reason (the generator keeps its own rule, EG-15..18).
Dry-run by default: lists what would be released; writes only with --apply. `--user` limits it to one learner's lessons (all learners when omitted).

    python scripts/release_no_grammar_linked_2026_12_06.py --url postgresql+psycopg://u:p@host/db --schema fluence_prod [--user user_U0] [--apply]
"""
import argparse

from sqlalchemy import create_engine, text

REASON = "no grammar linked"
WHERE = "e.review_reason = :r AND (CAST(:u AS text) IS NULL OR l.user_id = :u)"
SELECT = f"SELECT e.id, l.user_id, e.lesson_id, e.exercise_type, left(e.question, 50) FROM exercise e JOIN lesson l ON l.id = e.lesson_id WHERE {WHERE} ORDER BY e.id"
UPDATE = f"UPDATE exercise e SET review_reason = NULL FROM lesson l WHERE l.id = e.lesson_id AND {WHERE} RETURNING e.id"


def release(conn, user: str | None = None, apply: bool = False) -> list[tuple]:
    """The exercises released (or, in a dry run, that would be); rolls back unless `apply`."""
    params = {"r": REASON, "u": user}
    rows = [tuple(r) for r in conn.execute(text(SELECT), params)]
    done = {r[0] for r in conn.execute(text(UPDATE), params)}
    assert done == {r[0] for r in rows}, "the update touched other rows than the list"
    if not apply:
        conn.rollback()
    return rows


if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("--url", required=True); a.add_argument("--schema", default="public"); a.add_argument("--user")
    a.add_argument("--apply", action="store_true")
    args = a.parse_args()
    with create_engine(args.url, connect_args={"options": f"-c search_path={args.schema}"}).connect() as c:
        rows = release(c, args.user, args.apply)
        for r in rows:
            print(*r)
        if args.apply:
            c.commit()
        print(f"{len(rows)} exercise(s) {'released' if args.apply else 'would be released'}")
        print("APPLIED" if args.apply else "DRY RUN (nothing written)")
