"""Business logic for quiz CRUD.

Routers should catch :class:`QuizError` and translate the code into an
``HTTPException``. Keeping HTTP concerns out of the service makes it
reusable from non-HTTP contexts (e.g. session start, CLI seeding).
"""
import uuid
from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import errors
from app.models.quiz import Quiz


class QuizError(Exception):
    """Quiz operation failure with a stable error code (see app.core.errors)."""

    def __init__(self, code: str) -> None:
        super().__init__(code)
        self.code = code


async def list_user_quizzes(db: AsyncSession, owner_id: uuid.UUID) -> list[Quiz]:
    result = await db.execute(
        select(Quiz).where(Quiz.owner_id == owner_id).order_by(desc(Quiz.updated_at))
    )
    return list(result.scalars())


async def create_quiz(db: AsyncSession, owner_id: uuid.UUID, title: str) -> Quiz:
    quiz = Quiz(owner_id=owner_id, title=title, slides={"slides": []})
    db.add(quiz)
    await db.commit()
    await db.refresh(quiz)
    return quiz


async def get_quiz(db: AsyncSession, owner_id: uuid.UUID, quiz_id: uuid.UUID) -> Quiz:
    result = await db.execute(
        select(Quiz).where(Quiz.id == quiz_id, Quiz.owner_id == owner_id)
    )
    quiz = result.scalar_one_or_none()
    if quiz is None:
        raise QuizError(errors.QUIZ_NOT_FOUND)
    return quiz


async def update_quiz(
    db: AsyncSession, owner_id: uuid.UUID, quiz_id: uuid.UUID, title: str | None
) -> Quiz:
    quiz = await get_quiz(db, owner_id, quiz_id)
    if title is not None:
        quiz.title = title
    await db.commit()
    await db.refresh(quiz)
    return quiz


async def delete_quiz(db: AsyncSession, owner_id: uuid.UUID, quiz_id: uuid.UUID) -> None:
    quiz = await get_quiz(db, owner_id, quiz_id)
    await db.delete(quiz)
    await db.commit()


async def get_slides(
    db: AsyncSession, owner_id: uuid.UUID, quiz_id: uuid.UUID
) -> dict[str, Any]:
    quiz = await get_quiz(db, owner_id, quiz_id)
    return quiz.slides


async def save_slides(
    db: AsyncSession,
    owner_id: uuid.UUID,
    quiz_id: uuid.UUID,
    slides: dict[str, Any],
) -> dict[str, Any]:
    quiz = await get_quiz(db, owner_id, quiz_id)
    # Assign a fresh dict so SQLAlchemy detects the change on JSON/JSONB columns
    # (in-place mutation of the existing dict would not flip the dirty flag).
    quiz.slides = slides
    await db.commit()
    await db.refresh(quiz)
    return quiz.slides
