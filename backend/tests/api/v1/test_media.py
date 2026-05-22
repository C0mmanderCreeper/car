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


async def _upload(
    client: AsyncClient,
    token: str,
    *,
    name: str = "pic.png",
    content_type: str = "image/png",
    data: bytes = b"\x89PNG fake bytes",
    folder_id: str | None = None,
) -> dict:
    files = {"file": (name, data, content_type)}
    form = {"folder_id": folder_id} if folder_id is not None else {}
    response = await client.post(
        "/api/v1/media/upload", headers=_auth(token), files=files, data=form
    )
    assert response.status_code == 201, response.text
    return response.json()


# ─── Auth ─────────────────────────────────────────────────────────────────


async def test_list_requires_authentication(client: AsyncClient) -> None:
    response = await client.get("/api/v1/media")
    assert response.status_code == 401
    assert response.json() == {"detail": "auth.not_authenticated"}


async def test_folders_list_requires_authentication(client: AsyncClient) -> None:
    response = await client.get("/api/v1/media/folders")
    assert response.status_code == 401


# ─── Folders ──────────────────────────────────────────────────────────────


async def test_create_and_list_folders(client: AsyncClient) -> None:
    tokens = await _register(client)
    token = tokens["access_token"]

    root = (
        await client.post(
            "/api/v1/media/folders", headers=_auth(token), json={"name": "Animals"}
        )
    ).json()
    assert root["name"] == "Animals"
    assert root["parent_id"] is None

    child = (
        await client.post(
            "/api/v1/media/folders",
            headers=_auth(token),
            json={"name": "Cats", "parent_id": root["id"]},
        )
    ).json()
    assert child["parent_id"] == root["id"]

    listing = (await client.get("/api/v1/media/folders", headers=_auth(token))).json()
    assert {f["name"] for f in listing} == {"Animals", "Cats"}


async def test_create_folder_in_unknown_parent_is_not_found(client: AsyncClient) -> None:
    tokens = await _register(client)
    response = await client.post(
        "/api/v1/media/folders",
        headers=_auth(tokens["access_token"]),
        json={"name": "X", "parent_id": "00000000-0000-0000-0000-000000000099"},
    )
    assert response.status_code == 404
    assert response.json() == {"detail": "media.folder_not_found"}


async def test_rename_folder(client: AsyncClient) -> None:
    tokens = await _register(client)
    token = tokens["access_token"]
    folder = (
        await client.post(
            "/api/v1/media/folders", headers=_auth(token), json={"name": "Old"}
        )
    ).json()
    response = await client.patch(
        f"/api/v1/media/folders/{folder['id']}",
        headers=_auth(token),
        json={"name": "New"},
    )
    assert response.status_code == 200, response.text
    assert response.json()["name"] == "New"
    # parent_id omitted from the body => folder stays at root.
    assert response.json()["parent_id"] is None


async def test_move_folder_to_self_is_rejected(client: AsyncClient) -> None:
    tokens = await _register(client)
    token = tokens["access_token"]
    folder = (
        await client.post(
            "/api/v1/media/folders", headers=_auth(token), json={"name": "A"}
        )
    ).json()
    response = await client.patch(
        f"/api/v1/media/folders/{folder['id']}",
        headers=_auth(token),
        json={"parent_id": folder["id"]},
    )
    assert response.status_code == 400
    assert response.json() == {"detail": "media.folder_cycle"}


async def test_move_folder_under_own_descendant_is_rejected(client: AsyncClient) -> None:
    tokens = await _register(client)
    token = tokens["access_token"]
    parent = (
        await client.post(
            "/api/v1/media/folders", headers=_auth(token), json={"name": "Parent"}
        )
    ).json()
    child = (
        await client.post(
            "/api/v1/media/folders",
            headers=_auth(token),
            json={"name": "Child", "parent_id": parent["id"]},
        )
    ).json()
    response = await client.patch(
        f"/api/v1/media/folders/{parent['id']}",
        headers=_auth(token),
        json={"parent_id": child["id"]},
    )
    assert response.status_code == 400
    assert response.json() == {"detail": "media.folder_cycle"}


async def test_delete_folder_cascades_to_subtree_and_assets(client: AsyncClient) -> None:
    tokens = await _register(client)
    token = tokens["access_token"]
    parent = (
        await client.post(
            "/api/v1/media/folders", headers=_auth(token), json={"name": "Parent"}
        )
    ).json()
    child = (
        await client.post(
            "/api/v1/media/folders",
            headers=_auth(token),
            json={"name": "Child", "parent_id": parent["id"]},
        )
    ).json()
    asset = await _upload(client, token, folder_id=child["id"])

    response = await client.delete(
        f"/api/v1/media/folders/{parent['id']}", headers=_auth(token)
    )
    assert response.status_code == 204

    folders = (await client.get("/api/v1/media/folders", headers=_auth(token))).json()
    assert folders == []
    # Asset went with the folder.
    raw = await client.get(f"/api/v1/media/{asset['id']}/raw")
    assert raw.status_code == 404


