"""Tests for the WebSocket handler's pure helpers and message handlers.

The socket endpoint itself (accept + receive loop) is exercised end-to-end by
the frontend's session flow; here we cover the protocol-building helpers and the
host/player message handlers directly, since they hold the wiring logic.
"""
import uuid
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import create_access_token, create_refresh_token
from app.models.quiz import Quiz
from app.models.session import Session
from app.models.user import User
from app.services import session_service
from app.services.session_runtime import SessionRuntime
from app.websockets import session_handler as h
from app.websockets.manager import manager

_QUESTION_SLIDE = {
    "id": "s1",
    "background": "#fff",
    "components": [
        {"id": "t", "type": "text", "content": "Q?"},
        {
            "id": "q",
            "type": "single_choice",
            "options": ["A", "B"],
            "correct": 1,
            "points": 100,
            "answer": "secret",
        },
    ],
}


class FakeWebSocket:
    def __init__(self) -> None:
        self.sent: list[dict[str, Any]] = []

    async def send_json(self, message: dict[str, Any]) -> None:
        self.sent.append(message)


# ── pure helpers ─────────────────────────────────────────────────────────


def test_sanitize_slide_strips_answer_keys() -> None:
    clean = h._sanitize_slide(_QUESTION_SLIDE)
    assert clean is not None
    question = clean["components"][1]
    assert "correct" not in question
    assert "answer" not in question
    # Non-answer fields survive.
    assert question["options"] == ["A", "B"]
    # The original is untouched (deep copy).
    assert _QUESTION_SLIDE["components"][1]["correct"] == 1


def test_sanitize_slide_handles_none() -> None:
    assert h._sanitize_slide(None) is None


def test_authorize_host_accepts_matching_access_token() -> None:
    host_id = uuid.uuid4()
    token = create_access_token(str(host_id))
    assert h._authorize_host(token, host_id) is True


def test_authorize_host_rejects_wrong_user_and_refresh_token() -> None:
    host_id = uuid.uuid4()
    assert h._authorize_host(create_access_token(str(uuid.uuid4())), host_id) is False
    assert h._authorize_host(create_refresh_token(str(host_id)), host_id) is False
    assert h._authorize_host(None, host_id) is False
    assert h._authorize_host("garbage", host_id) is False


def test_slide_payload_is_sanitized() -> None:
    runtime = SessionRuntime(slides=[_QUESTION_SLIDE])
    runtime.start()
    payload = h._slide_payload(runtime)
    assert payload["type"] == "slide"
    assert payload["isQuestion"] is True
    assert "correct" not in payload["slide"]["components"][1]


def test_state_payload_snapshot() -> None:
    runtime = SessionRuntime(slides=[_QUESTION_SLIDE])
    runtime.add_participant("p1", "Alice")
    payload = h._state_payload(runtime)
    assert payload["type"] == "state"
    assert payload["status"] == "lobby"
    assert payload["total"] == 1
    assert payload["participants"][0]["name"] == "Alice"


# ── async message handlers ─────────────────────────────────────────────────


async def _seed_session(db: AsyncSession, slides: list[dict]) -> Session:
    user = User(email=f"{uuid.uuid4().hex}@e.com", password_hash="x", display_name="H")
    db.add(user)
    await db.commit()
    await db.refresh(user)
    quiz = Quiz(owner_id=user.id, title="Q", slides={"slides": slides})
    db.add(quiz)
    await db.commit()
    await db.refresh(quiz)
    return await session_service.create_session(db, user.id, quiz.id)


def _wire_runtime(session_id: str, slides: list[dict]) -> tuple[SessionRuntime, FakeWebSocket]:
    live = manager.get_or_create(session_id, slides=slides)
    ws = FakeWebSocket()
    manager.register(session_id, ws, participant_id=None)
    return live.runtime, ws


def _types(ws: FakeWebSocket) -> list[str]:
    return [m["type"] for m in ws.sent]


async def test_host_start_broadcasts_slide(db_session: AsyncSession) -> None:
    session = await _seed_session(db_session, [_QUESTION_SLIDE])
    sid = str(session.id)
    runtime, ws = _wire_runtime(sid, [_QUESTION_SLIDE])
    try:
        await h._handle_host_message(db_session, sid, runtime, {"type": "start"})
        assert "slide" in _types(ws)
        assert runtime.status == "running"
        refreshed = await session_service.get_session(db_session, session.id)
        assert refreshed.status == Session.STATUS_RUNNING
    finally:
        manager.unregister(sid, ws)
        manager.drop(sid)


