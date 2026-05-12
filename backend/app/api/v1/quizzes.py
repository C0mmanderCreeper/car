import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import errors
from app.core.database import get_db
from app.core.deps import get_current_user
from app.models.user import User
from app.schemas.quiz import QuizCreate, QuizRead, QuizSummary, QuizUpdate
from app.services import quiz_service
from app.services.quiz_service import QuizError

router = APIRouter()


_CODE_TO_STATUS = {
    errors.QUIZ_NOT_FOUND: status.HTTP_404_NOT_FOUND,
}


def _http(exc: QuizError) -> HTTPException:
    return HTTPException(
        status_code=_CODE_TO_STATUS.get(exc.code, status.HTTP_400_BAD_REQUEST),
        detail=exc.code,
    )


@router.get("", response_model=list[QuizSummary])
async def list_quizzes(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[QuizSummary]:
    quizzes = await quiz_service.list_user_quizzes(db, current_user.id)
    return [QuizSummary.model_validate(q) for q in quizzes]


@router.post("", response_model=QuizRead, status_code=status.HTTP_201_CREATED)
async def create_quiz(
    payload: QuizCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> QuizRead:
    quiz = await quiz_service.create_quiz(db, current_user.id, payload.title)
    return QuizRead.model_validate(quiz)


@router.get("/{quiz_id}", response_model=QuizRead)
async def get_quiz(
    quiz_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> QuizRead:
    try:
        quiz = await quiz_service.get_quiz(db, current_user.id, quiz_id)
    except QuizError as exc:
        raise _http(exc) from exc
    return QuizRead.model_validate(quiz)


@router.put("/{quiz_id}", response_model=QuizRead)
async def update_quiz(
    quiz_id: uuid.UUID,
    payload: QuizUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> QuizRead:
    try:
        quiz = await quiz_service.update_quiz(db, current_user.id, quiz_id, payload.title)
    except QuizError as exc:
        raise _http(exc) from exc
    return QuizRead.model_validate(quiz)


@router.delete("/{quiz_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_quiz(
    quiz_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    try:
        await quiz_service.delete_quiz(db, current_user.id, quiz_id)
    except QuizError as exc:
        raise _http(exc) from exc
