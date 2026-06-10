"use client";

import { useDraggable } from "@dnd-kit/core";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { ApiError } from "@/lib/api-error";
import { updateQuizTitle } from "@/lib/quizzes";
import { createSession } from "@/lib/sessions";
import { saveSlides } from "@/lib/slides";
import { type ComponentType, useQuizStore } from "@/store/quiz-store";

type InsertKey =
  | "text"
  | "image"
  | "video"
  | "audio"
  | "question"
  | "timer"
  | "scoreboard";

const PALETTE: ReadonlyArray<{ type: ComponentType; labelKey: InsertKey }> = [
  { type: "text", labelKey: "text" },
  { type: "image", labelKey: "image" },
  { type: "video", labelKey: "video" },
  { type: "audio", labelKey: "audio" },
  { type: "single_choice", labelKey: "question" },
  { type: "timer", labelKey: "timer" },
  { type: "scoreboard", labelKey: "scoreboard" },
];

function PaletteButton({ type, label }: { type: ComponentType; label: string }) {
  const addComponent = useQuizStore((s) => s.addComponent);
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `palette-${type}`,
    data: { type },
  });

  const style: React.CSSProperties = transform
    ? {
        transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
        zIndex: 50,
      }
    : {};

  return (
    <button
      ref={setNodeRef}
      type="button"
      onClick={() => addComponent(type)}
      style={style}
      className={`rounded border px-3 py-1.5 text-sm transition hover:bg-gray-100 ${
        isDragging ? "opacity-60" : ""
      }`}
      aria-label={label}
      {...attributes}
      {...listeners}
    >
      {label}
    </button>
  );
}

function TitleEditor() {
  const t = useTranslations("editor");
  const quizId = useQuizStore((s) => s.quizId);
  const title = useQuizStore((s) => s.title);
  const setTitle = useQuizStore((s) => s.setTitle);

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(title);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (editing) {
      setDraft(title);
      // Defer focus to next tick so the input is mounted.
      queueMicrotask(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    }
  }, [editing, title]);

  async function commit() {
    const next = draft.trim();
    setEditing(false);
    if (!quizId || next === "" || next === title) return;
    setTitle(next);
    try {
      await updateQuizTitle(quizId, next);
    } catch {
      // Title persistence failure is non-blocking; the in-memory title stays
      // and the next Save will retry implicitly when the user edits again.
    }
  }

  function cancel() {
    setDraft(title);
    setEditing(false);
  }

  if (editing) {
    return (
      <input
        ref={inputRef}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          else if (e.key === "Escape") cancel();
        }}
        aria-label={t("editTitle")}
        placeholder={t("titlePlaceholder")}
        className="rounded border border-gray-300 px-2 py-1 text-sm focus:border-violet-500 focus:outline-none"
      />
    );
  }

  return (
    <button
      type="button"
      onClick={() => setEditing(true)}
      aria-label={t("editTitle")}
      className="max-w-[18rem] truncate rounded px-2 py-1 text-left text-sm font-medium text-gray-900 hover:bg-gray-100"
    >
      {title || t("titlePlaceholder")}
    </button>
  );
}

export function Toolbar() {
  const t = useTranslations("editor");
  const tInsert = useTranslations("editor.insert");
  const router = useRouter();

  const quizId = useQuizStore((s) => s.quizId);
  const dirty = useQuizStore((s) => s.dirty);
  const asDocument = useQuizStore((s) => s.asDocument);
  const markSaved = useQuizStore((s) => s.markSaved);

  const [saving, setSaving] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSave() {
    if (!quizId) return;
    setSaving(true);
    setError(null);
    try {
      await saveSlides(quizId, asDocument());
      markSaved();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(t("saveError"));
      } else {
        setError(t("saveError"));
      }
    } finally {
      setSaving(false);
    }
  }

  async function onStartSession() {
    if (!quizId || starting) return;
    setStarting(true);
    setError(null);
    try {
      // Persist the latest canvas first — the session plays the saved quiz.
      await saveSlides(quizId, asDocument());
      markSaved();
      const session = await createSession(quizId);
      router.push(`/host/${session.id}?code=${session.code}`);
    } catch {
      setError(t("startSessionError"));
      setStarting(false);
    }
  }

  const status = saving ? t("saving") : dirty ? t("unsaved") : t("saved");

  return (
    <header className="flex items-center gap-3 border-b bg-white p-3">
      <button
        type="button"
        onClick={() => router.push("/dashboard")}
        aria-label={t("back")}
        className="rounded p-1.5 text-gray-700 hover:bg-gray-100"
      >
        <span aria-hidden="true">←</span>
      </button>

      <TitleEditor />

      <div className="flex flex-wrap gap-1.5">
        {PALETTE.map((entry) => (
          <PaletteButton
            key={entry.type}
            type={entry.type}
            label={tInsert(entry.labelKey)}
          />
        ))}
      </div>

      <div className="ml-auto flex items-center gap-3">
        <span className="text-xs text-gray-500" aria-live="polite">
          {status}
        </span>
        {error !== null && (
          <span role="alert" className="text-xs text-red-600">
            {error}
          </span>
        )}
        <button
          type="button"
          onClick={onSave}
          disabled={saving}
          className="rounded bg-black px-3 py-1.5 text-sm text-white disabled:opacity-50"
        >
          {saving ? t("saving") : t("save")}
        </button>
        <button
          type="button"
          onClick={onStartSession}
          disabled={starting || !quizId}
          className="rounded bg-violet-600 px-3 py-1.5 text-sm text-white transition hover:bg-violet-700 disabled:opacity-50"
        >
          {starting ? t("startingSession") : t("startSession")}
        </button>
      </div>
    </header>
  );
}
