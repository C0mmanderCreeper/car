from fastapi import APIRouter, HTTPException, status

from app.schemas.quiz import SlidesDocument

router = APIRouter()


@router.get("/{quiz_id}/slides", response_model=SlidesDocument)
async def get_slides(quiz_id: str) -> SlidesDocument:
    # TODO: load slides JSON for quiz
    raise HTTPException(status.HTTP_501_NOT_IMPLEMENTED)


@router.put("/{quiz_id}/slides", response_model=SlidesDocument)
async def save_slides(quiz_id: str, payload: SlidesDocument) -> SlidesDocument:
    # TODO: persist the full slides JSON document
    raise HTTPException(status.HTTP_501_NOT_IMPLEMENTED)
