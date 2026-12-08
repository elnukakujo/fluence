"""table `review_resume`: the pending review of a learner per language and scope, so any device resumes it (RC-29)

Additive and idempotent (a table already present is skipped). Rows go with their language and their user.

Revision ID: d1a7c3e9f2b6
Revises: c8f2a6d4e9b1
Create Date: 2026-12-08
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'd1a7c3e9f2b6'
down_revision: Union[str, Sequence[str], None] = 'c8f2a6d4e9b1'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    if "review_resume" in sa.inspect(op.get_bind()).get_table_names():
        return
    op.create_table(
        "review_resume",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("user_id", sa.String(), sa.ForeignKey("user.id", ondelete="CASCADE"), nullable=False),
        sa.Column("language_id", sa.String(), sa.ForeignKey("language.id", ondelete="CASCADE"), nullable=False),
        sa.Column("scope_key", sa.String(), nullable=False),
        sa.Column("session_id", sa.String(), nullable=False),
        sa.Column("card_ids", sa.JSON(), nullable=False),
        sa.Column("queue_len", sa.Integer(), nullable=False),
        sa.Column("swaps", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("done", sa.JSON(), nullable=False),
        sa.Column("day", sa.Date(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("user_id", "language_id", "scope_key", name="uq_review_resume_scope"),
    )
    op.create_index("ix_review_resume_id", "review_resume", ["id"])


def downgrade() -> None:
    if "review_resume" in sa.inspect(op.get_bind()).get_table_names():
        op.drop_table("review_resume")
