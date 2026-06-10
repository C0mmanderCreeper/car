"""create sessions table

Revision ID: 0004_create_sessions
Revises: 0003_create_media
Create Date: 2026-06-10 10:00:00

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0004_create_sessions"
down_revision: Union[str, None] = "0003_create_media"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "sessions",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "quiz_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("quizzes.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "host_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("code", sa.String(length=12), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="lobby"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_sessions_quiz_id", "sessions", ["quiz_id"])
    op.create_index("ix_sessions_host_id", "sessions", ["host_id"])
    op.create_index("ix_sessions_code", "sessions", ["code"], unique=True)


def downgrade() -> None:
    op.drop_index("ix_sessions_code", table_name="sessions")
    op.drop_index("ix_sessions_host_id", table_name="sessions")
    op.drop_index("ix_sessions_quiz_id", table_name="sessions")
    op.drop_table("sessions")
