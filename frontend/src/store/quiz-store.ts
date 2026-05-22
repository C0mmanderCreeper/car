import { create } from "zustand";

import { COMPONENT_DEFAULTS } from "@/components/editor/component-defaults";
import type { ComponentType, Slide, SlideComponent, SlidesDocument } from "@/lib/slides";

export type { ComponentType, Slide, SlideComponent, SlidesDocument };

export const CANVAS_WIDTH = 960;
export const CANVAS_HEIGHT = 540;

// Canvas zoom is a view-only concern: it never touches the slide document,
// the dirty flag, or what `asDocument()` returns.
export const ZOOM_MIN = 0.25;
export const ZOOM_MAX = 3;
export const ZOOM_STEP = 0.1;

function clampZoom(zoom: number): number {
  const clamped = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom));
  // Round to 2 decimals so repeated step in/out doesn't accumulate float drift.
  return Math.round(clamped * 100) / 100;
}

function uid(prefix: string): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

export function newSlide(): Slide {
  return { id: uid("slide"), background: "#ffffff", components: [] };
}

export function newComponent(
  type: ComponentType,
  position?: { x: number; y: number },
): SlideComponent {
  const { w, h, data } = COMPONENT_DEFAULTS[type];
  const x = position?.x ?? Math.max(0, (CANVAS_WIDTH - w) / 2);
  const y = position?.y ?? Math.max(0, (CANVAS_HEIGHT - h) / 2);
  return {
    id: uid("comp"),
    type,
    x: Math.max(0, Math.min(x, CANVAS_WIDTH - w)),
    y: Math.max(0, Math.min(y, CANVAS_HEIGHT - h)),
    w,
    h,
    ...data,
  };
}

type QuizState = {
  quizId: string | null;
  title: string;
  slides: Slide[];
  activeSlideId: string | null;
  selectedComponentId: string | null;
  // Component currently in inline-edit mode (e.g. TipTap text editor mounted).
  // Distinct from selection: selecting a text component doesn't enter edit
  // mode — that requires a double-click. Cleared on any selection change.
  editingComponentId: string | null;
  dirty: boolean;
  // Canvas zoom factor (1 = 100%). View state only — see ZOOM_* constants.
  zoom: number;

  load: (quizId: string, title: string, doc: SlidesDocument) => void;
  setTitle: (title: string) => void;
  selectComponent: (id: string | null) => void;
  setEditingComponent: (id: string | null) => void;

  setZoom: (zoom: number) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  resetZoom: () => void;

  selectSlide: (id: string) => void;
  addSlide: () => void;
  deleteSlide: (id: string) => void;

  addComponent: (type: ComponentType, position?: { x: number; y: number }) => void;
  updateComponent: (id: string, patch: Partial<SlideComponent>) => void;
  deleteComponent: (id: string) => void;

  setSlideBackground: (background: string) => void;

  markSaved: () => void;
  asDocument: () => SlidesDocument;
};

function withActiveSlide(
  slides: Slide[],
  activeSlideId: string | null,
  update: (slide: Slide) => Slide,
): Slide[] {
  return slides.map((s) => (s.id === activeSlideId ? update(s) : s));
}

export const useQuizStore = create<QuizState>((set, get) => ({
  quizId: null,
  title: "",
  slides: [],
  activeSlideId: null,
  selectedComponentId: null,
  editingComponentId: null,
  dirty: false,
  zoom: 1,

  load: (quizId, title, doc) => {
    const slides = doc.slides.length > 0 ? doc.slides : [newSlide()];
    set({
      quizId,
      title,
      slides,
      activeSlideId: slides[0]?.id ?? null,
      selectedComponentId: null,
      editingComponentId: null,
      dirty: doc.slides.length === 0,
      zoom: 1,
    });
  },

  setTitle: (title) => set({ title }),

  setZoom: (zoom) => set({ zoom: clampZoom(zoom) }),
  zoomIn: () => set((state) => ({ zoom: clampZoom(state.zoom + ZOOM_STEP) })),
  zoomOut: () => set((state) => ({ zoom: clampZoom(state.zoom - ZOOM_STEP) })),
  resetZoom: () => set({ zoom: 1 }),

  selectComponent: (id) =>
    set((state) => ({
      selectedComponentId: id,
      // Selecting anything other than the current edit target exits edit mode.
      editingComponentId:
        state.editingComponentId !== null && state.editingComponentId !== id
          ? null
          : state.editingComponentId,
    })),

  setEditingComponent: (id) =>
    set((state) => ({
      editingComponentId: id,
      // Entering edit mode implies selection of the same component.
      selectedComponentId: id ?? state.selectedComponentId,
    })),

  selectSlide: (id) =>
    set({ activeSlideId: id, selectedComponentId: null, editingComponentId: null }),

  addSlide: () => {
    const slide = newSlide();
    set((state) => ({
      slides: [...state.slides, slide],
      activeSlideId: slide.id,
      selectedComponentId: null,
      editingComponentId: null,
      dirty: true,
    }));
  },

  deleteSlide: (id) => {
    set((state) => {
      if (state.slides.length <= 1) return state;
      const remaining = state.slides.filter((s) => s.id !== id);
      const nextActive =
        state.activeSlideId === id ? (remaining[0]?.id ?? null) : state.activeSlideId;
      return {
        slides: remaining,
        activeSlideId: nextActive,
        selectedComponentId: null,
        editingComponentId: null,
        dirty: true,
      };
    });
  },

  addComponent: (type, position) => {
    const component = newComponent(type, position);
    set((state) => ({
      slides: withActiveSlide(state.slides, state.activeSlideId, (slide) => ({
        ...slide,
        components: [...slide.components, component],
      })),
      selectedComponentId: component.id,
      editingComponentId: null,
      dirty: true,
    }));
  },

  updateComponent: (id, patch) => {
    set((state) => ({
      slides: withActiveSlide(state.slides, state.activeSlideId, (slide) => ({
        ...slide,
        components: slide.components.map((c) =>
          c.id === id ? ({ ...c, ...patch } as SlideComponent) : c,
        ),
      })),
      dirty: true,
    }));
  },

  deleteComponent: (id) => {
    set((state) => ({
      slides: withActiveSlide(state.slides, state.activeSlideId, (slide) => ({
        ...slide,
        components: slide.components.filter((c) => c.id !== id),
      })),
      selectedComponentId:
        state.selectedComponentId === id ? null : state.selectedComponentId,
      editingComponentId:
        state.editingComponentId === id ? null : state.editingComponentId,
      dirty: true,
    }));
  },

  setSlideBackground: (background) => {
    set((state) => ({
      slides: withActiveSlide(state.slides, state.activeSlideId, (slide) => ({
        ...slide,
        background,
      })),
      dirty: true,
    }));
  },

  markSaved: () => set({ dirty: false }),

  asDocument: () => ({ slides: get().slides }),
}));
