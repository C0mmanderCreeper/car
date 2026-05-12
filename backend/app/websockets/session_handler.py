from fastapi import APIRouter, WebSocket, WebSocketDisconnect

router = APIRouter()


@router.websocket("/ws/session/{session_id}")
async def session_socket(websocket: WebSocket, session_id: str) -> None:
    # TODO:
    # - authenticate the connection (host vs player)
    # - subscribe to Redis pub/sub for this session
    # - relay slide changes, answer submissions, leaderboard updates
    await websocket.accept()
    try:
        while True:
            message = await websocket.receive_json()
            await websocket.send_json({"echo": message, "session_id": session_id})
    except WebSocketDisconnect:
        return
