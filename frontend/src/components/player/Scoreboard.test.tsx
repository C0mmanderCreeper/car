import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";

import messages from "../../../messages/en.json";
import type { SlideComponent } from "@/lib/slides";
import { useSessionStore } from "@/store/session-store";

import { Scoreboard } from "./Scoreboard";

const component: SlideComponent = {
  id: "sb1",
  type: "scoreboard",
  x: 0,
  y: 0,
  w: 300,
  h: 260,
  step: 50,
};

function renderScoreboard(onAdjustScore?: (id: string, delta: number) => void) {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <Scoreboard component={component} onAdjustScore={onAdjustScore} />
    </NextIntlClientProvider>,
  );
}

function seedParticipants() {
  useSessionStore.getState().apply({
    type: "lobby",
    participants: [
      { id: "a", name: "Alice", score: 10 },
      { id: "b", name: "Bob", score: 200 },
      { id: "c", name: "Carol", score: 10 },
    ],
  });
}

describe("Scoreboard", () => {
  beforeEach(() => {
    useSessionStore.getState().reset();
  });

  it("shows an empty hint without players", () => {
    renderScoreboard();
    expect(screen.getByText("No players yet.")).toBeInTheDocument();
  });

  it("lists players sorted by score, then name", () => {
    seedParticipants();
    renderScoreboard();
    const rows = screen.getAllByRole("listitem");
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringContaining("Bob"),
      expect.stringContaining("Alice"),
      expect.stringContaining("Carol"),
    ]);
    expect(within(rows[0]).getByText("200")).toBeInTheDocument();
  });

  it("renders read-only without an adjust callback (player view)", () => {
    seedParticipants();
    renderScoreboard();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("lets the host add and remove points using the component step", async () => {
    seedParticipants();
    const onAdjustScore = vi.fn();
    renderScoreboard(onAdjustScore);

    await userEvent.click(screen.getByRole("button", { name: "Add 50 points to Bob" }));
    expect(onAdjustScore).toHaveBeenCalledWith("b", 50);

    await userEvent.click(
      screen.getByRole("button", { name: "Remove 50 points from Alice" }),
    );
    expect(onAdjustScore).toHaveBeenCalledWith("a", -50);
  });
});
