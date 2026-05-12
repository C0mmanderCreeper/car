from httpx import AsyncClient


REGISTER_PAYLOAD = {
    "email": "creator@example.com",
    "password": "correct horse battery",
    "display_name": "Creator",
}


async def _register(client: AsyncClient, **overrides: object) -> dict:
    payload = {**REGISTER_PAYLOAD, **overrides}
    response = await client.post("/api/v1/auth/register", json=payload)
    assert response.status_code == 201, response.text
    return response.json()


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


async def test_list_requires_authentication(client: AsyncClient) -> None:
    response = await client.get("/api/v1/quizzes")
    assert response.status_code == 401
    assert response.json() == {"detail": "auth.not_authenticated"}


async def test_create_returns_quiz_with_id_and_empty_slides(client: AsyncClient) -> None:
    tokens = await _register(client)
    response = await client.post(
        "/api/v1/quizzes",
        headers=_auth(tokens["access_token"]),
        json={"title": "My Quiz"},
    )
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["title"] == "My Quiz"
    assert body["id"]
    assert body["slides"] == {"slides": []}
    assert body["created_at"]
    assert body["updated_at"]


async def test_create_with_default_title(client: AsyncClient) -> None:
    tokens = await _register(client)
    response = await client.post(
        "/api/v1/quizzes",
        headers=_auth(tokens["access_token"]),
        json={},
    )
    assert response.status_code == 201, response.text
    assert response.json()["title"] == "Untitled quiz"


async def test_create_rejects_empty_title(client: AsyncClient) -> None:
    tokens = await _register(client)
    response = await client.post(
        "/api/v1/quizzes",
        headers=_auth(tokens["access_token"]),
        json={"title": ""},
    )
    assert response.status_code == 422


async def test_list_returns_only_callers_quizzes(client: AsyncClient) -> None:
    alice = await _register(client, email="alice@example.com")
    bob = await _register(client, email="bob@example.com")

    await client.post(
        "/api/v1/quizzes",
        headers=_auth(alice["access_token"]),
        json={"title": "Alice's quiz"},
    )
    await client.post(
        "/api/v1/quizzes",
        headers=_auth(bob["access_token"]),
        json={"title": "Bob's quiz"},
    )

    response = await client.get("/api/v1/quizzes", headers=_auth(alice["access_token"]))
    assert response.status_code == 200, response.text
    body = response.json()
    assert [q["title"] for q in body] == ["Alice's quiz"]
    # Summary endpoint should not include the slides blob.
    assert "slides" not in body[0]


async def test_get_unknown_quiz_returns_not_found(client: AsyncClient) -> None:
    tokens = await _register(client)
    response = await client.get(
        "/api/v1/quizzes/00000000-0000-0000-0000-000000000099",
        headers=_auth(tokens["access_token"]),
    )
    assert response.status_code == 404
    assert response.json() == {"detail": "quiz.not_found"}


async def test_get_other_users_quiz_returns_not_found(client: AsyncClient) -> None:
    alice = await _register(client, email="alice@example.com")
    bob = await _register(client, email="bob@example.com")

    created = (
        await client.post(
            "/api/v1/quizzes",
            headers=_auth(alice["access_token"]),
            json={"title": "Alice"},
        )
    ).json()

    response = await client.get(
        f"/api/v1/quizzes/{created['id']}",
        headers=_auth(bob["access_token"]),
    )
    assert response.status_code == 404
    assert response.json() == {"detail": "quiz.not_found"}


async def test_update_quiz_title(client: AsyncClient) -> None:
    tokens = await _register(client)
    created = (
        await client.post(
            "/api/v1/quizzes",
            headers=_auth(tokens["access_token"]),
            json={"title": "Old"},
        )
    ).json()

    response = await client.put(
        f"/api/v1/quizzes/{created['id']}",
        headers=_auth(tokens["access_token"]),
        json={"title": "New"},
    )
    assert response.status_code == 200, response.text
    assert response.json()["title"] == "New"


async def test_update_other_users_quiz_returns_not_found(client: AsyncClient) -> None:
    alice = await _register(client, email="alice@example.com")
    bob = await _register(client, email="bob@example.com")
    created = (
        await client.post(
            "/api/v1/quizzes",
            headers=_auth(alice["access_token"]),
            json={"title": "Alice"},
        )
    ).json()

    response = await client.put(
        f"/api/v1/quizzes/{created['id']}",
        headers=_auth(bob["access_token"]),
        json={"title": "Hijacked"},
    )
    assert response.status_code == 404


async def test_delete_quiz_removes_it_from_list(client: AsyncClient) -> None:
    tokens = await _register(client)
    created = (
        await client.post(
            "/api/v1/quizzes",
            headers=_auth(tokens["access_token"]),
            json={"title": "Throwaway"},
        )
    ).json()

    response = await client.delete(
        f"/api/v1/quizzes/{created['id']}",
        headers=_auth(tokens["access_token"]),
    )
    assert response.status_code == 204

    response = await client.get("/api/v1/quizzes", headers=_auth(tokens["access_token"]))
    assert response.json() == []


async def test_delete_other_users_quiz_returns_not_found(client: AsyncClient) -> None:
    alice = await _register(client, email="alice@example.com")
    bob = await _register(client, email="bob@example.com")
    created = (
        await client.post(
            "/api/v1/quizzes",
            headers=_auth(alice["access_token"]),
            json={"title": "Alice"},
        )
    ).json()

    response = await client.delete(
        f"/api/v1/quizzes/{created['id']}",
        headers=_auth(bob["access_token"]),
    )
    assert response.status_code == 404

    # Quiz should still exist for Alice.
    response = await client.get(
        f"/api/v1/quizzes/{created['id']}",
        headers=_auth(alice["access_token"]),
    )
    assert response.status_code == 200


async def test_get_invalid_uuid_returns_422(client: AsyncClient) -> None:
    tokens = await _register(client)
    response = await client.get(
        "/api/v1/quizzes/not-a-uuid",
        headers=_auth(tokens["access_token"]),
    )
    assert response.status_code == 422
