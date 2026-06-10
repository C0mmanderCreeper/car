"""WebSocket endpoint for real-time session play.

Connection URL::

    /ws/session/{session_id}?role=host&token=<jwt>     # the host
    /ws/session/{session_id}?role=player&name=<nick>   # an anonymous player

Players need no account — only a nickname. The host authenticates with their
access token, which must belong to the user that created the session.

Message protocol (JSON). Client → server:

    {"type": "start"}                  (host) begin the quiz
    {"type": "advance"}                (host) go to the next slide / end
    {"type": "reveal"}                 (host) score + reveal current question
    {"type": "end"}                    (host) end the session now
    {"type": "adjust_score",
     "participantId": ..., "delta": ...}  (host) manual scoreboard adjustment
    {"type": "answer", "value": ...}   (player) answer the current question

Server → client (broadcast unless noted):

    {"type": "state", ...}             snapshot, sent only to the joining socket
    {"type": "lobby", "participants"}  roster changed
    {"type": "slide", ...}             current slide changed
    {"type": "answers", ...}           an answer came in (progress for the host)
    {"type": "results", ...}           question revealed (correct answer + board)
    {"type": "scores", ...}            scores changed outside a reveal (host adjustment)
    {"type": "ended", "leaderboard"}   session over
"""
from __future__ import annotations

import uuid
from copy import deepcopy
from typing import Any

from fastapi import APIRouter, Depends, WebSocket, WebSocketDisconnect
from jose import JWTError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import decode_token
from app.models.session import Session
from app.services import session_service
from app.services.session_runtime import QUESTION_TYPES, SessionRuntime
from app.services.session_service import SessionError
from app.websockets.manager import manager

router = APIRouter()

# Close codes (4000-4999 is the app-private range).
_CLOSE_NOT_FOUND = 4004
_CLOSE_UNAUTHORIZED = 4401


def _authorize_host(token: str | None, host_id: uuid.UUID) -> bool:
    if not token:
        return False
    try:
        payload = decode_token(token)
    except JWTError:
        return False
    return payload.get("type") == "access" and payload.get("sub") == str(host_id)


def _sanitize_slide(slide: dict[str, Any] | None) -> dict[str, Any] | None:
    """Strip answer keys so players can't read the solution from the payload."""
    if slide is None:
        return None
    clean = deepcopy(slide)
    for component in clean.get("components", []):
        if component.get("type") in QUESTION_TYPES:
            component.pop("correct", None)
            component.pop("answer", None)
    return clean


def _slide_payload(runtime: SessionRuntime) -> dict[str, Any]:
    return {
        "type": "slide",
        "index": runtime.current_index,
        "total": runtime.total_slides,
        "slide": _sanitize_slide(runtime.current_slide()),
        "isQuestion": runtime.is_question_slide(),
    }


def _lobby_payload(runtime: SessionRuntime) -> dict[str, Any]:
    return {"type": "lobby", "participants": runtime.participants_public()}


def _ended_payload(runtime: SessionRuntime) -> dict[str, Any]:
    return {"type": "ended", "leaderboard": runtime.leaderboard()}


def _scores_payload(runtime: SessionRuntime) -> dict[str, Any]:
    return {
        "type": "scores",
        "participants": runtime.participants_public(),
        "leaderboard": runtime.leaderboard(),
    }


def _state_payload(runtime: SessionRuntime) -> dict[str, Any]:
    """Full snapshot for a socket that just connected (host refresh / late join)."""
    return {
        "type": "state",
        "status": runtime.status,
        "index": runtime.current_index,
        "total": runtime.total_slides,
        "participants": runtime.participants_public(),
        "slide": _sanitize_slide(runtime.current_slide()),
        "isQuestion": runtime.is_question_slide(),
        "revealed": runtime.revealed,
        "leaderboard": runtime.leaderboard(),
    }


