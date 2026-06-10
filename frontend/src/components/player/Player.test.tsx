import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";

import messages from "../../../messages/en.json";
import { server } from "@/test/msw/server";

import { Player } from "./Player";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

function renderPlayer(code = "ABC123") {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <Player code={code} />
    </NextIntlClientProvider>,
  );
}

describe("Player join phase", () => {
  it("shows the code and a nickname form", () => {
    renderPlayer("ABC123");
    expect(screen.getByText("ABC123")).toBeInTheDocument();
    expect(screen.getByLabelText("Your nickname")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Join" })).toBeInTheDocument();
  });

  it("shows a not-found error when the code is unknown", async () => {
    server.use(
      http.get(`${API_URL}/api/v1/sessions/BADCOD`, () =>
        HttpResponse.json({ detail: "session.not_found" }, { status: 404 }),
      ),
    );

    renderPlayer("BADCOD");
    await userEvent.type(screen.getByLabelText("Your nickname"), "Alex");
    await userEvent.click(screen.getByRole("button", { name: "Join" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No session found for that code.",
    );
  });

  it("requires a nickname before joining", () => {
    renderPlayer();
    expect(screen.getByRole("button", { name: "Join" })).toBeDisabled();
  });
});
