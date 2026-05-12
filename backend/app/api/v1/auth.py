from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import errors
from app.core.database import get_db
from app.core.deps import get_current_user
from app.models.user import User
from app.schemas.auth import (
    LoginRequest,
    RefreshRequest,
    RegisterRequest,
    TokenPair,
    UserResponse,
)
from app.services.auth_service import (
    AuthError,
    login_user,
    refresh_tokens,
    register_user,
)

router = APIRouter()


_CODE_TO_STATUS = {
    errors.AUTH_EMAIL_TAKEN: status.HTTP_409_CONFLICT,
    errors.AUTH_INVALID_CREDENTIALS: status.HTTP_401_UNAUTHORIZED,
    errors.AUTH_INVALID_TOKEN: status.HTTP_401_UNAUTHORIZED,
    errors.AUTH_EXPIRED_TOKEN: status.HTTP_401_UNAUTHORIZED,
    errors.AUTH_USER_NOT_FOUND: status.HTTP_401_UNAUTHORIZED,
}


def _http(exc: AuthError) -> HTTPException:
    return HTTPException(
        status_code=_CODE_TO_STATUS.get(exc.code, status.HTTP_400_BAD_REQUEST),
        detail=exc.code,
    )


@router.post("/register", response_model=TokenPair, status_code=status.HTTP_201_CREATED)
async def register(
    payload: RegisterRequest, db: AsyncSession = Depends(get_db)
) -> TokenPair:
    try:
        _, tokens = await register_user(db, payload.email, payload.password, payload.display_name)
    except AuthError as exc:
        raise _http(exc) from exc
    return tokens


@router.post("/login", response_model=TokenPair)
async def login(payload: LoginRequest, db: AsyncSession = Depends(get_db)) -> TokenPair:
    try:
        _, tokens = await login_user(db, payload.email, payload.password)
    except AuthError as exc:
        raise _http(exc) from exc
    return tokens


@router.post("/refresh", response_model=TokenPair)
async def refresh(payload: RefreshRequest, db: AsyncSession = Depends(get_db)) -> TokenPair:
    try:
        return await refresh_tokens(db, payload.refresh_token)
    except AuthError as exc:
        raise _http(exc) from exc


@router.get("/me", response_model=UserResponse)
async def me(current_user: User = Depends(get_current_user)) -> UserResponse:
    return UserResponse.model_validate(current_user)
