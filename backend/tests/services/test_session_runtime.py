"""Unit tests for the pure in-memory session game logic."""
from app.services.session_runtime import SessionRuntime


def _single_choice_slide(correct: int = 1, points: int = 100) -> dict:
    return {
        "id": "s1",
        "components": [
            {"id": "q1", "type": "single_choice", "options": ["A", "B", "C"],
             "correct": correct, "points": points},
        ],
    }


def _info_slide() -> dict:
    return {"id": "intro", "components": [{"id": "t1", "type": "text", "content": "Hi"}]}


def _multiple_choice_slide(correct: list[int]) -> dict:
    return {
        "id": "s2",
        "components": [
            {"id": "q2", "type": "multiple_choice", "options": ["A", "B", "C", "D"],
             "correct": correct, "points": 50},
        ],
    }


def _free_text_slide(answer: str) -> dict:
    return {
        "id": "s3",
        "components": [{"id": "q3", "type": "free_text", "answer": answer, "points": 30}],
    }


def test_starts_in_lobby_then_advances_to_first_slide() -> None:
    rt = SessionRuntime(slides=[_info_slide(), _single_choice_slide()])
    assert rt.status == "lobby"
    assert rt.current_index == -1

    rt.start()
    assert rt.status == "running"
    assert rt.current_index == 0
    assert rt.current_slide()["id"] == "intro"


def test_advance_walks_slides_then_ends() -> None:
    rt = SessionRuntime(slides=[_info_slide(), _single_choice_slide()])
    rt.start()
    rt.advance()
    assert rt.current_index == 1
    assert rt.status == "running"
    rt.advance()
    assert rt.status == "ended"


def test_start_with_no_slides_ends_immediately() -> None:
    rt = SessionRuntime(slides=[])
    rt.start()
    assert rt.status == "ended"


def test_start_is_noop_after_running() -> None:
    rt = SessionRuntime(slides=[_info_slide(), _single_choice_slide()])
    rt.start()
    rt.advance()
    rt.start()  # should not reset back to slide 0
    assert rt.current_index == 1


def test_is_question_slide_distinguishes_info_from_question() -> None:
    rt = SessionRuntime(slides=[_info_slide(), _single_choice_slide()])
    rt.start()
    assert rt.is_question_slide() is False
    rt.advance()
    assert rt.is_question_slide() is True


def test_single_choice_scoring_awards_only_correct_answers() -> None:
    rt = SessionRuntime(slides=[_single_choice_slide(correct=1, points=100)])
    a = rt.add_participant("a", "Alice")
    b = rt.add_participant("b", "Bob")
    rt.start()

    assert rt.submit_answer("a", 1) is True  # correct
    assert rt.submit_answer("b", 0) is True  # wrong

    results = rt.reveal()
    assert results["correct"] == 1
    assert a.score == 100
    assert b.score == 0
    assert results["leaderboard"][0]["name"] == "Alice"


def test_reveal_is_idempotent() -> None:
    rt = SessionRuntime(slides=[_single_choice_slide(correct=1, points=100)])
    rt.add_participant("a", "Alice")
    rt.start()
    rt.submit_answer("a", 1)
    rt.reveal()
    rt.reveal()  # double-reveal must not double-award
    assert rt.participants["a"].score == 100


def test_multiple_choice_scoring_is_order_independent() -> None:
    rt = SessionRuntime(slides=[_multiple_choice_slide(correct=[0, 2])])
    rt.add_participant("a", "Alice")
    rt.add_participant("b", "Bob")
    rt.start()
    rt.submit_answer("a", [2, 0])  # same set, different order → correct
    rt.submit_answer("b", [0])  # incomplete → wrong
    rt.reveal()
    assert rt.participants["a"].score == 50
    assert rt.participants["b"].score == 0