async def test_folder_isolation_between_users(client: AsyncClient) -> None:
    alice = await _register(client, email="alice@example.com")
    bob = await _register(client, email="bob@example.com")
    folder = (
        await client.post(
            "/api/v1/media/folders",
            headers=_auth(alice["access_token"]),
            json={"name": "Alice"},
        )
    ).json()

    # Bob can't see, rename, or delete Alice's folder.
    assert (
        await client.get("/api/v1/media/folders", headers=_auth(bob["access_token"]))
    ).json() == []
    assert (
        await client.patch(
            f"/api/v1/media/folders/{folder['id']}",
            headers=_auth(bob["access_token"]),
            json={"name": "Hijack"},
        )
    ).status_code == 404
    assert (
        await client.delete(
            f"/api/v1/media/folders/{folder['id']}", headers=_auth(bob["access_token"])
        )
    ).status_code == 404


# ─── Assets ───────────────────────────────────────────────────────────────


async def test_upload_returns_asset_with_url_and_kind(client: AsyncClient) -> None:
    tokens = await _register(client)
    asset = await _upload(client, tokens["access_token"], content_type="image/png")
    assert asset["kind"] == "image"
    assert asset["filename"] == "pic.png"
    assert asset["size_bytes"] > 0
    assert asset["url"].endswith(f"/api/v1/media/{asset['id']}/raw")


async def test_upload_infers_kind_for_video_and_audio(client: AsyncClient) -> None:
    tokens = await _register(client)
    token = tokens["access_token"]
    video = await _upload(client, token, name="clip.mp4", content_type="video/mp4")
    audio = await _upload(client, token, name="song.mp3", content_type="audio/mpeg")
    assert video["kind"] == "video"
    assert audio["kind"] == "audio"


async def test_upload_rejects_unsupported_type(client: AsyncClient) -> None:
    tokens = await _register(client)
    response = await client.post(
        "/api/v1/media/upload",
        headers=_auth(tokens["access_token"]),
        files={"file": ("notes.txt", b"hello", "text/plain")},
    )
    assert response.status_code == 415
    assert response.json() == {"detail": "media.unsupported_type"}


async def test_upload_rejects_empty_file(client: AsyncClient) -> None:
    tokens = await _register(client)
    response = await client.post(
        "/api/v1/media/upload",
        headers=_auth(tokens["access_token"]),
        files={"file": ("empty.png", b"", "image/png")},
    )
    assert response.status_code == 400
    assert response.json() == {"detail": "media.empty_file"}


async def test_raw_serves_uploaded_bytes_without_auth(client: AsyncClient) -> None:
    tokens = await _register(client)
    data = b"\x89PNG some image payload"
    asset = await _upload(client, tokens["access_token"], data=data)

    # No Authorization header — players are anonymous.
    raw = await client.get(f"/api/v1/media/{asset['id']}/raw")
    assert raw.status_code == 200
    assert raw.content == data
    assert raw.headers["content-type"].startswith("image/png")


async def test_raw_unknown_asset_is_not_found(client: AsyncClient) -> None:
    response = await client.get(
        "/api/v1/media/00000000-0000-0000-0000-000000000099/raw"
    )
    assert response.status_code == 404
    assert response.json() == {"detail": "media.asset_not_found"}


async def test_list_filters_by_folder_and_unfiled(client: AsyncClient) -> None:
    tokens = await _register(client)
    token = tokens["access_token"]
    folder = (
        await client.post(
            "/api/v1/media/folders", headers=_auth(token), json={"name": "F"}
        )
    ).json()
    in_folder = await _upload(client, token, name="a.png", folder_id=folder["id"])
    at_root = await _upload(client, token, name="b.png")

    by_folder = (
        await client.get(
            f"/api/v1/media?folder_id={folder['id']}", headers=_auth(token)
        )
    ).json()
    assert [a["id"] for a in by_folder] == [in_folder["id"]]

    unfiled = (
        await client.get("/api/v1/media?unfiled=true", headers=_auth(token))
    ).json()
    assert [a["id"] for a in unfiled] == [at_root["id"]]

    everything = (await client.get("/api/v1/media", headers=_auth(token))).json()
    assert {a["id"] for a in everything} == {in_folder["id"], at_root["id"]}


async def test_move_and_rename_asset(client: AsyncClient) -> None:
    tokens = await _register(client)
    token = tokens["access_token"]
    folder = (
        await client.post(
            "/api/v1/media/folders", headers=_auth(token), json={"name": "F"}
        )
    ).json()
    asset = await _upload(client, token)

    response = await client.patch(
        f"/api/v1/media/{asset['id']}",
        headers=_auth(token),
        json={"filename": "renamed.png", "folder_id": folder["id"]},
    )
    assert response.status_code == 200, response.text
    assert response.json()["filename"] == "renamed.png"
    assert response.json()["folder_id"] == folder["id"]


async def test_delete_asset_removes_it(client: AsyncClient) -> None:
    tokens = await _register(client)
    token = tokens["access_token"]
    asset = await _upload(client, token)

    response = await client.delete(
        f"/api/v1/media/{asset['id']}", headers=_auth(token)
    )
    assert response.status_code == 204

    assert (await client.get(f"/api/v1/media/{asset['id']}/raw")).status_code == 404
    assert (await client.get("/api/v1/media", headers=_auth(token))).json() == []


async def test_asset_isolation_between_users(client: AsyncClient) -> None:
    alice = await _register(client, email="alice@example.com")
    bob = await _register(client, email="bob@example.com")
    asset = await _upload(client, alice["access_token"])

    assert (
        await client.get("/api/v1/media", headers=_auth(bob["access_token"]))
    ).json() == []
    assert (
        await client.delete(
            f"/api/v1/media/{asset['id']}", headers=_auth(bob["access_token"])
        )
    ).status_code == 404
