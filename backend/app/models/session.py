import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String, Uuid, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class Session(Base):
    """A live quiz session.

    The DB row holds only durable facts (who hosts which quiz, the join code,
    the lifecycle status). Ephemeral game state — connected participants, the
    current slide, submitted answers, the running leaderboard — lives in memory
    in the WebSocket layer (see ``app.websockets.manager``). Redis-backed state
    is the production target for multi-instance deploys; v1 keeps it in-process.

    Columns use the cross-dialect ``sqlalchemy.Uuid`` (like ``Quiz``) so the
    SQLite test fixture can create the table without Postgres extensions.
    """

    __tablename__ = "sessions"

    # Lifecycle: "lobby" (created, waiting) → "running" (host advancing slides)
    # → "ended". Mirrored by the in-memory runtime; the column lets a process
    # restart or a late HTTP join know whether the session is still joinable.
    STATUS_LOBBY = "lobby"
    STATUS_RUNNING = "running"
    STATUS_ENDED = "ended"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    quiz_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("quizzes.id", ondelete="CASCADE"), index=True, nullable=False
    )
    host_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    code: Mapped[str] = mapped_column(String(12), unique=True, nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default=STATUS_LOBBY)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
