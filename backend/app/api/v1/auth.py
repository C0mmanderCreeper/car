from fastapi import APIRouter, HTTPException, status

from app.schemas.auth import (
    LoginRequest,
    RefreshRequest,
    RegisterRequest,
    TokenPair,
)

router = APIRouter()


@router.post("/register", response_model=TokenPair, status_code=status.HTTP_201_CREATED)
async def register(payload: RegisterRequest) -> TokenPair:
    # TODO: hash password, persist user, issue tokens
    raise HTTPException(status.HTTP_501_NOT_IMPLEMENTED, "register not implemented")


@router.post("/login", response_model=TokenPair)
async def login(payload: LoginRequest) -> TokenPair:
    # TODO: verify credentials, issue tokens
    raise HTTPException(status.HTTP_501_NOT_IMPLEMENTED, "login not implemented")


@router.post("/refresh", response_model=TokenPair)
async def refresh(payload: RefreshRequest) -> TokenPair:
    # TODO: validate refresh token, issue new pair
    raise HTTPException(status.HTTP_501_NOT_IMPLEMENTED, "refresh not implemented")
