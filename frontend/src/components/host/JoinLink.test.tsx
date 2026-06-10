import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";

import messages from "../../../messages/en.json";

import { JoinLink } from "./JoinLink";

function renderLink(code = "ABC123") {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <JoinLink code={code} />
    </NextIntlClientProvider>,
  );
}

describe("JoinLink", () => {
  beforeEach(() => {
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
  });

  it("shows the play URL for the code", () => {
    renderLink("ABC123");
    const input = screen.getByLabelText("Join link") as HTMLInputElement;
    expect(input.value).toMatch(/\/play\/ABC123$/);
  });

  it("copies the link and confirms", async () => {
    renderLink("ABC123");
    const input = screen.getByLabelText("Join link") as HTMLInputElement;

    await userEvent.click(screen.getByRole("button", { name: "Copy link" }));

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(input.value);
    expect(await screen.findByRole("button", { name: "Copied!" })).toBeInTheDocument();
  });
});
