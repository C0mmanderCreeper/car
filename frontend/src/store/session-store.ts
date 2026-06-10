import { create } from "zustand";

import type {
  LeaderboardRow,
  Participant,
  ServerMessage,
} from "@/lib/session-protocol";
import type { Slide } from "@/lib/slides";

export type SessionRole = "host" | "player";

export type Results = {
  index: number;
  correct: unknown;
  points: number;
  leaderboard: LeaderboardRow[];
};

type SessionState = {
  role: SessionRole | null;
  connected: boolean;
  // Mirrors the backend session lifecycle.
  status: "idle" | "lobby" | "running" | "ended";

  participants: Participant[];
  index: number;
  total: number;
  slide: Slide | null;
  isQuestion: boolean;

  // Results for the most recently revealed question (cleared when the slide
  // changes). `null` while a question is still open.
  results: Results | null;
  leaderboard: LeaderboardRow[];

  // How many participants have answered the current question (host progress).
  answerCount: number;
  // Whether *this* player has submitted an answer for the current slide.
  answered: boolean;

  error: string | null;

  setRole: (role: SessionRole) => void;
  setConnected: (connected: boolean) => void;
  setError: (error: string | null) => void;
  markAnswered: () => void;
  apply: (message: ServerMessage) => void;
  reset: () => void;
};

const initialState = {
  role: null,
  connected: false,
  status: "idle" as const,
  participants: [],
  index: -1,
  total: 0,
  slide: null,
  isQuestion: false,
  results: null,
  leaderboard: [],
  answerCount: 0,
  answered: false,
  error: null,
};

export const useSessionStore = create<SessionState>((set) => ({
  ...initialState,

  setRole: (role) => set({ role }),
  setConnected: (connected) => set({ connected }),
  setError: (error) => set({ error }),
  markAnswered: () => set({ answered: true }),

  apply: (message) =>
    set((state) => {
      switch (message.type) {
        case "state":
          return {
            status: message.status,
            participants: message.participants,
            index: message.index,
            total: message.total,
            slide: message.slide,
            isQuestion: message.isQuestion,
            leaderboard: message.leaderboard,
            // A fresh snapshot resets per-slide local flags.
            results: null,
            answered: false,
            answerCount: 0,
          };
        case "lobby":
          return { participants: message.participants };
        case "slide":
          return {
            status: "running",
            index: message.index,
            total: message.total,
            slide: message.slide,
            isQuestion: message.isQuestion,
            // New slide → clear last question's results and this player's answer.
            results: null,
            answered: false,
            answerCount: 0,
          };
        case "answers":
          return { answerCount: message.count };
        case "results": {
          // Fold the revealed scores back into the roster so a scoreboard
          // component on a later slide shows up-to-date totals.
          const scores = new Map(message.leaderboard.map((row) => [row.id, row.score]));
          return {
            results: {
              index: message.index,
              correct: message.correct,
              points: message.points,
              leaderboard: message.leaderboard,
            },
            leaderboard: message.leaderboard,
            participants: state.participants.map((p) => ({
              ...p,
              score: scores.get(p.id) ?? p.score,
            })),
          };
        }
        case "scores":
          return {
            participants: message.participants,
            leaderboard: message.leaderboard,
          };
        case "ended":
          return { status: "ended", leaderboard: message.leaderboard };
        default:
          return state;
      }
    }),

  reset: () => set({ ...initialState }),
}));
