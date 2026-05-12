import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";

import messages from "../../../../messages/en.json";
import { useAuthStore } from "@/store/auth-store";
import { server } from "@/test/msw/server";

import LoginPage from "./page";

const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
}));

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

function renderPage() {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <LoginPage />
    </NextIntlClientProvider>,
  );
}

describe("LoginPage", () => {
  beforeEach(() => {
    pushMock.mockReset();
    useAuthStore.getState().clear();
    window.localStorage.clear();
  });

  it("stores tokens and redirects to dashboard on success", async () => {
    server.use(
      http.post(`${API_URL}/api/v1/auth/login`, () =>
        HttpResponse.json({
          access_token: "access-1",
          refresh_token: "refresh-1",
          token_type: "bearer",
        }),
      ),
      http.get(`${API_URL}/api/v1/auth/me`, () =>
        HttpResponse.json({
          id: "00000000-0000-0000-0000-000000000001",
          email: "alice@example.com",
          display_name: "Alice",
        }),
      ),
    );

    renderPage();
    await userEvent.type(screen.getByPlaceholderText("Email"), "alice@example.com");
    await userEvent.type(screen.getByPlaceholderText("Password"), "supersecret");
    await userEvent.click(screen.getByRole("button", { name: "Log in" }));

    await vi.waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith("/dashboard");
    });
    expect(useAuthStore.getState().accessToken).toBe("access-1");
    expect(useAuthStore.getState().refreshToken).toBe("refresh-1");
  });

  it("shows the invalid-credentials message on 401", async () => {
    server.use(
      http.post(`${API_URL}/api/v1/auth/login`, () =>
        HttpResponse.json({ detail: "auth.invalid_credentials" }, { status: 401 }),
      ),
    );

    renderPage();
    await userEvent.type(screen.getByPlaceholderText("Email"), "alice@example.com");
    await userEvent.type(screen.getByPlaceholderText("Password"), "wrong-password");
    await userEvent.click(screen.getByRole("button", { name: "Log in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Email or password is incorrect.",
    );
    expect(pushMock).not.toHaveBeenCalled();
    expect(useAuthStore.getState().accessToken).toBeNull();
  });

  it("shows the generic error for unknown failures", async () => {
    server.use(
      http.post(`${API_URL}/api/v1/auth/login`, () =>
        HttpResponse.json({ detail: "server.boom" }, { status: 500 }),
      ),
    );

    renderPage();
    await userEvent.type(screen.getByPlaceholderText("Email"), "alice@example.com");
    await userEvent.type(screen.getByPlaceholderText("Password"), "supersecret");
    await userEvent.click(screen.getByRole("button", { name: "Log in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Something went wrong. Please try again.",
    );
  });
});
