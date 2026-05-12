from typing import Any, Literal

from pydantic import BaseModel, Field

ComponentType = Literal[
    "text",
    "image",
    "video",
    "audio",
    "single_choice",
    "multiple_choice",
    "free_text",
    "timer",
    "info",
]


class Component(BaseModel):
    id: str
    type: ComponentType
    x: float
    y: float
    w: float
    h: float
    # Type-specific fields land in `extra`.
    model_config = {"extra": "allow"}


class Slide(BaseModel):
    id: str
    background: str = "#ffffff"
    components: list[Component] = Field(default_factory=list)


class SlidesDocument(BaseModel):
    slides: list[Slide] = Field(default_factory=list)


class QuizBase(BaseModel):
    title: str = "Untitled quiz"


class QuizCreate(QuizBase):
    pass


class QuizUpdate(BaseModel):
    title: str | None = None


class QuizRead(QuizBase):
    id: str
    slides: dict[str, Any] = Field(default_factory=dict)
