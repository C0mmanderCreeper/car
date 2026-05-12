"""create quizzes table

Revision ID: 0002_create_quizzes
Revises: 0001_create_users
Create Date: 2026-05-12 13:00:00

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0002_create_quizzes"
down_revision: Union[str, None] = "0001_create_users"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "quizzes",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "owner_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "title",
            sa.String(length=200),
            nullable=False,
            server_default="Untitled quiz",
        ),
        sa.Column(
            "slides",
            postgresql.JSONB(),
            nullable=False,
            server_default=sa.text("'{\"slides\": []}'::jsonb"),
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )
    op.create_index("ix_quizzes_owner_id", "quizzes", ["owner_id"])


def downgrade() -> None:
    op.drop_index("ix_quizzes_owner_id", table_name="quizzes")
    op.drop_table("quizzes")
