"use client";

import { useFormatter, useTranslations } from "next-intl";

import type { SlideComponent } from "@/lib/slides";
import { useSessionStore } from "@/store/session-store";

const DEFAULT_STEP = 100;

// Live scoreboard rendered inside a slide during a session. Rows come from the
// session roster, so question points (folded in on reveal) and manual host
// adjustments both show up. When `onAdjustScore` is provided (host view only),
// each row gets +/- buttons that add or remove `component.step` points.
export function Scoreboard({
  component,
  onAdjustScore,
}: {
  component: SlideComponent;
  onAdjustScore?: (participantId: string, delta: number) => void;
}) {
  const t = useTranslations("session");
  const format = useFormatter();
  const participants = useSessionStore((s) => s.participants);

  const step =
    typeof component.step === "number" && component.step > 0 ? component.step : DEFAULT_STEP;
  const rows = [...participants].sort(
    (a, b) => b.score - a.score || a.name.localeCompare(b.name),
  );

  return (
    <div className="flex h-full w-full flex-col gap-1.5 overflow-y-auto rounded bg-white/80 p-2">
      <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">
        {t("scoreboard")}
      </span>
      {rows.length === 0 ? (
        <p className="text-xs text-gray-500">{t("noPlayers")}</p>
      ) : (
        <ol className="flex flex-col gap-1">
          {rows.map((row, i) => (
            <li
              key={row.id}
              className="flex items-center justify-between gap-2 rounded bg-gray-100 px-2 py-1 text-sm"
            >
              <span className="flex min-w-0 items-center gap-2">
                <span className="w-4 shrink-0 text-gray-500">{i + 1}</span>
                <span className="truncate">{row.name}</span>
              </span>
              <span className="flex shrink-0 items-center gap-1">
                {onAdjustScore && (
                  <button
                    type="button"
                    onClick={() => onAdjustScore(row.id, -step)}
                    aria-label={t("removePoints", { points: step, name: row.name })}
                    className="h-5 w-5 rounded border border-gray-300 bg-white text-xs leading-none text-gray-700 hover:bg-gray-50"
                  >
                    −
                  </button>
                )}
                <span className="min-w-8 text-right tabular-nums">
                  {format.number(row.score)}
                </span>
                {onAdjustScore && (
                  <button
                    type="button"
                    onClick={() => onAdjustScore(row.id, step)}
                    aria-label={t("addPoints", { points: step, name: row.name })}
                    className="h-5 w-5 rounded border border-gray-300 bg-white text-xs leading-none text-gray-700 hover:bg-gray-50"
                  >
                    +
                  </button>
                )}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
