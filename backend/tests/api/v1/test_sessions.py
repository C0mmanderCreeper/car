from httpx import AsyncClient

REGISTER_PAYLOAD = {
    "email": "host@example.com",
    "password": "correct horse battery",
    "display_name": "Host",
}

SAMPLE_SLIDES = {
    "slides": [
        {
            "id": "slide-1",
            "background": "#ffffff",
            "components": [
                {"id": "c1", "type": "text", "x": 0, "y": 0, "w": 100, "h": 40, "content": "Q?"},
                {
                    "id": "c2",
                    "type": "single_choice",
                    "x": 0,
                    "y": 50,
                    "w": 200,
                    "h": 120,
                    "options": ["A", "B"],
                    "correct": 1,
                    "points": 100,
                },
            ],
        }
    ]
}


async def _register(client: AsyncClient, **overrides: object) -> dict:
    payload = {**REGISTER_PAYLOAD, **overrides}
    response = await client.post("/api/v1/auth/register", json=payload)
    assert response.status_code == 201, response.text
    return response.json()


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


async def _create_quiz_with_slides(client: AsyncClient, token: str) -> str:
    quiz = (
        await client.post("/api/v1/quizzes", headers=_auth(token), json={"title": "Quiz"})
    ).json()
    resp = await client.put(
        f"/api/v1/quizzes/{quiz['id']}/slides", headers=_auth(token), json=SAMPLE_SLIDES
    )
    assert resp.status_code == 200, resp.text
    return quiz["id"]


async def test_start_session_requires_authentication(client: AsyncClient) -> None:
    response = await client.post("/api/v1/sessions", json={"quiz_id": "x"})
    assert response.status_code in (401, 422)


async def test_start_session_returns_code_and_lobby_status(client: AsyncClient) -> None:
    tokens = await _register(client)
    quiz_id = await _create_quiz_with_slides(client, tokens["access_token"])

    response = await client.post(
        "/api/v1/sessions",
        headers=_auth(tokens["access_token"]),
        json={"quiz_id": quiz_id},
    )
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["quiz_id"] == quiz_id
    assert body["status"] == "lobby"
    assert body["code"]
    assert len(body["code"]) == 6


async def test_start_session_unknown_quiz_returns_not_found(client: AsyncClient) -> None:
    tokens = await _register(client)
    response = await client.post(
        "/api/v1/sessions",
        headers=_auth(tokens["access_token"]),
        json={"quiz_id": "00000000-0000-0000-0000-000000000099"},
    )
    assert response.status_code == 404
    assert response.json() == {"detail": "session.quiz_not_found"}


async def test_start_session_other_users_quiz_returns_not_found(client: AsyncClient) -> None:
    alice = await _register(client, email="alice@example.com")
    bob = await _register(client, email="bob@example.com")
    quiz_id = await _create_quiz_with_slides(client, alice["access_token"])

    response = await client.post(
        "/api/v1/sessions",
        headers=_auth(bob["access_token"]),
        json={"quiz_id": quiz_id},
    )
    assert response.status_code == 404
    assert response.json() == {"detail": "session.quiz_not_found"}


async def test_start_session_empty_quiz_rejected(client: AsyncClient) -> None:
    tokens = await _register(client)
    quiz = (
        await client.post(
            "/api/v1/quizzes", headers=_auth(tokens["access_token"]), json={"title": "Empty"}
        )
    ).json()

    response = await client.post(
        "/api/v1/sessions",
        headers=_auth(tokens["access_token"]),
        json={"quiz_id": quiz["id"]},
    )
    assert response.status_code == 400
    assert response.json() == {"detail": "session.empty_quiz"}


async def test_join_by_code_returns_session(client: AsyncClient) -> None:
    tokens = await _register(client)
    quiz_id = await _create_quiz_with_slides(client, tokens["access_token"])
    created = (
        await client.post(
            "/api/v1/sessions",
            headers=_auth(tokens["access_token"]),
            json={"quiz_id": quiz_id},
        )
    ).json()

    # Joining is public — no auth header.
    response = await client.get(f"/api/v1/sessions/{created['code']}")
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["session_id"] == created["id"]
    assert body["code"] == created["code"]
    assert body["status"] == "lobby"


async def test_join_unknown_code_returns_not_found(client: AsyncClient) -> None:
    response = await client.get("/api/v1/sessions/ZZZZZZ")
    assert response.status_code == 404
    assert response.json() == {"detail": "session.not_found"}


async def test_join_code_is_case_insensitive(client: AsyncClient) -> None:
    tokens = await _register(client)
    quiz_id = await _create_quiz_with_slides(client, tokens["access_token"])
    created = (
        await client.post(
            "/api/v1/sessions",
            headers=_auth(tokens["access_token"]),
            json={"quiz_id": quiz_id},
        )
    ).json()

    response = await client.get(f"/api/v1/sessions/{created['code'].lower()}")
    assert response.status_code == 200, response.text
