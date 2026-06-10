"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import type { SlideComponent } from "@/lib/slides";

// Kahoot-style accent colors cycled across choice options.
const OPTION_COLORS = [
  "bg-rose-500 hover:bg-rose-600",
  "bg-sky-500 hover:bg-sky-600",
  "bg-amber-500 hover:bg-amber-600",
  "bg-emerald-500 hover:bg-emerald-600",
];

function optionLetter(index: number): string {
  return String.fromCharCode(65 + index);
}

/**
 * Interactive answer controls for the current question, derived from its
 * component. Calls `onSubmit` with the answer value in the shape the backend
 * scores against (index for single, index[] for multiple, string for free).
 */
export function AnswerPanel({
  component,
  answered,
  disabled,
  onSubmit,
}: {
  component: SlideComponent;
  answered: boolean;
  disabled: boolean;
  onSubmit: (value: unknown) => void;
}) {
  const t = useTranslations("session");
  const [selected, setSelected] = useState<number[]>([]);
  const [text, setText] = useState("");

  if (answered) {
    return (
      <p role="status" className="rounded-lg bg-gray-100 p-4 text-center text-sm text-gray-700">
        {t("answerReceived")}
      </p>
    );
  }

  const options = Array.isArray(component.options) ? component.options : [];

  if (component.type === "single_choice") {
    return (
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {options.map((opt, i) => (
          <button
            key={i}
            type="button"
            disabled={disabled}
            onClick={() => onSubmit(i)}
            className={`flex items-center gap-2 rounded-lg px-4 py-4 text-left font-medium text-white transition disabled:opacity-50 ${
              OPTION_COLORS[i % OPTION_COLORS.length]
            }`}
          >
            <span className="font-bold">{optionLetter(i)}</span>
            <span>{typeof opt === "string" ? opt : ""}</span>
          </button>
        ))}
      </div>
    );
  }

  if (component.type === "multiple_choice") {
    const toggle = (i: number) =>
      setSelected((prev) => (prev.includes(i) ? prev.filter((n) => n !== i) : [...prev, i]));
    return (
      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {options.map((opt, i) => {
            const active = selected.includes(i);
            return (
              <button
                key={i}
                type="button"
                aria-pressed={active}
                disabled={disabled}
                onClick={() => toggle(i)}
                className={`flex items-center gap-2 rounded-lg px-4 py-4 text-left font-medium text-white transition disabled:opacity-50 ${
                  OPTION_COLORS[i % OPTION_COLORS.length]
                } ${active ? "ring-4 ring-gray-900/30" : "opacity-80"}`}
              >
                <span className="font-bold">{optionLetter(i)}</span>
                <span>{typeof opt === "string" ? opt : ""}</span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          disabled={disabled || selected.length === 0}
          onClick={() => onSubmit([...selected].sort((a, b) => a - b))}
          className="rounded-lg bg-violet-600 px-4 py-3 font-medium text-white transition hover:bg-violet-700 disabled:opacity-50"
        >
          {t("submitAnswer")}
        </button>
      </div>
    );
  }

  if (component.type === "free_text") {
    return (
      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) onSubmit(text.trim());
        }}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={disabled}
          aria-label={t("yourAnswer")}
          placeholder={t("yourAnswer")}
          className="rounded-lg border border-gray-300 px-4 py-3 focus:border-violet-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={disabled || !text.trim()}
          className="rounded-lg bg-violet-600 px-4 py-3 font-medium text-white transition hover:bg-violet-700 disabled:opacity-50"
        >
          {t("submitAnswer")}
        </button>
      </form>
    );
  }

  return null;
}
