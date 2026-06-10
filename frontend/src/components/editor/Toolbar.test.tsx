import { DndContext, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";

import messages from "../../../messages/en.json";
import { server } from "@/test/msw/server";
import { useAuthStore } from "@/store/auth-store";
import { useQuizStore } from "@/store/quiz-store";

import { Toolbar } from "./Toolbar";

const pushMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
}));

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
const QUIZ_ID = "00000000-0000-0000-0000-000000000001";

function resetStores() {
  useQuizStore.setState({
    quizId: null,
    title: "",
    slides: [],
    activeSlideId: null,
    selectedComponentId: null,
    dirty: false,
  });
  useAuthStore.getState().clear();
  window.localStorage.clear();
  useAuthStore.getState().setTokens("access", "refresh");
}

function ToolbarHarness() {
  // Mirror the editor page's PointerSensor config so a pointerdown without
  // movement doesn't start a drag and swallow the click.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
  );
  return (
    <DndContext sensors={sensors}>
      <Toolbar />
    </DndContext>
  );
}

function renderToolbar() {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <ToolbarHarness />
    </NextIntlClientProvider>,
  );
}

describe("Toolbar", () => {
  beforeEach(() => {
    resetStores();
    useQuizStore.getState().load(QUIZ_ID, "Quiz", { slides: [] });
    useQuizStore.getState().markSaved();
  });

  it("inserts a text component on the active slide when the Text button is clicked", async () => {
    renderToolbar();
    await userEvent.click(screen.getByRole("button", { name: "Text" }));

    const state = useQuizStore.getState();
    const active = state.slides.find((s) => s.id === state.activeSlideId)!;
    expect(active.components).toHaveLength(1);
    expect(active.components[0].type).toBe("text");
    expect(state.dirty).toBe(true);
  });

  it("inserts a single_choice component when the Question button is clicked", async () => {
    renderToolbar();
    await userEvent.click(screen.getByRole("button", { name: "Question" }));

    const state = useQuizStore.getState();
    const active = state.slides.find((s) => s.id === state.activeSlideId)!;
    expect(active.components[0].type).toBe("single_choice");
  });

  it("renders all seven palette buttons", () => {
    renderToolbar();
    for (const label of [
      "Text",
      "Image",
      "Video",
      "Audio",
      "Question",
      "Timer",
      "Scoreboard",
    ]) {
      expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
    }
  });

  it("sends the current slides via PUT when Save is clicked and clears the dirty flag", async () => {
    useQuizStore.getState().addComponent("text");
    expect(useQuizStore.getState().dirty).toBe(true);

    let requestBody: unknown = null;
    server.use(
      http.put(`${API_URL}/api/v1/quizzes/${QUIZ_ID}/slides`, async ({ request }) => {
        requestBody = await request.json();
        return HttpResponse.json(requestBody);
      }),
    );

    renderToolbar();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    await vi.waitFor(() => {
      expect(useQuizStore.getState().dirty).toBe(false);
    });

    const body = requestBody as { slides: Array<{ components: unknown[] }> };
    expect(body.slides).toHaveLength(1);
    expect(body.slides[0].components).toHaveLength(1);
  });

  it("shows a save error when the request fails", async () => {
    useQuizStore.getState().addComponent("text");
    server.use(
      http.put(`${API_URL}/api/v1/quizzes/${QUIZ_ID}/slides`, () =>
        HttpResponse.json({ detail: "boom" }, { status: 500 }),
      ),
    );

    renderToolbar();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't save");
    expect(useQuizStore.getState().dirty).toBe(true);
  });
});
