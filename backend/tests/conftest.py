"""Pytest fixtures shared across the test suite.

Tests run against an in-memory SQLite database via aiosqlite, with the
`get_db` dependency overridden per test. This is a pragmatic stopgap —
the production target is Postgres, and models use cross-dialect column
types (``sqlalchemy.Uuid``, ``JSON().with_variant(JSONB, "postgresql")``)
to keep both backends happy. Once we wire up testcontainers (see project
docs) this fixture should swap to a real Postgres + Alembic migrations.

The ``Session`` model still uses Postgres-specific ``UUID`` columns and is
not created here — tests that need live sessions should opt into Postgres.
"""
from collections.abc import AsyncIterator

import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

from app.core.database import get_db
from app.main import app
from app.models.media import MediaAsset, MediaFolder
from app.models.quiz import Quiz
from app.models.user import User
from app.services.storage import InMemoryStorage, Storage, get_storage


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
        await conn.run_sync(Quiz.__table__.create)
        await conn.run_sync(MediaFolder.__table__.create)
        await conn.run_sync(MediaAsset.__table__.create)
    session_factory = async_sessionmaker(bind=engine, expire_on_commit=False, autoflush=False)
    async with session_factory() as session:
        yield session
    await engine.dispose()


@pytest_asyncio.fixture
async def client(db_session: AsyncSession) -> AsyncIterator[AsyncClient]:
    async def override_get_db() -> AsyncIterator[AsyncSession]:
        yield db_session

    # One in-memory storage per test so media uploads don't hit a real MinIO.
    storage: Storage = InMemoryStorage()

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_storage] = lambda: storage
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
            yield ac
    finally:
        app.dependency_overrides.pop(get_db, None)
        app.dependency_overrides.pop(get_storage, None)
