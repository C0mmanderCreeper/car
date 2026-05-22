import { beforeEach, describe, expect, it } from "vitest";

import {
  newComponent,
  newSlide,
  useQuizStore,
  ZOOM_MAX,
  ZOOM_MIN,
} from "./quiz-store";

function resetStore() {
  useQuizStore.setState({
    quizId: null,
    title: "",
    slides: [],
    activeSlideId: null,
    selectedComponentId: null,
    dirty: false,
    zoom: 1,
  });
}

describe("quiz-store", () => {
  beforeEach(resetStore);

  it("creates a default slide when loaded with an empty document", () => {
    useQuizStore.getState().load("quiz-1", "Quiz", { slides: [] });
    const state = useQuizStore.getState();
    expect(state.slides).toHaveLength(1);
    expect(state.activeSlideId).toBe(state.slides[0].id);
    // Auto-created slide counts as a pending change.
    expect(state.dirty).toBe(true);
  });

  it("loads provided slides as-is and starts clean", () => {
    const slide = newSlide();
    useQuizStore
      .getState()
      .load("quiz-1", "Quiz", { slides: [slide] });
    const state = useQuizStore.getState();
    expect(state.slides).toEqual([slide]);
    expect(state.dirty).toBe(false);
  });

  it("adds a component to the active slide and selects it", () => {
    useQuizStore.getState().load("quiz-1", "Quiz", { slides: [] });
    useQuizStore.getState().addComponent("text");
    const state = useQuizStore.getState();
    const active = state.slides.find((s) => s.id === state.activeSlideId)!;
    expect(active.components).toHaveLength(1);
    expect(active.components[0].type).toBe("text");
    expect(state.selectedComponentId).toBe(active.components[0].id);
  });

  it("addComponent clamps to canvas bounds when a position is given", () => {
    useQuizStore.getState().load("quiz-1", "Quiz", { slides: [] });
    useQuizStore
      .getState()
      .addComponent("text", { x: 10_000, y: -50 });
    const state = useQuizStore.getState();
    const active = state.slides.find((s) => s.id === state.activeSlideId)!;
    const comp = active.components[0];
    expect(comp.x).toBeGreaterThanOrEqual(0);
    expect(comp.y).toBeGreaterThanOrEqual(0);
    expect(comp.x + comp.w).toBeLessThanOrEqual(960);
    expect(comp.y + comp.h).toBeLessThanOrEqual(540);
  });

  it("updateComponent patches fields and marks dirty", () => {
    useQuizStore.getState().load("quiz-1", "Quiz", { slides: [] });
    useQuizStore.getState().addComponent("text");
    useQuizStore.getState().markSaved();

    const id = useQuizStore.getState().selectedComponentId!;
    useQuizStore.getState().updateComponent(id, { x: 100, content: "Hello" });

    const state = useQuizStore.getState();
    const comp = state.slides[0].components[0];
    expect(comp.x).toBe(100);
    expect(comp.content).toBe("Hello");
    expect(state.dirty).toBe(true);
  });

  it("deleteComponent clears selection when the deleted component was selected", () => {
    useQuizStore.getState().load("quiz-1", "Quiz", { slides: [] });
    useQuizStore.getState().addComponent("text");
    const id = useQuizStore.getState().selectedComponentId!;
    useQuizStore.getState().deleteComponent(id);
    expect(useQuizStore.getState().selectedComponentId).toBe(null);
    expect(useQuizStore.getState().slides[0].components).toHaveLength(0);
  });

  it("addSlide appends and activates the new slide", () => {
    useQuizStore.getState().load("quiz-1", "Quiz", { slides: [] });
    const first = useQuizStore.getState().activeSlideId;
    useQuizStore.getState().addSlide();
    const state = useQuizStore.getState();
    expect(state.slides).toHaveLength(2);
    expect(state.activeSlideId).not.toBe(first);
    expect(state.activeSlideId).toBe(state.slides[1].id);
  });

  it("deleteSlide refuses to remove the last slide", () => {
    useQuizStore.getState().load("quiz-1", "Quiz", { slides: [] });
    const only = useQuizStore.getState().slides[0].id;
    useQuizStore.getState().deleteSlide(only);
    expect(useQuizStore.getState().slides).toHaveLength(1);
  });

  it("deleteSlide picks a remaining slide as active when the active one is removed", () => {
    const a = newSlide();
    const b = newSlide();
    useQuizStore.getState().load("quiz-1", "Quiz", { slides: [a, b] });
    useQuizStore.getState().selectSlide(b.id);
    useQuizStore.getState().deleteSlide(b.id);
    const state = useQuizStore.getState();
    expect(state.slides).toEqual([a]);
    expect(state.activeSlideId).toBe(a.id);
  });

  it("asDocument returns the current slides", () => {
    useQuizStore.getState().load("quiz-1", "Quiz", { slides: [] });
    useQuizStore.getState().addComponent("text");
    const doc = useQuizStore.getState().asDocument();
    expect(doc.slides).toHaveLength(1);
    expect(doc.slides[0].components).toHaveLength(1);
  });

  it("zoomIn and zoomOut step the zoom and clamp at the bounds", () => {
    useQuizStore.getState().zoomIn();
    expect(useQuizStore.getState().zoom).toBeCloseTo(1.1);
    useQuizStore.getState().zoomOut();
    expect(useQuizStore.getState().zoom).toBeCloseTo(1);

    // Clamp at the maximum.
    useQuizStore.getState().setZoom(ZOOM_MAX);
    useQuizStore.getState().zoomIn();
    expect(useQuizStore.getState().zoom).toBe(ZOOM_MAX);

    // Clamp at the minimum.
    useQuizStore.getState().setZoom(ZOOM_MIN);
    useQuizStore.getState().zoomOut();
    expect(useQuizStore.getState().zoom).toBe(ZOOM_MIN);
  });

  it("setZoom clamps out-of-range values", () => {
    useQuizStore.getState().setZoom(99);
    expect(useQuizStore.getState().zoom).toBe(ZOOM_MAX);
    useQuizStore.getState().setZoom(0);
    expect(useQuizStore.getState().zoom).toBe(ZOOM_MIN);
  });

  it("resetZoom returns to 100%", () => {
    useQuizStore.getState().setZoom(2);
    useQuizStore.getState().resetZoom();
    expect(useQuizStore.getState().zoom).toBe(1);
  });

  it("zoom changes do not mark the document dirty or affect asDocument", () => {
    useQuizStore.getState().load("quiz-1", "Quiz", { slides: [newSlide()] });
    expect(useQuizStore.getState().dirty).toBe(false);

    useQuizStore.getState().zoomIn();
    useQuizStore.getState().setZoom(2);

    const state = useQuizStore.getState();
    expect(state.dirty).toBe(false);
    expect(state.asDocument()).not.toHaveProperty("zoom");
  });

  it("load resets zoom to 100%", () => {
    useQuizStore.getState().setZoom(2.5);
    useQuizStore.getState().load("quiz-1", "Quiz", { slides: [newSlide()] });
    expect(useQuizStore.getState().zoom).toBe(1);
  });

  it("newComponent populates type-specific defaults for single_choice", () => {
    const comp = newComponent("single_choice");
    expect(comp.type).toBe("single_choice");
    expect(Array.isArray(comp.options)).toBe(true);
    expect(comp.correct).toBe(0);
    expect(comp.points).toBe(100);
    expect(comp.timer).toBe(30);
  });
});
