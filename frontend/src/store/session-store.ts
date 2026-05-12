import { create } from "zustand";

type SessionState = {
  sessionId: string | null;
  code: string | null;
  status: "idle" | "lobby" | "running" | "ended";
  setSession: (sessionId: string, code: string) => void;
  setStatus: (status: SessionState["status"]) => void;
};

export const useSessionStore = create<SessionState>((set) => ({
  sessionId: null,
  code: null,
  status: "idle",
  setSession: (sessionId, code) => set({ sessionId, code, status: "lobby" }),
  setStatus: (status) => set({ status }),
}));
