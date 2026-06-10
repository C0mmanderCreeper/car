"""Business logic for live quiz sessions.

Routers (and the WebSocket layer) catch :class:`SessionError` and translate
the code into an HTTP/close response. Keeping HTTP concerns out of the service
makes it reusable from the WebSocket handler.

This module owns the *durable* side of a session (the DB row, the join code).
The ephemeral game state lives in :mod:`app.services.session_runtime`, driven
by :mod:`app.websockets.manager`.
"""
import secrets
import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import errors
from app.models.quiz import Quiz
from app.models.session import Session

# Join-code alphabet: uppercase + digits, minus the visually ambiguous
# 0/O/1/I/L so players reading a code off a screen don't mistype it.
_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
_CODE_LENGTH = 6
# Bounded retry on the (astronomically unlikely) unique-code collision.
_CODE_MAX_ATTEMPTS = 10


class SessionError(Exception):
    """Session operation failure with a stable error code (see app.core.errors)."""

    def __init__(self, code: str) -> None:
        super().__init__(code)
        self.code = code


def generate_code(length: int = _CODE_LENGTH) -> str:
    return "".join(secrets.choice(_CODE_ALPHABET) for _ in range(length))


async def create_session(db: AsyncSession, host_id: uuid.UUID, quiz_id: uuid.UUID) -> Session:
    """Start a session for a quiz the caller owns.

    Raises ``SESSION_QUIZ_NOT_FOUND`` if the quiz is missing or owned by
    someone else, and ``SESSION_EMPTY_QUIZ`` if it has no slides to play.
    """
    result = await db.execute(
        select(Quiz).where(Quiz.id == quiz_id, Quiz.owner_id == host_id)
    )
    quiz = result.scalar_one_or_none()
    if quiz is None:
        raise SessionError(errors.SESSION_QUIZ_NOT_FOUND)

    slides = quiz.slides.get("slides", []) if isinstance(quiz.slides, dict) else []
    if not slides:
        raise SessionError(errors.SESSION_EMPTY_QUIZ)

    for _ in range(_CODE_MAX_ATTEMPTS):
        session = Session(quiz_id=quiz_id, host_id=host_id, code=generate_code())
        db.add(session)
        try:
            await db.commit()
        except IntegrityError:
            await db.rollback()
            continue
        await db.refresh(session)
        return session

    raise SessionError(errors.SESSION_NOT_FOUND)


async def get_session_by_code(db: AsyncSession, code: str) -> Session:
    """Resolve a join code to a session. Ended sessions can't be joined."""
    result = await db.execute(select(Session).where(Session.code == code.upper()))
    session = result.scalar_one_or_none()
    if session is None:
        raise SessionError(errors.SESSION_NOT_FOUND)
    if session.status == Session.STATUS_ENDED:
        raise SessionError(errors.SESSION_ENDED)
    return session


async def get_session(db: AsyncSession, session_id: uuid.UUID) -> Session:
    result = await db.execute(select(Session).where(Session.id == session_id))
    session = result.scalar_one_or_none()
    if session is None:
        raise SessionError(errors.SESSION_NOT_FOUND)
    return session


async def load_slides(db: AsyncSession, quiz_id: uuid.UUID) -> list[dict[str, Any]]:
    """Snapshot a quiz's slides for a session to play. Empty list if gone."""
    result = await db.execute(select(Quiz).where(Quiz.id == quiz_id))
    quiz = result.scalar_one_or_none()
    if quiz is None or not isinstance(quiz.slides, dict):
        return []
    slides = quiz.slides.get("slides", [])
    return slides if isinstance(slides, list) else []


async def set_status(db: AsyncSession, session_id: uuid.UUID, status: str) -> None:
    """Persist a lifecycle transition, stamping ``ended_at`` when ending."""
    session = await get_session(db, session_id)
    session.status = status
    if status == Session.STATUS_ENDED and session.ended_at is None:
        session.ended_at = datetime.now(tz=UTC)
    await db.commit()
