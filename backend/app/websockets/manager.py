"""In-process registry of live sessions and their WebSocket connections.

One :class:`SessionRuntime` plus its set of connected sockets is kept per
session id, in memory. This is the v1 self-hosted strategy: a single backend
process owns all the live state. The production target for multi-instance
deploys is Redis pub/sub (each instance subscribes to a per-session channel and
relays) — when that lands, this module is the seam to swap behind.

The asyncio event loop is single-threaded, so mutating a runtime between
``await`` points is safe without locks. Broadcasting *does* await (per-socket
sends), so we iterate over a snapshot of the socket set to tolerate concurrent
disconnects.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from fastapi import WebSocket

from app.services.session_runtime import SessionRuntime


@dataclass
class LiveSession:
    runtime: SessionRuntime
    # Maps a connected socket to its identity. Host sockets have
    # ``participant_id is None``.
    connections: dict[WebSocket, str | None] = field(default_factory=dict)


class SessionManager:
    def __init__(self) -> None:
        self._sessions: dict[str, LiveSession] = {}

    def get_or_create(self, session_id: str, slides: list[dict[str, Any]]) -> LiveSession:
        live = self._sessions.get(session_id)
        if live is None:
            live = LiveSession(runtime=SessionRuntime(slides=slides))
            self._sessions[session_id] = live
        return live

    def get(self, session_id: str) -> LiveSession | None:
        return self._sessions.get(session_id)

    def register(self, session_id: str, websocket: WebSocket, participant_id: str | None) -> None:
        live = self._sessions.get(session_id)
        if live is not None:
            live.connections[websocket] = participant_id

    def unregister(self, session_id: str, websocket: WebSocket) -> None:
        live = self._sessions.get(session_id)
        if live is not None:
            live.connections.pop(websocket, None)

    def drop(self, session_id: str) -> None:
        """Forget a session once it has ended and no one is connected."""
        live = self._sessions.get(session_id)
        if live is not None and not live.connections:
            self._sessions.pop(session_id, None)

    async def broadcast(self, session_id: str, message: dict[str, Any]) -> None:
        live = self._sessions.get(session_id)
        if live is None:
            return
        # Snapshot: a send failure (client gone) must not abort the rest, and
        # we drop dead sockets as we find them.
        for websocket in list(live.connections):
            try:
                await websocket.send_json(message)
            except Exception:
                live.connections.pop(websocket, None)


# Module-level singleton — one registry for the whole process.
manager = SessionManager()
