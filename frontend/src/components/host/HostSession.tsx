"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { api } from "@/lib/api";
import { useSessionSocket } from "@/lib/use-session-socket";
import { JoinLink } from "@/components/host/JoinLink";
import { Leaderboard } from "@/components/player/Leaderboard";
import { SlideView, questionComponent } from "@/components/player/SlideView";
import { useAuthStore } from "@/store/auth-store";
import { useSessionStore } from "@/store/session-store";

function optionLetter(index: number): string {
  return String.fromCharCode(65 + index);
}

// Renders a human-readable description of the revealed correct answer.
function CorrectAnswer({ correct, options }: { correct: unknown; options: unknown }) {
  const t = useTranslations("session");
  const list = Array.isArray(options) ? options : [];
  const label = (i: number) =>
    `${optionLetter(i)}${typeof list[i] === "string" ? `. ${list[i]}` : ""}`;

  let text: string;
  if (typeof correct === "number") text = label(correct);
  else if (Array.isArray(correct)) text = correct.map((i) => label(i as number)).join(", ");
  else if (typeof correct === "string") text = correct;
  else return null;

  return (
    <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
      {t("correctAnswer")}: <span className="font-semibold">{text}</span>
    </p>
  );
}

export function HostSession({ sessionId, code }: { sessionId: string; code: string | null }) {
  const t = useTranslations("session");
  const router = useRouter();

  const reset = useSessionStore((s) => s.reset);
  const setRole = useSessionStore((s) => s.setRole);

  // The WebSocket has no 401-retry path of its own, and the access token only
  // lives ~15 minutes — long enough to expire between building a quiz and
  // opening the host view. Hit an authenticated endpoint first so api() can
  // refresh a stale token, then hand the socket the fresh one.
  const [auth, setAuth] = useState<{ status: "loading" | "ready" | "unauth"; token: string | null }>(
    { status: "loading", token: null },
  );

  useEffect(() => {
    reset();
    setRole("host");

    let cancelled = false;
    (async () => {
      try {
        await api("/api/v1/auth/me");
      } catch {
        // Refresh failed (or never logged in) — fall through to whatever is
        // left in the store, which decides "ready" vs "unauth" below.
      }
      if (cancelled) return;
      const token = useAuthStore.getState().accessToken;
      setAuth({ status: token ? "ready" : "unauth", token });
    })();
    return () => {
      cancelled = true;
    };
  }, [reset, setRole]);

  const { send } = useSessionSocket({ role: "host", sessionId, token: auth.token });

  const connected = useSessionStore((s) => s.connected);
  const status = useSessionStore((s) => s.status);
  const participants = useSessionStore((s) => s.participants);
  const slide = useSessionStore((s) => s.slide);
  const index = useSessionStore((s) => s.index);
  const total = useSessionStore((s) => s.total);
  const isQuestion = useSessionStore((s) => s.isQuestion);
  const answerCount = useSessionStore((s) => s.answerCount);
  const results = useSessionStore((s) => s.results);
  const leaderboard = useSessionStore((s) => s.leaderboard);

  if (auth.status === "loading") {
    return (
      <main className="p-8 text-center">
        <p className="text-sm text-gray-600">{t("connecting")}</p>
      </main>
    );
  }

  if (auth.status === "unauth") {
    return (
      <main className="p-8">
        <p role="alert" className="text-sm text-red-600">
          {t("hostAuthRequired")}
        </p>
      </main>
    );
  }

  // ── Lobby ────────────────────────────────────────────────────────────
  if (status === "idle" || status === "lobby") {
    return (
      <main className="mx-auto max-w-2xl p-8 text-center">
        <h1 className="mb-2 text-2xl font-semibold">{t("lobbyTitle")}</h1>
        <p className="mb-1 text-sm text-gray-600">{t("joinPrompt")}</p>
        {code && (
          <>
            <p className="mb-4 font-mono text-5xl font-bold tracking-widest">{code}</p>
            <JoinLink code={code} />
          </>
        )}
        <p className="mb-6 text-sm text-gray-500">
          {t("playerCount", { count: participants.length })}
        </p>
        <ul className="mb-6 flex flex-wrap justify-center gap-2">
          {participants.map((p) => (
            <li key={p.id} className="rounded-full bg-gray-100 px-3 py-1 text-sm">
              {p.name}
            </li>
          ))}
        </ul>
        <button
          type="button"
          disabled={!connected}
          onClick={() => send({ type: "start" })}
          className="rounded-lg bg-violet-600 px-6 py-3 font-medium text-white transition hover:bg-violet-700 disabled:opacity-50"
        >
          {t("start")}
        </button>
      </main>
    );
  }

  // ── Ended ────────────────────────────────────────────────────────────
  if (status === "ended") {
    return (
      <main className="mx-auto max-w-2xl p-8">
        <h1 className="mb-4 text-2xl font-semibold">{t("finalResults")}</h1>
        <Leaderboard rows={leaderboard} />
        <button
          type="button"
          onClick={() => router.push("/dashboard")}
          className="mt-6 rounded-lg border px-4 py-2 text-sm hover:bg-gray-100"
        >
          {t("backToDashboard")}
        </button>
      </main>
    );
  }

  // ── Running ──────────────────────────────────────────────────────────
  const question = questionComponent(slide);
  const isLastSlide = index >= total - 1;

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-4 p-4 sm:p-8">
      <div className="flex items-center justify-between text-sm text-gray-500">
        <span>{t("slideProgress", { current: index + 1, total })}</span>
        {isQuestion && !results && (
          <span aria-live="polite">
            {t("answersIn", { count: answerCount, total: participants.length })}
          </span>
        )}
      </div>

      {slide && (
        <SlideView
          slide={slide}
          onAdjustScore={(participantId, delta) =>
            send({ type: "adjust_score", participantId, delta })
          }
        />
      )}

      {results && (
        <div className="flex flex-col gap-3">
          <CorrectAnswer correct={results.correct} options={question?.options} />
          <Leaderboard rows={results.leaderboard} limit={5} />
        </div>
      )}

      <div className="flex justify-end gap-2">
        {isQuestion && !results && (
          <button
            type="button"
            onClick={() => send({ type: "reveal" })}
            className="rounded-lg border px-4 py-2 text-sm hover:bg-gray-100"
          >
            {t("reveal")}
          </button>
        )}
        <button
          type="button"
          onClick={() => send({ type: "advance" })}
          className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-violet-700"
        >
          {isLastSlide ? t("finish") : t("next")}
        </button>
      </div>
    </main>
  );
}
