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


async def _create_quiz(client: AsyncClient, token: str, title: str = "Quiz") -> dict:
    response = await client.post(
        "/api/v1/quizzes",
        headers={"Authorization": f"Bearer {token}"},
        json={"title": title},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


SAMPLE_SLIDES = {
    "slides": [
        {
            "id": "slide-1",
            "background": "#ffffff",
            "components": [
                {
                    "id": "comp-1",
                    "type": "text",
                    "x": 40,
                    "y": 24,
                    "w": 380,
                    "h": 60,
                    "content": "Which capital city is at the highest altitude?",
                },
                {
                    "id": "comp-2",
                    "type": "single_choice",
                    "x": 240,
                    "y": 100,
                    "w": 180,
                    "h": 120,
                    "options": ["Bogotá", "Quito", "Nairobi", "Kathmandu"],
                    "correct": 1,
                    "points": 100,
                    "timer": 30,
                },
            ],
        }
    ]
}


async def test_get_slides_requires_authentication(client: AsyncClient) -> None:
    response = await client.get(
        "/api/v1/quizzes/00000000-0000-0000-0000-000000000001/slides"
    )
    assert response.status_code == 401
    assert response.json() == {"detail": "auth.not_authenticated"}


async def test_put_slides_requires_authentication(client: AsyncClient) -> None:
    response = await client.put(
        "/api/v1/quizzes/00000000-0000-0000-0000-000000000001/slides",
        json={"slides": []},
    )
    assert response.status_code == 401
    assert response.json() == {"detail": "auth.not_authenticated"}


async def test_get_slides_on_new_quiz_is_empty(client: AsyncClient) -> None:
    tokens = await _register(client)
    quiz = await _create_quiz(client, tokens["access_token"])

    response = await client.get(
        f"/api/v1/quizzes/{quiz['id']}/slides",
        headers=_auth(tokens["access_token"]),
    )
    assert response.status_code == 200, response.text
    assert response.json() == {"slides": []}


async def test_put_then_get_slides_roundtrip(client: AsyncClient) -> None:
    tokens = await _register(client)
    quiz = await _create_quiz(client, tokens["access_token"])

    put_response = await client.put(
        f"/api/v1/quizzes/{quiz['id']}/slides",
        headers=_auth(tokens["access_token"]),
        json=SAMPLE_SLIDES,
    )
    assert put_response.status_code == 200, put_response.text
    assert put_response.json() == SAMPLE_SLIDES

    get_response = await client.get(
        f"/api/v1/quizzes/{quiz['id']}/slides",
        headers=_auth(tokens["access_token"]),
    )
    assert get_response.status_code == 200, get_response.text
    assert get_response.json() == SAMPLE_SLIDES


async def test_put_slides_replaces_previous_content(client: AsyncClient) -> None:
    tokens = await _register(client)
    quiz = await _create_quiz(client, tokens["access_token"])

    await client.put(
        f"/api/v1/quizzes/{quiz['id']}/slides",
        headers=_auth(tokens["access_token"]),
        json=SAMPLE_SLIDES,
    )

    replacement = {
        "slides": [
            {
                "id": "slide-only",
                "background": "#000000",
                "components": [],
            }
        ]
    }
    await client.put(
        f"/api/v1/quizzes/{quiz['id']}/slides",
        headers=_auth(tokens["access_token"]),
        json=replacement,
    )

    response = await client.get(
        f"/api/v1/quizzes/{quiz['id']}/slides",
        headers=_auth(tokens["access_token"]),
    )
    assert response.json() == replacement


async def test_get_slides_unknown_quiz_returns_not_found(client: AsyncClient) -> None:
    tokens = await _register(client)
    response = await client.get(
        "/api/v1/quizzes/00000000-0000-0000-0000-000000000099/slides",
        headers=_auth(tokens["access_token"]),
    )
    assert response.status_code == 404
    assert response.json() == {"detail": "quiz.not_found"}


async def test_put_slides_unknown_quiz_returns_not_found(client: AsyncClient) -> None:
    tokens = await _register(client)
    response = await client.put(
        "/api/v1/quizzes/00000000-0000-0000-0000-000000000099/slides",
        headers=_auth(tokens["access_token"]),
        json={"slides": []},
    )
    assert response.status_code == 404
    assert response.json() == {"detail": "quiz.not_found"}


async def test_get_other_users_slides_returns_not_found(client: AsyncClient) -> None:
    alice = await _register(client, email="alice@example.com")
    bob = await _register(client, email="bob@example.com")
    quiz = await _create_quiz(client, alice["access_token"], title="Alice")

    response = await client.get(
        f"/api/v1/quizzes/{quiz['id']}/slides",
        headers=_auth(bob["access_token"]),
    )
    assert response.status_code == 404
    assert response.json() == {"detail": "quiz.not_found"}


async def test_put_other_users_slides_returns_not_found(client: AsyncClient) -> None:
    alice = await _register(client, email="alice@example.com")
    bob = await _register(client, email="bob@example.com")
    quiz = await _create_quiz(client, alice["access_token"], title="Alice")

    response = await client.put(
        f"/api/v1/quizzes/{quiz['id']}/slides",
        headers=_auth(bob["access_token"]),
        json=SAMPLE_SLIDES,
    )
    assert response.status_code == 404
    assert response.json() == {"detail": "quiz.not_found"}

    # Alice's slides should be unchanged.
    response = await client.get(
        f"/api/v1/quizzes/{quiz['id']}/slides",
        headers=_auth(alice["access_token"]),
    )
    assert response.json() == {"slides": []}


async def test_put_slides_validates_component_shape(client: AsyncClient) -> None:
    tokens = await _register(client)
    quiz = await _create_quiz(client, tokens["access_token"])

    response = await client.put(
        f"/api/v1/quizzes/{quiz['id']}/slides",
        headers=_auth(tokens["access_token"]),
        json={
            "slides": [
                {
                    "id": "slide-1",
                    "components": [
                        # Missing required position fields (x/y/w/h).
                        {"id": "comp-1", "type": "text"}
                    ],
                }
            ]
        },
    )
    assert response.status_code == 422


async def test_put_slides_rejects_unknown_component_type(client: AsyncClient) -> None:
    tokens = await _register(client)
    quiz = await _create_quiz(client, tokens["access_token"])

    response = await client.put(
        f"/api/v1/quizzes/{quiz['id']}/slides",
        headers=_auth(tokens["access_token"]),
        json={
            "slides": [
                {
                    "id": "slide-1",
                    "components": [
                        {
                            "id": "comp-1",
                            "type": "not_a_real_type",
                            "x": 0,
                            "y": 0,
                            "w": 10,
                            "h": 10,
                        }
                    ],
                }
            ]
        },
    )
    assert response.status_code == 422


async def test_put_slides_preserves_type_specific_fields(client: AsyncClient) -> None:
    """Component-type-specific keys (options/correct/timer/etc.) round-trip."""
    tokens = await _register(client)
    quiz = await _create_quiz(client, tokens["access_token"])

    await client.put(
        f"/api/v1/quizzes/{quiz['id']}/slides",
        headers=_auth(tokens["access_token"]),
        json=SAMPLE_SLIDES,
    )

    response = await client.get(
        f"/api/v1/quizzes/{quiz['id']}/slides",
        headers=_auth(tokens["access_token"]),
    )
    body = response.json()
    choice = body["slides"][0]["components"][1]
    assert choice["options"] == ["Bogotá", "Quito", "Nairobi", "Kathmandu"]
    assert choice["correct"] == 1
    assert choice["points"] == 100
    assert choice["timer"] == 30
