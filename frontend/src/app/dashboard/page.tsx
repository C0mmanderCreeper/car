"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { ApiError } from "@/lib/api-error";
import { createQuiz, deleteQuiz, listQuizzes, type QuizSummary } from "@/lib/quizzes";

type LoadState =
  | { kind: "loading" }
  | { kind: "ready"; quizzes: QuizSummary[] }
  | { kind: "error" };

export default function DashboardPage() {
  const t = useTranslations("dashboard");
  const tErrors = useTranslations("auth.errors");
  const router = useRouter();

  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [actionError, setActionError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    let cancelled = false;
    listQuizzes()
      .then((quizzes) => {
        if (!cancelled) setState({ kind: "ready", quizzes });
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          router.push("/login");
          return;
        }
        setState({ kind: "error" });
      });
    return () => {
      cancelled = true;
    };
    // Fetch once on mount. Next.js's router is stable in production, but
    // referencing it in deps causes test mocks (which return a fresh object
    // per render) to retrigger the effect on every state change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onCreate() {
    setCreating(true);
    setActionError(null);
    try {
      const quiz = await createQuiz(t("untitled"));
      router.push(`/editor/${quiz.id}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.push("/login");
        return;
      }
      setActionError(tErrors("unknown"));
      setCreating(false);
    }
  }

  async function onDelete(id: string) {
    if (state.kind !== "ready") return;
    const previous = state.quizzes;
    setState({ kind: "ready", quizzes: previous.filter((q) => q.id !== id) });
    setActionError(null);
    try {
      await deleteQuiz(id);
    } catch {
      setState({ kind: "ready", quizzes: previous });
      setActionError(tErrors("unknown"));
    }
  }

  return (
    <main className="mx-auto max-w-3xl p-8">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <div className="flex items-center gap-2">
          <Link href="/media" className="border border-gray-300 px-4 py-2 text-sm hover:bg-gray-50">
            {t("media")}
          </Link>
          <button
            onClick={onCreate}
            disabled={creating}
            className="bg-black px-4 py-2 text-white disabled:opacity-50"
          >
            {creating ? t("creating") : t("create")}
          </button>
        </div>
      </div>

      {actionError !== null && (
        <p role="alert" className="mb-4 text-sm text-red-600">
          {actionError}
        </p>
      )}

      {state.kind === "loading" && <p className="text-sm text-gray-600">{t("loading")}</p>}

      {state.kind === "error" && (
        <p role="alert" className="text-sm text-red-600">
          {t("loadError")}
        </p>
      )}

      {state.kind === "ready" && state.quizzes.length === 0 && (
        <p className="text-sm text-gray-600">{t("empty")}</p>
      )}

      {state.kind === "ready" && state.quizzes.length > 0 && (
        <ul className="grid gap-2">
          {state.quizzes.map((quiz) => (
            <li key={quiz.id} className="flex items-center justify-between border p-3">
              <Link href={`/editor/${quiz.id}`} className="flex-1 font-medium">
                {quiz.title}
              </Link>
              <button
                onClick={() => onDelete(quiz.id)}
                aria-label={t("deleteLabel", { title: quiz.title })}
                className="text-sm text-red-600"
              >
                {t("delete")}
              </button>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