def test_free_text_scoring_is_case_and_whitespace_insensitive() -> None:
    rt = SessionRuntime(slides=[_free_text_slide(answer="Paris")])
    rt.add_participant("a", "Alice")
    rt.add_participant("b", "Bob")
    rt.start()
    rt.submit_answer("a", "  paris ")  # correct after normalization
    rt.submit_answer("b", "London")  # wrong
    rt.reveal()
    assert rt.participants["a"].score == 30
    assert rt.participants["b"].score == 0


def test_cannot_answer_before_start_or_after_reveal() -> None:
    rt = SessionRuntime(slides=[_single_choice_slide()])
    rt.add_participant("a", "Alice")
    assert rt.submit_answer("a", 1) is False  # lobby

    rt.start()
    assert rt.submit_answer("a", 1) is True
    rt.reveal()
    assert rt.submit_answer("a", 0) is False  # already revealed


def test_cannot_answer_twice() -> None:
    rt = SessionRuntime(slides=[_single_choice_slide()])
    rt.add_participant("a", "Alice")
    rt.start()
    assert rt.submit_answer("a", 1) is True
    assert rt.submit_answer("a", 0) is False
    assert rt.answer_count == 1


def test_unknown_participant_cannot_answer() -> None:
    rt = SessionRuntime(slides=[_single_choice_slide()])
    rt.start()
    assert rt.submit_answer("ghost", 1) is False


def test_answers_reset_between_slides() -> None:
    rt = SessionRuntime(slides=[_single_choice_slide(), _single_choice_slide()])
    rt.add_participant("a", "Alice")
    rt.start()
    rt.submit_answer("a", 1)
    assert rt.answer_count == 1
    rt.advance()
    assert rt.answer_count == 0
    assert rt.revealed is False


def test_reconnect_keeps_score_and_renames() -> None:
    rt = SessionRuntime(slides=[_single_choice_slide()])
    rt.add_participant("a", "Alice")
    rt.start()
    rt.submit_answer("a", 1)
    rt.reveal()
    # Same id reconnects with a new display name; score is preserved.
    again = rt.add_participant("a", "Alice2")
    assert again.score == 100
    assert again.name == "Alice2"


def test_adjust_score_adds_and_removes_points() -> None:
    rt = SessionRuntime(slides=[_single_choice_slide()])
    rt.add_participant("a", "Alice")
    assert rt.adjust_score("a", 50) is True
    assert rt.participants["a"].score == 50
    assert rt.adjust_score("a", -20) is True
    assert rt.participants["a"].score == 30


def test_adjust_score_clamps_at_zero() -> None:
    rt = SessionRuntime(slides=[_single_choice_slide()])
    rt.add_participant("a", "Alice")
    rt.adjust_score("a", 10)
    rt.adjust_score("a", -999)
    assert rt.participants["a"].score == 0


def test_adjust_score_unknown_participant_is_rejected() -> None:
    rt = SessionRuntime(slides=[_single_choice_slide()])
    assert rt.adjust_score("ghost", 10) is False


def test_adjust_score_combines_with_question_scoring() -> None:
    # Manual adjustments and reveal() points accumulate on the same score.
    rt = SessionRuntime(slides=[_single_choice_slide(correct=1, points=100)])
    rt.add_participant("a", "Alice")
    rt.start()
    rt.submit_answer("a", 1)
    rt.reveal()
    rt.adjust_score("a", -30)
    assert rt.participants["a"].score == 70


def test_leaderboard_sorted_by_score_then_name() -> None:
    rt = SessionRuntime(slides=[_single_choice_slide(correct=1, points=100)])
    rt.add_participant("a", "Bob")
    rt.add_participant("b", "Alice")
    rt.add_participant("c", "Carol")
    rt.start()
    rt.submit_answer("a", 1)  # Bob correct
    rt.submit_answer("b", 1)  # Alice correct
    rt.submit_answer("c", 0)  # Carol wrong
    rt.reveal()
    board = rt.leaderboard()
    # Bob and Alice tie at 100 → alphabetical; Carol last at 0.
    assert [row["name"] for row in board] == ["Alice", "Bob", "Carol"]
