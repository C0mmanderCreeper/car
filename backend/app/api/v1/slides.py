import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import errors
from app.core.database import get_db
from app.core.deps import get_current_user
from app.models.user import User
from app.schemas.quiz import SlidesDocument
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


@router.get("/{quiz_id}/slides", response_model=SlidesDocument)
async def get_slides(
    quiz_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> SlidesDocument:
    try:
        slides = await quiz_service.get_slides(db, current_user.id, quiz_id)
    except QuizError as exc:
        raise _http(exc) from exc
    return SlidesDocument.model_validate(slides)


@router.put("/{quiz_id}/slides", response_model=SlidesDocument)
async def save_slides(
    quiz_id: uuid.UUID,
    payload: SlidesDocument,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> SlidesDocument:
    try:
        saved = await quiz_service.save_slides(
            db, current_user.id, quiz_id, payload.model_dump()
        )
    except QuizError as exc:
        raise _http(exc) from exc
    return SlidesDocument.model_validate(saved)
