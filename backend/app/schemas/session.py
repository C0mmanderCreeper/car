import uuid

from pydantic import BaseModel, ConfigDict


class SessionCreate(BaseModel):
    quiz_id: uuid.UUID


class SessionRead(BaseModel):
    """Returned to the host after starting a session."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    quiz_id: uuid.UUID
    code: str
    status: str


class SessionJoin(BaseModel):
    """Returned to an anonymous player resolving a join code.

    Carries just enough to open the WebSocket — no host identity or quiz
    internals are leaked.
    """

    model_config = ConfigDict(from_attributes=True)

    session_id: uuid.UUID
    code: str
    status: str
