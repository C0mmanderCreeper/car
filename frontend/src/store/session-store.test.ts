import { beforeEach, describe, expect, it } from "vitest";

import type { Slide } from "@/lib/slides";

import { useSessionStore } from "./session-store";

const slide: Slide = {
  id: "s1",
  background: "#fff",
  components: [
    { id: "q1", type: "single_choice", x: 0, y: 0, w: 100, h: 100, options: ["A", "B"] },
  ],
};

describe("session-store reducer", () => {
  beforeEach(() => {
    useSessionStore.getState().reset();
  });

  it("applies a state snapshot", () => {
    useSessionStore.getState().apply({
      type: "state",
      status: "running",
      index: 0,
      total: 3,
      participants: [{ id: "a", name: "Alice", score: 0 }],
      slide,
      isQuestion: true,
      revealed: false,
      leaderboard: [],
    });
    const s = useSessionStore.getState();
    expect(s.status).toBe("running");
    expect(s.total).toBe(3);
    expect(s.isQuestion).toBe(true);
    expect(s.participants).toHaveLength(1);
  });

  it("clears per-slide flags when the slide changes", () => {
    const store = useSessionStore.getState();
    store.markAnswered();
    store.apply({ type: "answers", count: 2, total: 4 });
    expect(useSessionStore.getState().answered).toBe(true);
    expect(useSessionStore.getState().answerCount).toBe(2);

    store.apply({ type: "slide", index: 1, total: 3, slide, isQuestion: true });
    const s = useSessionStore.getState();
    expect(s.status).toBe("running");
    expect(s.answered).toBe(false);
    expect(s.answerCount).toBe(0);
    expect(s.results).toBeNull();
  });

  it("records results and the leaderboard on reveal", () => {
    useSessionStore.getState().apply({
      type: "results",
      index: 0,
      correct: 1,
      points: 100,
      leaderboard: [{ id: "a", name: "Alice", score: 100 }],
    });
    const s = useSessionStore.getState();
    expect(s.results?.correct).toBe(1);
    expect(s.leaderboard[0].score).toBe(100);
  });

  it("ends the session and keeps the final leaderboard", () => {
    useSessionStore.getState().apply({
      type: "ended",
      leaderboard: [{ id: "a", name: "Alice", score: 100 }],
    });
    const s = useSessionStore.getState();
    expect(s.status).toBe("ended");
    expect(s.leaderboard).toHaveLength(1);
  });
});
