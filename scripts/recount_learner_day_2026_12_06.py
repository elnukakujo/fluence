"""ST-10 one-off: `learner_day.answers` counted every progress row, so an exercise crediting N elements added N+1 answers (headline,
streak minimum, weekly totals). Recompute it counting one row per card, as `daily_stats` already does (see recount_daily_stats_2026_11_23.py).
Dry-run by default: prints before -> after per day; writes only with --apply. Touches only `--user`, only `answers`:
never `validated` / `streak_length` (the owner keeps past streaks as they are), and never raises a number or fills a day with no progress rows
(a deleted language takes its rows with it while the day stays, so those days cannot be recounted).

    python scripts/recount_learner_day_2026_12_06.py --url postgresql+psycopg://u:p@host/db --schema fluence_prod --user user_U0 [--apply]
"""
import argparse

from sqlalchemy import create_engine, text

# ponytail: a day is matched on date(progress_tracking.created_at) like the app's own range queries; a learner timezone offset can move a late-night row by one day.
SQL = """
UPDATE learner_day l SET answers = n.cards
FROM (SELECT l2.id, COUNT(p.id) AS cards
      FROM learner_day l2 JOIN progress_tracking p ON p.user_id = l2.user_id AND date(p.created_at) = l2.day
           AND (p.card_id IS NULL OR p.card_id = p.element_id)
      WHERE l2.user_id = :u GROUP BY l2.id) n
WHERE l.id = n.id AND n.cards < l.answers
RETURNING l.id
"""
BEFORE = "SELECT id, day, answers FROM learner_day WHERE user_id = :u ORDER BY day"
AFTER = "SELECT id, answers FROM learner_day WHERE user_id = :u"


def recount(conn, user: str, apply: bool = False) -> list[tuple]:
    """[(day, before, after)] for the days that change; rolls back unless `apply`."""
    before = {r[0]: (r[1], r[2]) for r in conn.execute(text(BEFORE), {"u": user})}
    conn.execute(text(SQL), {"u": user})
    after = dict(conn.execute(text(AFTER), {"u": user}).all())
    changed = [(day, b, after[i]) for i, (day, b) in before.items() if after[i] != b]
    if not apply:
        conn.rollback()
    return sorted(changed)


if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("--url", required=True); a.add_argument("--schema", default="public"); a.add_argument("--user", required=True)
    a.add_argument("--apply", action="store_true")
    args = a.parse_args()
    with create_engine(args.url, connect_args={"options": f"-c search_path={args.schema}"}).connect() as c:
        rows = recount(c, args.user, args.apply)
        for day, b, n in rows:
            print(day, "answers", b, "->", n)
        if args.apply:
            c.commit()
        print(f"{len(rows)} day(s) change, {sum(b - n for _, b, n in rows)} answers removed in total")
        print("APPLIED" if args.apply else "DRY RUN (nothing written)")