async def _handle_host_message(
    db: AsyncSession, session_id: str, runtime: SessionRuntime, message: dict[str, Any]
) -> None:
    sid = uuid.UUID(session_id)
    message_type = message.get("type")
    if message_type == "start":
        runtime.start()
        await session_service.set_status(db, sid, runtime.status)
        if runtime.status == Session.STATUS_ENDED:
            await manager.broadcast(session_id, _ended_payload(runtime))
        else:
            await manager.broadcast(session_id, _slide_payload(runtime))
    elif message_type == "advance":
        runtime.advance()
        if runtime.status == Session.STATUS_ENDED:
            await session_service.set_status(db, sid, Session.STATUS_ENDED)
            await manager.broadcast(session_id, _ended_payload(runtime))
        else:
            await manager.broadcast(session_id, _slide_payload(runtime))
    elif message_type == "reveal":
        results = runtime.reveal()
        await manager.broadcast(
            session_id,
            {"type": "results", "index": runtime.current_index, **results},
        )
    elif message_type == "end":
        runtime.end()
        await session_service.set_status(db, sid, Session.STATUS_ENDED)
        await manager.broadcast(session_id, _ended_payload(runtime))
    elif message_type == "adjust_score":
        participant_id = message.get("participantId")
        delta = message.get("delta")
        # bool is an int subclass — reject it so {"delta": true} can't slip in.
        if (
            isinstance(participant_id, str)
            and isinstance(delta, int)
            and not isinstance(delta, bool)
            and runtime.adjust_score(participant_id, delta)
        ):
            await manager.broadcast(session_id, _scores_payload(runtime))


async def _handle_player_message(
    session_id: str, runtime: SessionRuntime, participant_id: str, message: dict[str, Any]
) -> None:
    if message.get("type") == "answer":
        accepted = runtime.submit_answer(participant_id, message.get("value"))
        if accepted:
            await manager.broadcast(
                session_id,
                {
                    "type": "answers",
                    "count": runtime.answer_count,
                    "total": len(runtime.participants),
                },
            )


@router.websocket("/ws/session/{session_id}")
async def session_socket(
    websocket: WebSocket,
    session_id: str,
    role: str = "player",
    token: str | None = None,
    name: str | None = None,
    db: AsyncSession = Depends(get_db),
) -> None:
    try:
        sid = uuid.UUID(session_id)
    except ValueError:
        await websocket.close(code=_CLOSE_NOT_FOUND)
        return

    try:
        session = await session_service.get_session(db, sid)
    except SessionError:
        await websocket.close(code=_CLOSE_NOT_FOUND)
        return

    if session.status == Session.STATUS_ENDED:
        await websocket.close(code=_CLOSE_NOT_FOUND)
        return

    is_host = role == "host"
    if is_host and not _authorize_host(token, session.host_id):
        await websocket.close(code=_CLOSE_UNAUTHORIZED)
        return

    await websocket.accept()

    # Build the runtime from a fresh snapshot of the quiz's slides. Whoever
    # connects first (host or an eager player) seeds it; later sockets share it.
    slides = await session_service.load_slides(db, session.quiz_id)
    live = manager.get_or_create(session_id, slides)
    runtime = live.runtime

    participant_id: str | None = None
    if not is_host:
        participant_id = uuid.uuid4().hex
        display_name = (name or "").strip()[:40] or "Player"
        runtime.add_participant(participant_id, display_name)

    manager.register(session_id, websocket, participant_id)

    await websocket.send_json(_state_payload(runtime))
    if not is_host:
        # New player → refresh everyone's roster.
        await manager.broadcast(session_id, _lobby_payload(runtime))

    try:
        while True:
            message = await websocket.receive_json()
            if not isinstance(message, dict):
                continue
            if is_host:
                await _handle_host_message(db, session_id, runtime, message)
            elif participant_id is not None:
                await _handle_player_message(session_id, runtime, participant_id, message)
    except WebSocketDisconnect:
        pass
    finally:
        manager.unregister(session_id, websocket)
        if participant_id is not None:
            runtime.remove_participant(participant_id)
            await manager.broadcast(session_id, _lobby_payload(runtime))
        manager.drop(session_id)
