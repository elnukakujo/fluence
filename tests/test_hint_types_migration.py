"""Migration e5b9c2d7a4f8 (RC-25): `progress_tracking.hint_types` up, down, up on a throwaway SQLite database; old rows stay NULL."""
import importlib.util
from pathlib import Path

import sqlalchemy as sa
from alembic.migration import MigrationContext
from alembic.operations import Operations

_spec = importlib.util.spec_from_file_location("mig_hints", Path(__file__).parent.parent / "alembic/versions/e5b9c2d7a4f8_progress_hint_types.py")
mig = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(mig)


def _run(engine, fn):
    with engine.begin() as conn:
        with Operations.context(MigrationContext.configure(conn)):
            fn()


def test_up_down_up_keeps_old_rows_null():
    engine = sa.create_engine("sqlite://", poolclass=sa.pool.StaticPool)
    with engine.begin() as c:
        c.execute(sa.text("CREATE TABLE progress_tracking (id VARCHAR PRIMARY KEY, hint_used BOOLEAN)"))
        c.execute(sa.text("INSERT INTO progress_tracking VALUES ('p1', 1)"))
    cols = lambda: {c["name"] for c in sa.inspect(engine).get_columns("progress_tracking")}
    _run(engine, mig.upgrade); assert "hint_types" in cols()
    _run(engine, mig.upgrade)                                           # idempotent
    with engine.begin() as c:
        assert c.execute(sa.text("SELECT hint_types FROM progress_tracking")).scalar() is None
        c.execute(sa.text("UPDATE progress_tracking SET hint_types = 'shape,example'"))
    _run(engine, mig.downgrade); assert "hint_types" not in cols()
    _run(engine, mig.upgrade); assert "hint_types" in cols()


def test_the_migration_chain_has_one_head():
    from alembic.config import Config
    from alembic.script import ScriptDirectory
    cfg = Config(str(Path(__file__).parent.parent / "alembic.ini"))
    cfg.set_main_option("script_location", str(Path(__file__).parent.parent / "alembic"))
    assert ScriptDirectory.from_config(cfg).get_heads() == ["e5b9c2d7a4f8"]
