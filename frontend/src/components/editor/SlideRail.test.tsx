import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it } from "vitest";

import messages from "../../../messages/en.json";
import { useQuizStore } from "@/store/quiz-store";

import { SlideRail } from "./SlideRail";

function reset() {
  useQuizStore.setState({
    quizId: null,
    title: "",
    slides: [],
    activeSlideId: null,
    selectedComponentId: null,
    dirty: false,
  });
}

function renderRail() {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <SlideRail />
    </NextIntlClientProvider>,
  );
}

describe("SlideRail", () => {
  beforeEach(() => {
    reset();
    useQuizStore.getState().load("quiz-1", "Quiz", { slides: [] });
  });

  it("renders one thumbnail per slide and an Add slide button", () => {
    renderRail();
    expect(screen.getByRole("button", { name: "Select slide 1" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Add slide/ })).toBeInTheDocument();
  });

  it("adds a slide when the Add slide button is clicked", async () => {
    renderRail();
    await userEvent.click(screen.getByRole("button", { name: /Add slide/ }));
    expect(useQuizStore.getState().slides).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Select slide 2" })).toBeInTheDocument();
  });

  it("activates a slide when its thumbnail is clicked", async () => {
    useQuizStore.getState().addSlide();
    renderRail();
    await userEvent.click(screen.getByRole("button", { name: "Select slide 1" }));
    const state = useQuizStore.getState();
    expect(state.activeSlideId).toBe(state.slides[0].id);
  });

  it("does not show a delete button when only one slide remains", () => {
    renderRail();
    expect(screen.queryByRole("button", { name: /Delete slide/ })).not.toBeInTheDocument();
  });

  it("deletes a slide when its delete button is clicked", async () => {
    useQuizStore.getState().addSlide();
    renderRail();
    await userEvent.click(screen.getByRole("button", { name: "Delete slide 2" }));
    expect(useQuizStore.getState().slides).toHaveLength(1);
  });
});
