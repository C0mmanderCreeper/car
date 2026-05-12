from fastapi import APIRouter, HTTPException, status

from app.schemas.quiz import QuizCreate, QuizRead, QuizUpdate

router = APIRouter()


@router.get("", response_model=list[QuizRead])
async def list_quizzes() -> list[QuizRead]:
    # TODO: list quizzes for current user
    raise HTTPException(status.HTTP_501_NOT_IMPLEMENTED)


@router.post("", response_model=QuizRead, status_code=status.HTTP_201_CREATED)
async def create_quiz(payload: QuizCreate) -> QuizRead:
    # TODO: persist a new quiz
    raise HTTPException(status.HTTP_501_NOT_IMPLEMENTED)


@router.get("/{quiz_id}", response_model=QuizRead)
async def get_quiz(quiz_id: str) -> QuizRead:
    # TODO: fetch quiz by id
    raise HTTPException(status.HTTP_501_NOT_IMPLEMENTED)


@router.put("/{quiz_id}", response_model=QuizRead)
async def update_quiz(quiz_id: str, payload: QuizUpdate) -> QuizRead:
    # TODO: update quiz metadata
    raise HTTPException(status.HTTP_501_NOT_IMPLEMENTED)


@router.delete("/{quiz_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_quiz(quiz_id: str) -> None:
    # TODO: delete quiz
    raise HTTPException(status.HTTP_501_NOT_IMPLEMENTED)
