"""Migration d1a7c3e9f2b6 (RC-29): up, down, up on a throwaway SQLite database; one row per learner and language."""
import importlib.util
from pathlib import Path

import pytest
import sqlalchemy as sa
from alembic.migration import MigrationContext
from alembic.operations import Operations

_spec = importlib.util.spec_from_file_location("mig_resume", Path(__file__).parent.parent / "alembic/versions/d1a7c3e9f2b6_review_resume.py")
mig = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(mig)


def _run(engine, fn):
    with engine.begin() as conn:
        with Operations.context(MigrationContext.configure(conn)):
            fn()


def test_up_down_up_and_one_row_per_learner_and_language():
    engine = sa.create_engine("sqlite://", poolclass=sa.pool.StaticPool)
    with engine.begin() as c:
        c.execute(sa.text("CREATE TABLE user (id VARCHAR PRIMARY KEY)"))
        c.execute(sa.text("CREATE TABLE language (id VARCHAR PRIMARY KEY)"))
    names = lambda: sa.inspect(engine).get_table_names()
    _run(engine, mig.upgrade); assert "review_resume" in names()
    _run(engine, mig.upgrade)                                           # idempotent
    row = "INSERT INTO review_resume (id, user_id, language_id, scope_key, session_id, card_ids, queue_len, swaps, done, day) VALUES (:i, 'u', 'l', :k, 's', '[]', 0, 0, '[]', '2026-12-08')"
    with engine.begin() as c:
        c.execute(sa.text(row), {"i": "r1", "k": "daily"})
    with pytest.raises(sa.exc.IntegrityError), engine.begin() as c:
        c.execute(sa.text(row), {"i": "r2", "k": "tag:t"})
    _run(engine, mig.downgrade); assert "review_resume" not in names()
    _run(engine, mig.upgrade); assert "review_resume" in names()
