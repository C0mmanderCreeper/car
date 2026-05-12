import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";

import messages from "../../../messages/en.json";
import { useAuthStore } from "@/store/auth-store";
import { server } from "@/test/msw/server";

import DashboardPage from "./page";

const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
}));

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

function renderPage() {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <DashboardPage />
    </NextIntlClientProvider>,
  );
}

describe("DashboardPage", () => {
  beforeEach(() => {
    pushMock.mockReset();
    useAuthStore.getState().clear();
    window.localStorage.clear();
    useAuthStore.getState().setTokens("access-1", "refresh-1");
  });

  it("renders the empty state when the user has no quizzes", async () => {
    server.use(http.get(`${API_URL}/api/v1/quizzes`, () => HttpResponse.json([])));
    renderPage();
    expect(
      await screen.findByText("No quizzes yet. Create your first one to get started."),
    ).toBeInTheDocument();
  });

  it("lists existing quizzes returned by the API", async () => {
    server.use(
      http.get(`${API_URL}/api/v1/quizzes`, () =>
        HttpResponse.json([
          {
            id: "00000000-0000-0000-0000-000000000001",
            title: "Capital cities",
            created_at: "2026-05-12T10:00:00Z",
            updated_at: "2026-05-12T10:00:00Z",
          },
          {
            id: "00000000-0000-0000-0000-000000000002",
            title: "Geography 101",
            created_at: "2026-05-11T10:00:00Z",
            updated_at: "2026-05-11T10:00:00Z",
          },
        ]),
      ),
    );

    renderPage();
    expect(await screen.findByText("Capital cities")).toBeInTheDocument();
    expect(screen.getByText("Geography 101")).toBeInTheDocument();
  });

  it("creates a new quiz and navigates to its editor", async () => {
    server.use(
      http.get(`${API_URL}/api/v1/quizzes`, () => HttpResponse.json([])),
      http.post(`${API_URL}/api/v1/quizzes`, async ({ request }) => {
        const body = (await request.json()) as { title: string };
        expect(body.title).toBe("Untitled quiz");
        return HttpResponse.json(
          {
            id: "00000000-0000-0000-0000-000000000010",
            title: body.title,
            slides: { slides: [] },
            created_at: "2026-05-12T10:00:00Z",
            updated_at: "2026-05-12T10:00:00Z",
          },
          { status: 201 },
        );
      }),
    );

    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Create quiz" }));

    await vi.waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith(
        "/editor/00000000-0000-0000-0000-000000000010",
      );
    });
  });

  it("removes a quiz from the list after deletion", async () => {
    server.use(
      http.get(`${API_URL}/api/v1/quizzes`, () =>
        HttpResponse.json([
          {
            id: "00000000-0000-0000-0000-000000000001",
            title: "Throwaway",
            created_at: "2026-05-12T10:00:00Z",
            updated_at: "2026-05-12T10:00:00Z",
          },
        ]),
      ),
      http.delete(
        `${API_URL}/api/v1/quizzes/00000000-0000-0000-0000-000000000001`,
        () => new HttpResponse(null, { status: 204 }),
      ),
    );

    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Delete Throwaway" }));
    await vi.waitFor(() => {
      expect(screen.queryByText("Throwaway")).not.toBeInTheDocument();
    });
    expect(
      screen.getByText("No quizzes yet. Create your first one to get started."),
    ).toBeInTheDocument();
  });

  it("redirects to login when the API returns 401", async () => {
    server.use(
      http.get(`${API_URL}/api/v1/quizzes`, () =>
        HttpResponse.json({ detail: "auth.not_authenticated" }, { status: 401 }),
      ),
      http.post(`${API_URL}/api/v1/auth/refresh`, () =>
        HttpResponse.json({ detail: "auth.invalid_token" }, { status: 401 }),
      ),
    );

    renderPage();
    await vi.waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith("/login");
    });
  });

  it("shows a load-error message when the request fails non-401", async () => {
    server.use(
      http.get(`${API_URL}/api/v1/quizzes`, () =>
        HttpResponse.json({ detail: "server.boom" }, { status: 500 }),
      ),
    );

    renderPage();
    expect(
      await screen.findByText("Couldn't load your quizzes. Please try again."),
    ).toBeInTheDocument();
  });
});
