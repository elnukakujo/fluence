"""column `progress_tracking.hint_types`: the hint types taken for an answer (RC-25), comma-separated

Additive and idempotent (a column already present is skipped). No backfill: old rows stay NULL = not recorded.

Revision ID: e5b9c2d7a4f8
Revises: d1a7c3e9f2b6
Create Date: 2026-12-09
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'e5b9c2d7a4f8'
down_revision: Union[str, Sequence[str], None] = 'd1a7c3e9f2b6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_column() -> bool:
    return "hint_types" in {c["name"] for c in sa.inspect(op.get_bind()).get_columns("progress_tracking")}


def upgrade() -> None:
    if not _has_column():
        op.add_column("progress_tracking", sa.Column("hint_types", sa.String(), nullable=True))


def downgrade() -> None:
    if _has_column():
        op.drop_column("progress_tracking", "hint_types")
