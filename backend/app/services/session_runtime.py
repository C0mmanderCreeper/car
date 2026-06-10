"""In-memory game state for a single live session.

This module is deliberately free of I/O — no DB, no Redis, no WebSockets — so
the flow and scoring rules can be unit-tested in isolation. The WebSocket layer
(:mod:`app.websockets.manager`) owns one :class:`SessionRuntime` per live
session and drives it in response to host/player messages, then broadcasts the
dict payloads these methods return.

Lifecycle::

    lobby ──start()──▶ running(slide 0) ──advance()──▶ running(slide 1) ──▶ ...
                                                    └──advance() past end──▶ ended

For a question slide the host typically calls :meth:`reveal` (scores answers,
exposes the correct answer) before :meth:`advance` moves on.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

# Component types that turn a slide into a scored question.
QUESTION_TYPES = frozenset({"single_choice", "multiple_choice", "free_text"})

_DEFAULT_POINTS = 100


@dataclass
class Participant:
    id: str
    name: str
    score: int = 0


@dataclass
class SessionRuntime:
    slides: list[dict[str, Any]]
    status: str = "lobby"
    # -1 means "not started yet"; once running it indexes into ``slides``.
    current_index: int = -1
    revealed: bool = False
    participants: dict[str, Participant] = field(default_factory=dict)
    # participant_id -> their answer for the *current* question slide. Reset
    # whenever the current slide changes.
    _answers: dict[str, Any] = field(default_factory=dict)

    # ── participants ─────────────────────────────────────────────────────
    def add_participant(self, participant_id: str, name: str) -> Participant:
        """Add or rename a participant. Idempotent on reconnect (keeps score)."""
        existing = self.participants.get(participant_id)
        if existing is not None:
            existing.name = name
            return existing
        participant = Participant(id=participant_id, name=name)
        self.participants[participant_id] = participant
        return participant

    def remove_participant(self, participant_id: str) -> None:
        self.participants.pop(participant_id, None)
        self._answers.pop(participant_id, None)

    def adjust_score(self, participant_id: str, delta: int) -> bool:
        """Manually change a participant's score (host scoreboard +/- controls).

        Scores are clamped at zero so removing points can't push a player
        negative. Returns ``True`` if the participant exists.
        """
        participant = self.participants.get(participant_id)
        if participant is None:
            return False
        participant.score = max(0, participant.score + delta)
        return True

    def participants_public(self) -> list[dict[str, Any]]:
        return [{"id": p.id, "name": p.name, "score": p.score} for p in self.participants.values()]

    # ── slide access ─────────────────────────────────────────────────────
    @property
    def total_slides(self) -> int:
        return len(self.slides)

    def current_slide(self) -> dict[str, Any] | None:
        if 0 <= self.current_index < len(self.slides):
            return self.slides[self.current_index]
        return None

    def _question_component(self) -> dict[str, Any] | None:
        """The first scorable component on the current slide, if any."""
        slide = self.current_slide()
        if slide is None:
            return None
        for component in slide.get("components", []):
            if component.get("type") in QUESTION_TYPES:
                return component
        return None

    def is_question_slide(self) -> bool:
        return self._question_component() is not None

    # ── flow control ─────────────────────────────────────────────────────
    def start(self) -> None:
        """Move from lobby to the first slide. No-op if already past lobby."""
        if self.status != "lobby":
            return
        self.status = "running"
        self.current_index = 0 if self.slides else -1
        self.revealed = False
        self._answers.clear()
        if not self.slides:
            self.status = "ended"

    def advance(self) -> None:
        """Move to the next slide, or end the session past the last slide."""
        if self.status != "running":
            return
        self.current_index += 1
        self.revealed = False
        self._answers.clear()
        if self.current_index >= len(self.slides):
            self.current_index = len(self.slides)
            self.status = "ended"

    def end(self) -> None:
        self.status = "ended"

    # ── answers + scoring ────────────────────────────────────────────────
    def submit_answer(self, participant_id: str, value: Any) -> bool:
        """Record a participant's answer to the current question.

        Returns ``True`` if accepted. Rejected when the session isn't running,
        the answer was already revealed, the current slide isn't a question,
        the participant is unknown, or they already answered (no overwrites).
        """
        if self.status != "running" or self.revealed:
            return False
        if not self.is_question_slide():
            return False
        if participant_id not in self.participants:
            return False
        if participant_id in self._answers:
            return False
        self._answers[participant_id] = value
        return True

    @property
    def answer_count(self) -> int:
        return len(self._answers)

    def _is_correct(self, component: dict[str, Any], value: Any) -> bool:
        qtype = component.get("type")
        if qtype == "single_choice":
            return value == component.get("correct")
        if qtype == "multiple_choice":
            correct = component.get("correct")
            if not isinstance(correct, list) or not isinstance(value, list):
                return False
            # Order-independent set comparison; ignores duplicate selections.
            return set(value) == set(correct)
        if qtype == "free_text":
            answer = component.get("answer")
            if not isinstance(answer, str) or not isinstance(value, str):
                return False
            return value.strip().casefold() == answer.strip().casefold()
        return False

    def reveal(self) -> dict[str, Any]:
        """Score the current question's answers and expose the correct answer.

        Idempotent: scoring only runs once even if called repeatedly (so a host
        double-click can't double-award points). Returns a payload describing
        the correct answer and the updated leaderboard.
        """
        component = self._question_component()
        already_revealed = self.revealed
        self.revealed = True

        if component is None:
            return {"correct": None, "points": 0, "leaderboard": self.leaderboard()}

        points = component.get("points")
        if not isinstance(points, int):
            points = _DEFAULT_POINTS

        if not already_revealed:
            for participant_id, value in self._answers.items():
                if self._is_correct(component, value):
                    participant = self.participants.get(participant_id)
                    if participant is not None:
                        participant.score += points

        return {
            "correct": self._correct_answer(component),
            "points": points,
            "answer_count": self.answer_count,
            "leaderboard": self.leaderboard(),
        }

    def _correct_answer(self, component: dict[str, Any]) -> Any:
        qtype = component.get("type")
        if qtype in ("single_choice", "multiple_choice"):
            return component.get("correct")
        if qtype == "free_text":
            return component.get("answer")
        return None

    def leaderboard(self) -> list[dict[str, Any]]:
        ranked = sorted(self.participants.values(), key=lambda p: (-p.score, p.name.casefold()))
        return [{"id": p.id, "name": p.name, "score": p.score} for p in ranked]
