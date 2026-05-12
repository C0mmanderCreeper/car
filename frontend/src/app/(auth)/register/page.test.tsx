import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";

import messages from "../../../../messages/en.json";
import { useAuthStore } from "@/store/auth-store";
import { server } from "@/test/msw/server";

import RegisterPage from "./page";

const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
}));

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

function renderPage() {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <RegisterPage />
    </NextIntlClientProvider>,
  );
}

describe("RegisterPage", () => {
  beforeEach(() => {
    pushMock.mockReset();
    useAuthStore.getState().clear();
    window.localStorage.clear();
  });

  it("registers, stores tokens, and redirects to dashboard", async () => {
    let received: { email?: string; password?: string; display_name?: string | null } = {};
    server.use(
      http.post(`${API_URL}/api/v1/auth/register`, async ({ request }) => {
        received = (await request.json()) as typeof received;
        return HttpResponse.json(
          {
            access_token: "access-r",
            refresh_token: "refresh-r",
            token_type: "bearer",
          },
          { status: 201 },
        );
      }),
      http.get(`${API_URL}/api/v1/auth/me`, () =>
        HttpResponse.json({
          id: "00000000-0000-0000-0000-000000000002",
          email: "bob@example.com",
          display_name: "Bob",
        }),
      ),
    );

    renderPage();
    await userEvent.type(screen.getByPlaceholderText("Email"), "bob@example.com");
    await userEvent.type(screen.getByPlaceholderText("Display name"), "Bob");
    await userEvent.type(screen.getByPlaceholderText("Password"), "longenough");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));

    await vi.waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith("/dashboard");
    });
    expect(received).toEqual({
      email: "bob@example.com",
      password: "longenough",
      display_name: "Bob",
    });
    expect(useAuthStore.getState().accessToken).toBe("access-r");
  });

  it("sends null display_name when the field is blank", async () => {
    let received: { display_name?: string | null } = {};
    server.use(
      http.post(`${API_URL}/api/v1/auth/register`, async ({ request }) => {
        received = (await request.json()) as typeof received;
        return HttpResponse.json(
          {
            access_token: "a",
            refresh_token: "r",
            token_type: "bearer",
          },
          { status: 201 },
        );
      }),
      http.get(`${API_URL}/api/v1/auth/me`, () =>
        HttpResponse.json({
          id: "00000000-0000-0000-0000-000000000003",
          email: "carol@example.com",
          display_name: null,
        }),
      ),
    );

    renderPage();
    await userEvent.type(screen.getByPlaceholderText("Email"), "carol@example.com");
    await userEvent.type(screen.getByPlaceholderText("Password"), "longenough");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));

    await vi.waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith("/dashboard");
    });
    expect(received.display_name).toBeNull();
  });

  it("shows the email-taken message on 409", async () => {
    server.use(
      http.post(`${API_URL}/api/v1/auth/register`, () =>
        HttpResponse.json({ detail: "auth.email_taken" }, { status: 409 }),
      ),
    );

    renderPage();
    await userEvent.type(screen.getByPlaceholderText("Email"), "dup@example.com");
    await userEvent.type(screen.getByPlaceholderText("Password"), "longenough");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "An account with this email already exists.",
    );
    expect(pushMock).not.toHaveBeenCalled();
  });
});
