import { DndContext } from "@dnd-kit/core";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it } from "vitest";

import messages from "../../../messages/en.json";
import { useQuizStore, ZOOM_MAX, ZOOM_MIN } from "@/store/quiz-store";

import { Canvas } from "./Canvas";

function reset() {
  useQuizStore.setState({
    quizId: null,
    title: "",
    slides: [],
    activeSlideId: null,
    selectedComponentId: null,
    editingComponentId: null,
    dirty: false,
    zoom: 1,
  });
}

function renderCanvas() {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <DndContext>
        <Canvas />
      </DndContext>
    </NextIntlClientProvider>,
  );
}

describe("Canvas zoom", () => {
  beforeEach(() => {
    reset();
    useQuizStore.getState().load("quiz-1", "Quiz", { slides: [] });
  });

  it("shows the current zoom level as a percentage", () => {
    renderCanvas();
    expect(screen.getByRole("button", { name: "Reset zoom to 100%" })).toHaveTextContent(
      "100%",
    );
  });

  it("increases and decreases zoom with the controls", async () => {
    renderCanvas();
    await userEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    expect(useQuizStore.getState().zoom).toBeCloseTo(1.1);
    await userEvent.click(screen.getByRole("button", { name: "Zoom out" }));
    expect(useQuizStore.getState().zoom).toBeCloseTo(1);
  });

  it("resets zoom to 100% when the level is clicked", async () => {
    useQuizStore.getState().setZoom(2);
    renderCanvas();
    await userEvent.click(screen.getByRole("button", { name: "Reset zoom to 100%" }));
    expect(useQuizStore.getState().zoom).toBe(1);
  });

  it("disables the zoom-out button at the minimum zoom", () => {
    useQuizStore.getState().setZoom(ZOOM_MIN);
    renderCanvas();
    expect(screen.getByRole("button", { name: "Zoom out" })).toBeDisabled();
  });

  it("disables the zoom-in button at the maximum zoom", () => {
    useQuizStore.getState().setZoom(ZOOM_MAX);
    renderCanvas();
    expect(screen.getByRole("button", { name: "Zoom in" })).toBeDisabled();
  });

  it("scales the canvas surface by the zoom factor", () => {
    useQuizStore.getState().setZoom(2);
    renderCanvas();
    expect(screen.getByTestId("canvas")).toHaveStyle({ transform: "scale(2)" });
  });
});

describe("Canvas text editing", () => {
  beforeEach(() => {
    reset();
    useQuizStore.getState().load("quiz-1", "Quiz", { slides: [] });
    useQuizStore.getState().addComponent("text");
  });

  function textComponentId() {
    return useQuizStore.getState().slides[0].components[0].id;
  }

  it("selects but does not edit a text component on a single click", () => {
    renderCanvas();
    // detail: 1 is the click count carried by the first/only mousedown.
    fireEvent.mouseDown(screen.getByText("Text"), { detail: 1 });
    expect(useQuizStore.getState().selectedComponentId).toBe(textComponentId());
    expect(useQuizStore.getState().editingComponentId).toBeNull();
  });

  it("enters edit mode on the second click of a double-click (mousedown detail)", () => {
    renderCanvas();
    const target = screen.getByText("Text");
    // Simulates a real-browser double-click, where react-rnd's drag layer
    // swallows the native dblclick — we rely on the mousedown's click count.
    fireEvent.mouseDown(target, { detail: 1 });
    fireEvent.mouseDown(target, { detail: 2 });
    expect(useQuizStore.getState().editingComponentId).toBe(textComponentId());
  });

  it("enters edit mode on a native double-click where it fires", () => {
    renderCanvas();
    fireEvent.doubleClick(screen.getByText("Text"));
    expect(useQuizStore.getState().editingComponentId).toBe(textComponentId());
  });
});
