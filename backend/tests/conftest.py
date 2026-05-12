"""Pytest fixtures shared across the test suite.

Tests run against an in-memory SQLite database via aiosqlite, with the
`get_db` dependency overridden per test. This is a pragmatic stopgap —
the production target is Postgres, and the User model uses a portable
``sqlalchemy.Uuid`` to keep both backends happy. Once we wire up
testcontainers (see project docs) this fixture should swap to a real
Postgres + Alembic migrations.

Only the ``users`` table is created here. Quiz/Session models use
Postgres-specific ``JSONB`` and shouldn't be touched by tests that
rely on this fixture.
"""
from collections.abc import AsyncIterator

import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

from app.core.database import get_db
from app.main import app
from app.models.user import User


@pytest_asyncio.fixture
async def db_session() -> AsyncIterator[AsyncSession]:
    engine = create_async_engine(
        "sqlite+aiosqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
        future=True,
    )
    async with engine.begin() as conn:
        await conn.run_sync(User.__table__.create)
    session_factory = async_sessionmaker(bind=engine, expire_on_commit=False, autoflush=False)
    async with session_factory() as session:
        yield session
    await engine.dispose()


@pytest_asyncio.fixture
async def client(db_session: AsyncSession) -> AsyncIterator[AsyncClient]:
    async def override_get_db() -> AsyncIterator[AsyncSession]:
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
            yield ac
    finally:
        app.dependency_overrides.pop(get_db, None)
