"""Tests for the durable (DB-backed) side of sessions."""
import uuid

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import errors
from app.models.quiz import Quiz
from app.models.session import Session
from app.models.user import User
from app.services import session_service
from app.services.session_service import SessionError, generate_code

_SLIDES = [{"id": "s1", "background": "#fff", "components": [{"id": "t", "type": "text"}]}]


async def _seed_user(db: AsyncSession, email: str = "host@example.com") -> User:
    user = User(email=email, password_hash="x", display_name="Host")
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return user


async def _seed_quiz(db: AsyncSession, owner_id: uuid.UUID, slides: list[dict]) -> Quiz:
    quiz = Quiz(owner_id=owner_id, title="Quiz", slides={"slides": slides})
    db.add(quiz)
    await db.commit()
    await db.refresh(quiz)
    return quiz


def test_generate_code_format() -> None:
    code = generate_code()
    assert len(code) == 6
    # No visually ambiguous characters (0/O/1/I/L).
    assert set(code).issubset(set("ABCDEFGHJKMNPQRSTUVWXYZ23456789"))


async def test_create_session_success(db_session: AsyncSession) -> None:
    user = await _seed_user(db_session)
    quiz = await _seed_quiz(db_session, user.id, _SLIDES)

    session = await session_service.create_session(db_session, user.id, quiz.id)
    assert session.code
    assert session.status == Session.STATUS_LOBBY
    assert session.quiz_id == quiz.id


async def test_create_session_empty_quiz_rejected(db_session: AsyncSession) -> None:
    user = await _seed_user(db_session)
    quiz = await _seed_quiz(db_session, user.id, [])

    with pytest.raises(SessionError) as exc:
        await session_service.create_session(db_session, user.id, quiz.id)
    assert exc.value.code == errors.SESSION_EMPTY_QUIZ


async def test_create_session_unknown_quiz_rejected(db_session: AsyncSession) -> None:
    user = await _seed_user(db_session)
    with pytest.raises(SessionError) as exc:
        await session_service.create_session(db_session, user.id, uuid.uuid4())
    assert exc.value.code == errors.SESSION_QUIZ_NOT_FOUND


async def test_create_session_other_users_quiz_rejected(db_session: AsyncSession) -> None:
    alice = await _seed_user(db_session, "alice@example.com")
    bob = await _seed_user(db_session, "bob@example.com")
    quiz = await _seed_quiz(db_session, alice.id, _SLIDES)

    with pytest.raises(SessionError) as exc:
        await session_service.create_session(db_session, bob.id, quiz.id)
    assert exc.value.code == errors.SESSION_QUIZ_NOT_FOUND


async def test_get_by_code_rejects_ended_session(db_session: AsyncSession) -> None:
    user = await _seed_user(db_session)
    quiz = await _seed_quiz(db_session, user.id, _SLIDES)
    session = await session_service.create_session(db_session, user.id, quiz.id)

    await session_service.set_status(db_session, session.id, Session.STATUS_ENDED)

    with pytest.raises(SessionError) as exc:
        await session_service.get_session_by_code(db_session, session.code)
    assert exc.value.code == errors.SESSION_ENDED


async def test_load_slides_returns_snapshot(db_session: AsyncSession) -> None:
    user = await _seed_user(db_session)
    quiz = await _seed_quiz(db_session, user.id, _SLIDES)

    slides = await session_service.load_slides(db_session, quiz.id)
    assert slides == _SLIDES


async def test_load_slides_unknown_quiz_returns_empty(db_session: AsyncSession) -> None:
    assert await session_service.load_slides(db_session, uuid.uuid4()) == []


async def test_set_status_ended_stamps_ended_at(db_session: AsyncSession) -> None:
    user = await _seed_user(db_session)
    quiz = await _seed_quiz(db_session, user.id, _SLIDES)
    session = await session_service.create_session(db_session, user.id, quiz.id)

    await session_service.set_status(db_session, session.id, Session.STATUS_ENDED)

    refreshed = await session_service.get_session(db_session, session.id)
    assert refreshed.status == Session.STATUS_ENDED
    assert refreshed.ended_at is not None
