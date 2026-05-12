from fastapi import APIRouter, HTTPException, status

from app.schemas.session import SessionCreate, SessionJoin, SessionRead

router = APIRouter()


@router.post("", response_model=SessionRead, status_code=status.HTTP_201_CREATED)
async def start_session(payload: SessionCreate) -> SessionRead:
    # TODO: create a live session for the given quiz, return short code
    raise HTTPException(status.HTTP_501_NOT_IMPLEMENTED)


@router.get("/{code}", response_model=SessionJoin)
async def join_by_code(code: str) -> SessionJoin:
    # TODO: look up active session by short code
    raise HTTPException(status.HTTP_501_NOT_IMPLEMENTED)