async def test_host_advance_past_end_broadcasts_ended(db_session: AsyncSession) -> None:
    session = await _seed_session(db_session, [_QUESTION_SLIDE])
    sid = str(session.id)
    runtime, ws = _wire_runtime(sid, [_QUESTION_SLIDE])
    try:
        await h._handle_host_message(db_session, sid, runtime, {"type": "start"})
        await h._handle_host_message(db_session, sid, runtime, {"type": "advance"})
        assert "ended" in _types(ws)
        refreshed = await session_service.get_session(db_session, session.id)
        assert refreshed.status == Session.STATUS_ENDED
    finally:
        manager.unregister(sid, ws)
        manager.drop(sid)


async def test_host_reveal_scores_and_broadcasts_results(db_session: AsyncSession) -> None:
    session = await _seed_session(db_session, [_QUESTION_SLIDE])
    sid = str(session.id)
    runtime, ws = _wire_runtime(sid, [_QUESTION_SLIDE])
    runtime.add_participant("p1", "Alice")
    try:
        await h._handle_host_message(db_session, sid, runtime, {"type": "start"})
        runtime.submit_answer("p1", 1)
        await h._handle_host_message(db_session, sid, runtime, {"type": "reveal"})
        results = [m for m in ws.sent if m["type"] == "results"]
        assert results and results[0]["correct"] == 1
        assert runtime.participants["p1"].score == 100
    finally:
        manager.unregister(sid, ws)
        manager.drop(sid)


async def test_host_end_broadcasts_ended(db_session: AsyncSession) -> None:
    session = await _seed_session(db_session, [_QUESTION_SLIDE])
    sid = str(session.id)
    runtime, ws = _wire_runtime(sid, [_QUESTION_SLIDE])
    try:
        await h._handle_host_message(db_session, sid, runtime, {"type": "end"})
        assert "ended" in _types(ws)
        assert runtime.status == "ended"
    finally:
        manager.unregister(sid, ws)
        manager.drop(sid)


async def test_host_adjust_score_broadcasts_scores(db_session: AsyncSession) -> None:
    session = await _seed_session(db_session, [_QUESTION_SLIDE])
    sid = str(session.id)
    runtime, ws = _wire_runtime(sid, [_QUESTION_SLIDE])
    runtime.add_participant("p1", "Alice")
    try:
        await h._handle_host_message(
            db_session, sid, runtime, {"type": "adjust_score", "participantId": "p1", "delta": 50}
        )
        scores = [m for m in ws.sent if m["type"] == "scores"]
        assert scores
        assert scores[0]["participants"][0]["score"] == 50
        assert scores[0]["leaderboard"][0]["score"] == 50
        assert runtime.participants["p1"].score == 50
    finally:
        manager.unregister(sid, ws)
        manager.drop(sid)


async def test_host_adjust_score_invalid_payload_is_silent(db_session: AsyncSession) -> None:
    session = await _seed_session(db_session, [_QUESTION_SLIDE])
    sid = str(session.id)
    runtime, ws = _wire_runtime(sid, [_QUESTION_SLIDE])
    runtime.add_participant("p1", "Alice")
    try:
        # Unknown participant, non-int delta, bool delta → no broadcast, no change.
        for message in (
            {"type": "adjust_score", "participantId": "ghost", "delta": 50},
            {"type": "adjust_score", "participantId": "p1", "delta": "50"},
            {"type": "adjust_score", "participantId": "p1", "delta": True},
            {"type": "adjust_score"},
        ):
            await h._handle_host_message(db_session, sid, runtime, message)
        assert "scores" not in _types(ws)
        assert runtime.participants["p1"].score == 0
    finally:
        manager.unregister(sid, ws)
        manager.drop(sid)


async def test_player_answer_broadcasts_progress() -> None:
    sid = uuid.uuid4().hex
    runtime, ws = _wire_runtime(sid, [_QUESTION_SLIDE])
    runtime.add_participant("p1", "Alice")
    runtime.start()
    try:
        await h._handle_player_message(sid, runtime, "p1", {"type": "answer", "value": 1})
        answers = [m for m in ws.sent if m["type"] == "answers"]
        assert answers and answers[0]["count"] == 1
    finally:
        manager.unregister(sid, ws)
        manager.drop(sid)


async def test_player_invalid_answer_is_silent() -> None:
    sid = uuid.uuid4().hex
    runtime, ws = _wire_runtime(sid, [_QUESTION_SLIDE])
    runtime.add_participant("p1", "Alice")
    # Not started → answer rejected → no broadcast.
    try:
        await h._handle_player_message(sid, runtime, "p1", {"type": "answer", "value": 1})
        assert "answers" not in _types(ws)
    finally:
        manager.unregister(sid, ws)
        manager.drop(sid)
