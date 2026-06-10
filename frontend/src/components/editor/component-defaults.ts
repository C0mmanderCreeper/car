// Default size + initial data for each component type.
//
// Lives in its own no-React module so the Zustand store can read it without
// importing the JSX renderers in component-registry.tsx (which transitively
// import the store and would create a cycle).

import type { ComponentType } from "@/lib/slides";

export type ComponentDefaults = {
  w: number;
  h: number;
  data: Record<string, unknown>;
};

export const COMPONENT_DEFAULTS: Record<ComponentType, ComponentDefaults> = {
  text: { w: 420, h: 60, data: { content: "Text" } },
  image: { w: 320, h: 200, data: { src: "" } },
  video: { w: 320, h: 200, data: { src: "" } },
  audio: { w: 240, h: 60, data: { src: "" } },
  single_choice: {
    w: 420,
    h: 220,
    data: {
      options: ["Option A", "Option B", "Option C", "Option D"],
      correct: 0,
      points: 100,
      timer: 30,
    },
  },
  multiple_choice: {
    w: 420,
    h: 220,
    data: { options: ["Option A", "Option B"], correct: [0], points: 100, timer: 30 },
  },
  free_text: { w: 320, h: 80, data: { answer: "", points: 100, timer: 30 } },
  timer: { w: 120, h: 40, data: { seconds: 30 } },
  info: { w: 320, h: 80, data: { content: "Info" } },
  // `step` is the amount the host's +/- buttons add or remove per click.
  scoreboard: { w: 300, h: 260, data: { step: 100 } },
};
