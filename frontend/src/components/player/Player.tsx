"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { ApiError } from "@/lib/api-error";
import { joinByCode } from "@/lib/sessions";
import { useSessionSocket } from "@/lib/use-session-socket";
import { AnswerPanel } from "@/components/player/AnswerPanel";
import { Leaderboard } from "@/components/player/Leaderboard";
import { SlideView, questionComponent } from "@/components/player/SlideView";
import { useSessionStore } from "@/store/session-store";

// ── Join phase ─────────────────────────────────────────────────────────────

export function Player({ code }: { code: string }) {
  const t = useTranslations("session");
  const [name, setName] = useState("");
  const [joined, setJoined] = useState<{ sessionId: string; name: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    const nickname = name.trim();
    if (!nickname) return;
    setJoining(true);
    setError(null);
    try {
      const session = await joinByCode(code);
      setJoined({ sessionId: session.session_id, name: nickname });
    } catch (err) {
      setError(err instanceof ApiError && err.status === 404 ? t("notFound") : t("joinError"));
    } finally {
      setJoining(false);
    }
  }

  if (joined) {
    return <PlayerSession sessionId={joined.sessionId} name={joined.name} />;
  }

  return (
    <main className="mx-auto max-w-md p-8">
      <h1 className="mb-1 text-2xl font-semibold">{t("joinTitle")}</h1>
      <p className="mb-6 text-sm text-gray-600">
        {t("code")}: <span className="font-mono font-semibold">{code}</span>
      </p>
      <form onSubmit={handleJoin} className="flex flex-col gap-3">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={40}
          aria-label={t("nickname")}
          placeholder={t("nickname")}
          className="rounded-lg border border-gray-300 px-4 py-3 focus:border-violet-500 focus:outline-none"
        />
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={joining || !name.trim()}
          className="rounded-lg bg-violet-600 px-4 py-3 font-medium text-white transition hover:bg-violet-700 disabled:opacity-50"
        >
          {joining ? t("joining") : t("join")}
        </button>
      </form>
    </main>
  );
}

// ── Live phase ───────────────────────────────────────────────────────────

function PlayerSession({ sessionId, name }: { sessionId: string; name: string }) {
  const t = useTranslations("session");
  const reset = useSessionStore((s) => s.reset);
  const setRole = useSessionStore((s) => s.setRole);

  useEffect(() => {
    reset();
    setRole("player");
  }, [reset, setRole]);

  const { send } = useSessionSocket({ role: "player", sessionId, name });

  const status = useSessionStore((s) => s.status);
  const connected = useSessionStore((s) => s.connected);
  const slide = useSessionStore((s) => s.slide);
  const isQuestion = useSessionStore((s) => s.isQuestion);
  const participants = useSessionStore((s) => s.participants);
  const results = useSessionStore((s) => s.results);
  const leaderboard = useSessionStore((s) => s.leaderboard);
  const answered = useSessionStore((s) => s.answered);
  const error = useSessionStore((s) => s.error);
  const markAnswered = useSessionStore((s) => s.markAnswered);

  function submit(value: unknown) {
    send({ type: "answer", value });
    markAnswered();
  }

  if (error) {
    return (
      <main className="mx-auto max-w-md p-8">
        <p role="alert" className="text-sm text-red-600">
          {t("connectionLost")}
        </p>
      </main>
    );
  }

  if (status === "ended") {
    return (
      <main className="mx-auto max-w-md p-8">
        <h1 className="mb-4 text-2xl font-semibold">{t("finalResults")}</h1>
        <Leaderboard rows={leaderboard} />
        <p className="mt-6 text-center text-sm text-gray-600">{t("thanks")}</p>
      </main>
    );
  }

  if (!connected || status === "lobby" || status === "idle") {
    return (
      <main className="mx-auto max-w-md p-8 text-center">
        <h1 className="mb-2 text-2xl font-semibold">{t("youreIn", { name })}</h1>
        <p className="text-sm text-gray-600">
          {connected ? t("waitingForHost") : t("connecting")}
        </p>
        <p className="mt-4 text-sm text-gray-500">
          {t("playerCount", { count: participants.length })}
        </p>
      </main>
    );
  }

  // status === "running"
  const question = questionComponent(slide);

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 p-4 sm:p-8">
      {slide && <SlideView slide={slide} />}

      {results ? (
        <div className="flex flex-col gap-3">
          <p className="text-center text-sm font-medium text-gray-700">{t("answerReveal")}</p>
          <Leaderboard rows={results.leaderboard} limit={5} />
        </div>
      ) : isQuestion && question ? (
        <AnswerPanel
          component={question}
          answered={answered}
          disabled={answered}
          onSubmit={submit}
        />
      ) : (
        <p className="text-center text-sm text-gray-600">{t("watchHost")}</p>
      )}
    </main>
  );
}
