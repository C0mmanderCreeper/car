from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import errors
from app.core.database import get_db
from app.core.deps import get_current_user
from app.models.user import User
from app.schemas.session import SessionCreate, SessionJoin, SessionRead
from app.services import session_service
from app.services.session_service import SessionError

router = APIRouter()


_CODE_TO_STATUS = {
    errors.SESSION_NOT_FOUND: status.HTTP_404_NOT_FOUND,
    errors.SESSION_QUIZ_NOT_FOUND: status.HTTP_404_NOT_FOUND,
    errors.SESSION_ENDED: status.HTTP_410_GONE,
    errors.SESSION_EMPTY_QUIZ: status.HTTP_400_BAD_REQUEST,
}


def _http(exc: SessionError) -> HTTPException:
    return HTTPException(
        status_code=_CODE_TO_STATUS.get(exc.code, status.HTTP_400_BAD_REQUEST),
        detail=exc.code,
    )


@router.post("", response_model=SessionRead, status_code=status.HTTP_201_CREATED)
async def start_session(
    payload: SessionCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> SessionRead:
    try:
        session = await session_service.create_session(db, current_user.id, payload.quiz_id)
    except SessionError as exc:
        raise _http(exc) from exc
    return SessionRead.model_validate(session)


@router.get("/{code}", response_model=SessionJoin)
async def join_by_code(
    code: str,
    db: AsyncSession = Depends(get_db),
) -> SessionJoin:
    try:
        session = await session_service.get_session_by_code(db, code)
    except SessionError as exc:
        raise _http(exc) from exc
    return SessionJoin(session_id=session.id, code=session.code, status=session.status)
