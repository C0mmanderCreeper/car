from httpx import AsyncClient


REGISTER_PAYLOAD = {
    "email": "alice@example.com",
    "password": "correct horse battery",
    "display_name": "Alice",
}


async def _register(client: AsyncClient, **overrides: object) -> dict:
    payload = {**REGISTER_PAYLOAD, **overrides}
    response = await client.post("/api/v1/auth/register", json=payload)
    assert response.status_code == 201, response.text
    return response.json()


async def test_register_returns_token_pair(client: AsyncClient) -> None:
    body = await _register(client)
    assert set(body) == {"access_token", "refresh_token", "token_type"}
    assert body["token_type"] == "bearer"
    assert body["access_token"] and body["refresh_token"]


async def test_register_duplicate_email_returns_email_taken_code(client: AsyncClient) -> None:
    await _register(client)
    response = await client.post("/api/v1/auth/register", json=REGISTER_PAYLOAD)
    assert response.status_code == 409
    assert response.json() == {"detail": "auth.email_taken"}


async def test_register_email_is_normalized_to_lowercase(client: AsyncClient) -> None:
    await _register(client, email="Mixed@Example.com")
    # Logging in with a different case should still work.
    response = await client.post(
        "/api/v1/auth/login",
        json={"email": "MIXED@example.com", "password": REGISTER_PAYLOAD["password"]},
    )
    assert response.status_code == 200, response.text


async def test_register_short_password_is_rejected(client: AsyncClient) -> None:
    response = await client.post(
        "/api/v1/auth/register",
        json={**REGISTER_PAYLOAD, "password": "short"},
    )
    assert response.status_code == 422


async def test_login_with_correct_credentials_returns_tokens(client: AsyncClient) -> None:
    await _register(client)
    response = await client.post(
        "/api/v1/auth/login",
        json={"email": REGISTER_PAYLOAD["email"], "password": REGISTER_PAYLOAD["password"]},
    )
    assert response.status_code == 200, response.text
    assert response.json()["access_token"]


async def test_login_with_wrong_password_returns_invalid_credentials(client: AsyncClient) -> None:
    await _register(client)
    response = await client.post(
        "/api/v1/auth/login",
        json={"email": REGISTER_PAYLOAD["email"], "password": "wrong-password"},
    )
    assert response.status_code == 401
    assert response.json() == {"detail": "auth.invalid_credentials"}


async def test_login_with_unknown_email_returns_invalid_credentials(client: AsyncClient) -> None:
    response = await client.post(
        "/api/v1/auth/login",
        json={"email": "nobody@example.com", "password": "irrelevant-pass"},
    )
    assert response.status_code == 401
    assert response.json() == {"detail": "auth.invalid_credentials"}


async def test_refresh_issues_a_new_token_pair(client: AsyncClient) -> None:
    tokens = await _register(client)
    response = await client.post(
        "/api/v1/auth/refresh", json={"refresh_token": tokens["refresh_token"]}
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["access_token"]
    assert body["refresh_token"]


async def test_refresh_rejects_access_token(client: AsyncClient) -> None:
    tokens = await _register(client)
    response = await client.post(
        "/api/v1/auth/refresh", json={"refresh_token": tokens["access_token"]}
    )
    assert response.status_code == 401
    assert response.json() == {"detail": "auth.invalid_token"}


async def test_refresh_rejects_garbage_token(client: AsyncClient) -> None:
    response = await client.post(
        "/api/v1/auth/refresh", json={"refresh_token": "not-a-jwt"}
    )
    assert response.status_code == 401
    assert response.json() == {"detail": "auth.invalid_token"}


async def test_me_requires_authorization_header(client: AsyncClient) -> None:
    response = await client.get("/api/v1/auth/me")
    assert response.status_code == 401
    assert response.json() == {"detail": "auth.not_authenticated"}


async def test_me_returns_current_user_for_valid_access_token(client: AsyncClient) -> None:
    tokens = await _register(client)
    response = await client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {tokens['access_token']}"},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["email"] == REGISTER_PAYLOAD["email"]
    assert body["display_name"] == REGISTER_PAYLOAD["display_name"]
    assert body["id"]


async def test_me_rejects_refresh_token_used_as_access(client: AsyncClient) -> None:
    tokens = await _register(client)
    response = await client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {tokens['refresh_token']}"},
    )
    assert response.status_code == 401
    assert response.json() == {"detail": "auth.invalid_token"}


async def test_me_rejects_malformed_token(client: AsyncClient) -> None:
    response = await client.get(
        "/api/v1/auth/me", headers={"Authorization": "Bearer garbage"}
    )
    assert response.status_code == 401
    assert response.json() == {"detail": "auth.invalid_token"}
