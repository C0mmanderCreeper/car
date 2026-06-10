"""Tests for the in-process session connection registry."""
from typing import Any

import pytest

from app.websockets.manager import SessionManager


class FakeWebSocket:
    """Minimal stand-in recording broadcast payloads; can simulate a dead socket."""

    def __init__(self, *, fail: bool = False) -> None:
        self.sent: list[dict[str, Any]] = []
        self.fail = fail

    async def send_json(self, message: dict[str, Any]) -> None:
        if self.fail:
            raise RuntimeError("client gone")
        self.sent.append(message)


async def test_get_or_create_reuses_existing_runtime() -> None:
    manager = SessionManager()
    first = manager.get_or_create("s1", slides=[{"id": "a"}])
    second = manager.get_or_create("s1", slides=[{"id": "b"}])
    assert first is second
    # The second slides argument is ignored — the runtime is seeded once.
    assert second.runtime.slides == [{"id": "a"}]


async def test_broadcast_reaches_all_registered_sockets() -> None:
    manager = SessionManager()
    manager.get_or_create("s1", slides=[])
    a, b = FakeWebSocket(), FakeWebSocket()
    manager.register("s1", a, participant_id="p1")
    manager.register("s1", b, participant_id=None)

    await manager.broadcast("s1", {"type": "ping"})
    assert a.sent == [{"type": "ping"}]
    assert b.sent == [{"type": "ping"}]


async def test_broadcast_drops_dead_sockets() -> None:
    manager = SessionManager()
    manager.get_or_create("s1", slides=[])
    good, dead = FakeWebSocket(), FakeWebSocket(fail=True)
    manager.register("s1", good, participant_id=None)
    manager.register("s1", dead, participant_id=None)

    await manager.broadcast("s1", {"type": "ping"})
    live = manager.get("s1")
    assert live is not None
    assert dead not in live.connections
    assert good in live.connections


async def test_unregister_and_drop_clears_empty_session() -> None:
    manager = SessionManager()
    manager.get_or_create("s1", slides=[])
    ws = FakeWebSocket()
    manager.register("s1", ws, participant_id=None)

    manager.unregister("s1", ws)
    manager.drop("s1")
    assert manager.get("s1") is None


async def test_drop_keeps_session_with_active_connections() -> None:
    manager = SessionManager()
    manager.get_or_create("s1", slides=[])
    manager.register("s1", FakeWebSocket(), participant_id=None)
    manager.drop("s1")
    assert manager.get("s1") is not None


async def test_broadcast_to_unknown_session_is_noop() -> None:
    manager = SessionManager()
    await manager.broadcast("missing", {"type": "ping"})  # must not raise


@pytest.mark.parametrize("participant_id", ["p1", None])
async def test_register_records_identity(participant_id: str | None) -> None:
    manager = SessionManager()
    manager.get_or_create("s1", slides=[])
    ws = FakeWebSocket()
    manager.register("s1", ws, participant_id=participant_id)
    live = manager.get("s1")
    assert live is not None
    assert live.connections[ws] == participant_id
