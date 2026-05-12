# Development

## Running locally

```bash
cp .env.example .env
docker compose -f docker-compose.yml -f docker-compose.dev.yml up
```

The dev compose file mounts your local source into the containers and enables hot reload for both backend (uvicorn `--reload`) and frontend (`next dev`).

## Backend

```bash
cd backend
pip install -e .
alembic upgrade head
uvicorn app.main:app --reload
```

## Frontend

```bash
cd frontend
npm install
npm run dev
```

## Migrations

```bash
cd backend
alembic revision --autogenerate -m "describe change"
alembic upgrade head
```

---

## Testing

> Every new feature ships with tests. Every bug fix ships with a regression test that fails before the fix and passes after. See [CLAUDE.md → Testing](../CLAUDE.md#testing) for the full policy.

### Backend tests

Stack: `pytest` + `pytest-asyncio` (auto mode) + `httpx.AsyncClient` against the FastAPI app.

**Run them:**

```bash
# inside the running backend container
docker compose exec backend pytest

# or locally, against your venv
cd backend
pip install -e ".[dev]"
pytest
```

**Common invocations:**

```bash
pytest tests/api/v1/test_auth.py          # single file
pytest -k "register"                      # name filter
pytest --cov                              # with coverage (80% gate from pyproject.toml)
pytest -x -vv                             # stop on first failure, verbose
```

**Layout** — `backend/tests/` mirrors `backend/app/`:

```
backend/tests/
├── conftest.py              # shared fixtures (client, db, auth)
├── api/v1/
│   ├── test_auth.py
│   └── test_quizzes.py
└── services/
    └── test_quiz_service.py
```

**Writing a test** — endpoints use the `client` fixture from [conftest.py](../backend/tests/conftest.py):

```python
async def test_register_creates_user(client):
    response = await client.post(
        "/api/v1/auth/register",
        json={"email": "a@b.com", "password": "hunter2hunter2"},
    )
    assert response.status_code == 201
    assert "access_token" in response.json()
```

Service-layer tests skip the HTTP layer — call the service function directly and assert on its return value or DB state.

**Database** — tests run against a dedicated test Postgres (TODO: wire up via `conftest.py`). Truncate between tests rather than mocking — the policy is no DB mocks (see [CLAUDE.md → Localization](../CLAUDE.md#testing) rationale).

### Frontend tests

Two tools, different jobs:

| Tool | What it tests | Where it lives |
|---|---|---|
| **Vitest + React Testing Library** | Component logic, props, user interaction | colocated: `Canvas.tsx` ↔ `Canvas.test.tsx` |
| **Playwright** | End-to-end user flows in a real browser | `frontend/e2e/*.spec.ts` |

**Run them:**

```bash
cd frontend
npm test                    # vitest, one-shot
npm run test:watch          # vitest, watch mode
npm run test:e2e            # playwright (requires the app to be running on :3000)
```

**Writing a component test** — render, query, assert:

```tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Toolbar } from "./Toolbar";

describe("Toolbar", () => {
  it("fires onSave when the save button is clicked", async () => {
    const onSave = vi.fn();
    render(<Toolbar quizId="q1" onSave={onSave} />);
    await userEvent.click(screen.getByRole("button", { name: /save/i }));
    expect(onSave).toHaveBeenCalledOnce();
  });
});
```

**Mocking the backend** — use the MSW handlers in [src/test/msw/handlers.ts](../frontend/src/test/msw/handlers.ts). The MSW server is started/stopped automatically by [vitest.setup.ts](../frontend/vitest.setup.ts), and unhandled requests fail the test. To override a response in a single test:

```ts
import { http, HttpResponse } from "msw";
import { server } from "@/test/msw/server";

server.use(
  http.post("http://localhost:8000/api/v1/auth/login", () =>
    HttpResponse.json({ detail: "auth.invalid_credentials" }, { status: 401 }),
  ),
);
```

**Writing an E2E test** — Playwright drives a real browser at `http://localhost:3000`:

```ts
import { expect, test } from "@playwright/test";

test("user can log in", async ({ page }) => {
  await page.goto("/login");
  await page.getByPlaceholder("Email").fill("a@b.com");
  await page.getByPlaceholder("Password").fill("hunter2hunter2");
  await page.getByRole("button", { name: /log in/i }).click();
  await expect(page).toHaveURL("/dashboard");
});
```

First-time setup needs browser binaries:

```bash
cd frontend
npx playwright install --with-deps chromium
```

---

## Localization (i18n)

All user-facing strings are translated. Hardcoded English in JSX, error messages, or emails is a review blocker. Full policy in [CLAUDE.md → Localization](../CLAUDE.md#localization-i18n).

### Adding a string

1. Pick a stable key namespaced by feature: `auth.login.title`, `dashboard.empty`, `editor.component.text`.
2. Add it to [frontend/messages/en.json](../frontend/messages/en.json). English is the source of truth — every other locale falls back to `en` for missing keys.
3. Use it from a component.

**Server component** (default — App Router pages and layouts):

```tsx
import { getTranslations } from "next-intl/server";

export default async function LoginPage() {
  const t = await getTranslations("auth.login");
  return <h1>{t("title")}</h1>;
}
```

**Client component** (anything with `"use client"`):

```tsx
"use client";
import { useTranslations } from "next-intl";

export function SaveButton() {
  const t = useTranslations("editor.toolbar");
  return <button>{t("save")}</button>;
}
```

### Pluralization and interpolation

ICU MessageFormat — handle pluralization in the message, not the component:

```json
{
  "leaderboard": {
    "score": "{count, plural, one {# point} other {# points}}",
    "welcome": "Welcome back, {name}!"
  }
}
```

```tsx
const t = useTranslations("leaderboard");
t("score", { count: 1 });        // "1 point"
t("score", { count: 7 });        // "7 points"
t("welcome", { name: "Sierp" }); // "Welcome back, Sierp!"
```

### Dates, numbers, relative times

Use the formatter, not `toLocaleString`:

```tsx
import { useFormatter } from "next-intl";

const format = useFormatter();
format.dateTime(quiz.createdAt, { dateStyle: "medium" });
format.number(score, { style: "decimal" });
format.relativeTime(lastSeen, new Date());
```

### Adding a new locale

1. Copy [messages/en.json](../frontend/messages/en.json) to `messages/<code>.json` (e.g. `de.json`, `fr.json`).
2. Translate the values, leaving keys untouched.
3. Add the code to the `locales` array in [src/i18n/config.ts](../frontend/src/i18n/config.ts):

```ts
export const locales = ["en", "de"] as const;
```

That's it. The Accept-Language negotiation in [src/i18n/request.ts](../frontend/src/i18n/request.ts) will pick it up automatically. A user can also override their detected locale by setting the `car_locale` cookie.

### Backend error messages

Backends don't return translated strings — they return stable **error codes** in `detail`, and the frontend looks them up. Example endpoint:

```python
raise HTTPException(
    status_code=401,
    detail="auth.invalid_credentials",
)
```

Frontend resolution:

```tsx
const t = useTranslations("auth.errors");
try { ... } catch (err) { toast.error(t(err.code)); }
```

Each new error code must exist under `auth.errors.*` (or the relevant namespace) in [en.json](../frontend/messages/en.json), or the lookup falls through to `unknown`.

### What NOT to translate

- **User-authored content** — quiz titles, slide text, component content. A quiz lives in whatever language its creator wrote it in.
- **Stable identifiers** — error codes (`auth.invalid_credentials`), component type names (`single_choice`), database enum values. These are machine-facing and translated only at the UI boundary.
