"""Shared FastAPI dependencies."""
import uuid

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import ExpiredSignatureError, JWTError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import errors
from app.core.database import get_db
from app.core.security import decode_token
from app.models.user import User

# auto_error=False lets us raise our own HTTPException with a stable error
# code instead of FastAPI's default "Not authenticated" string.
bearer_scheme = HTTPBearer(auto_error=False)


def _unauth(code: str) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=code,
        headers={"WWW-Authenticate": "Bearer"},
    )


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
) -> User:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise _unauth(errors.AUTH_NOT_AUTHENTICATED)

    try:
        payload = decode_token(credentials.credentials)
    except ExpiredSignatureError as exc:
        raise _unauth(errors.AUTH_EXPIRED_TOKEN) from exc
    except JWTError as exc:
        raise _unauth(errors.AUTH_INVALID_TOKEN) from exc

    if payload.get("type") != "access":
        raise _unauth(errors.AUTH_INVALID_TOKEN)

    subject = payload.get("sub")
    if not isinstance(subject, str):
        raise _unauth(errors.AUTH_INVALID_TOKEN)

    try:
        user_id = uuid.UUID(subject)
    except ValueError as exc:
        raise _unauth(errors.AUTH_INVALID_TOKEN) from exc

    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if user is None:
        raise _unauth(errors.AUTH_USER_NOT_FOUND)
    return user
