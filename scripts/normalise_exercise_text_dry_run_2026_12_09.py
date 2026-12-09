"""Dry run only (ui-polish-exercises-nav-heatmap): which stored exercises `normalise_exercise` would change (literal \\n, CRLF, edge whitespace,
whitespace-only text_support). It has no --apply on purpose: new rows are already normalised at write time; an actual clean-up is a separate, owner-approved script
(pg_dump first, scratch database first, as for the other one-off scripts). Writes the ids to a CSV in /tmp, nothing to the database.

    python scripts/normalise_exercise_text_dry_run_2026_12_09.py --url postgresql+psycopg://u:p@host/db --schema fluence_prod
"""
import argparse
import csv

from sqlalchemy import create_engine, text

from lapp.services.exercises.content import normalise_exercise

FIELDS = ("question", "answer", "text_support", "content")


def dry_run(conn) -> list[str]:
    """Ids of the exercises whose stored text differs from its normalised form. Reads only."""
    changed = []
    for row in conn.execute(text(f"SELECT id, {', '.join(FIELDS)} FROM exercise ORDER BY id")).mappings():
        fields = {k: row[k] for k in FIELDS}
        if normalise_exercise(fields) != fields:
            changed.append(row["id"])
    return changed


if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("--url", required=True); a.add_argument("--schema", default="public"); a.add_argument("--out", default="/tmp/normalise_exercise_text_ids.csv")
    args = a.parse_args()
    with create_engine(args.url, connect_args={"options": f"-c search_path={args.schema} -c default_transaction_read_only=on"}).connect() as c:
        ids = dry_run(c)
    with open(args.out, "w", newline="") as f:
        csv.writer(f).writerows([[i] for i in ids])
    print(f"{len(ids)} exercise(s) would change; ids in {args.out}\nDRY RUN (nothing written)")
