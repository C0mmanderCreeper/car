import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";

import messages from "../../messages/en.json";
import { useAuthStore } from "@/store/auth-store";

import { Header } from "./Header";

const pushMock = vi.fn();
const pathnameMock = vi.fn<[], string>(() => "/");

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
  usePathname: () => pathnameMock(),
}));

function renderHeader() {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <Header />
    </NextIntlClientProvider>,
  );
}

describe("Header", () => {
  beforeEach(() => {
    pushMock.mockReset();
    pathnameMock.mockReturnValue("/");
    useAuthStore.getState().clear();
    window.localStorage.clear();
  });

  it("shows login and register links when no session is present", async () => {
    renderHeader();
    expect(await screen.findByRole("link", { name: "Login" })).toHaveAttribute("href", "/login");
    expect(screen.getByRole("link", { name: "Register" })).toHaveAttribute("href", "/register");
  });

  it("shows the account menu with the user's email when logged in", async () => {
    useAuthStore.getState().setTokens("access-1", "refresh-1");
    useAuthStore.getState().setUser({
      id: "u1",
      email: "alice@example.com",
      display_name: null,
    });

    renderHeader();

    const button = await screen.findByRole("button", { name: "Account menu" });
    expect(button).toHaveTextContent("A");

    await userEvent.click(button);
    expect(screen.getByText("alice@example.com")).toBeInTheDocument();
  });

  it("clears the session and navigates home on logout", async () => {
    useAuthStore.getState().setTokens("access-1", "refresh-1");
    useAuthStore.getState().setUser({
      id: "u1",
      email: "alice@example.com",
      display_name: null,
    });

    renderHeader();

    await userEvent.click(await screen.findByRole("button", { name: "Account menu" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Log out" }));

    expect(useAuthStore.getState().accessToken).toBeNull();
    expect(useAuthStore.getState().user).toBeNull();
    expect(pushMock).toHaveBeenCalledWith("/");
  });

  it("hides itself on fullscreen routes", () => {
    pathnameMock.mockReturnValue("/editor/abc");
    const { container } = renderHeader();
    expect(container).toBeEmptyDOMElement();
  });
});
