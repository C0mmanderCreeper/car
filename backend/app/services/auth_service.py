"""Authentication service: register/login/refresh.

Routers should depend on these functions and convert raised
``AuthError``s into ``HTTPException``s with stable error codes. Keeping
HTTP concerns out of the service makes it reusable from non-HTTP contexts
(e.g. websocket auth, CLI seeding).
"""
import uuid

from jose import ExpiredSignatureError, JWTError
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import errors
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    verify_password,
)
from app.models.user import User
from app.schemas.auth import TokenPair


class AuthError(Exception):
    """Auth failure with a stable error code (see app.core.errors)."""

    def __init__(self, code: str) -> None:
        super().__init__(code)
        self.code = code


def _issue_pair(user: User) -> TokenPair:
    subject = str(user.id)
    return TokenPair(
        access_token=create_access_token(subject),
        refresh_token=create_refresh_token(subject),
    )


async def register_user(
    db: AsyncSession, email: str, password: str, display_name: str | None
) -> tuple[User, TokenPair]:
    user = User(
        email=email.lower(),
        password_hash=hash_password(password),
        display_name=display_name,
    )
    db.add(user)
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise AuthError(errors.AUTH_EMAIL_TAKEN) from exc
    await db.refresh(user)
    return user, _issue_pair(user)


async def login_user(db: AsyncSession, email: str, password: str) -> tuple[User, TokenPair]:
    result = await db.execute(select(User).where(User.email == email.lower()))
    user = result.scalar_one_or_none()
    if user is None or not verify_password(password, user.password_hash):
        raise AuthError(errors.AUTH_INVALID_CREDENTIALS)
    return user, _issue_pair(user)


async def refresh_tokens(db: AsyncSession, refresh_token: str) -> TokenPair:
    try:
        payload = decode_token(refresh_token)
    except ExpiredSignatureError as exc:
        raise AuthError(errors.AUTH_EXPIRED_TOKEN) from exc
    except JWTError as exc:
        raise AuthError(errors.AUTH_INVALID_TOKEN) from exc

    if payload.get("type") != "refresh":
        raise AuthError(errors.AUTH_INVALID_TOKEN)

    subject = payload.get("sub")
    if not isinstance(subject, str):
        raise AuthError(errors.AUTH_INVALID_TOKEN)
    try:
        user_id = uuid.UUID(subject)
    except ValueError as exc:
        raise AuthError(errors.AUTH_INVALID_TOKEN) from exc

    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if user is None:
        raise AuthError(errors.AUTH_USER_NOT_FOUND)
    return _issue_pair(user)
