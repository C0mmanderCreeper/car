"""Pytest fixtures shared across the test suite.

TODO:
- Spin up a dedicated test Postgres (testcontainers or a per-session DB) and
  run Alembic migrations against it.
- Truncate tables between tests rather than rolling back, since some flows
  rely on real commits.
- Expose an `authenticated_client` fixture that registers a user and attaches
  the access token.
"""
from collections.abc import AsyncIterator

import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app


@pytest.fixture
async def client() -> AsyncIterator[AsyncClient]:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        yield ac
