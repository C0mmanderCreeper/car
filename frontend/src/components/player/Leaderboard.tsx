"use client";

import { useFormatter, useTranslations } from "next-intl";

import type { LeaderboardRow } from "@/lib/session-protocol";

// Ranked score table shown after each question and at the end. `highlightId`
// marks the current player's row so they can spot themselves.
export function Leaderboard({
  rows,
  highlightId,
  limit,
}: {
  rows: LeaderboardRow[];
  highlightId?: string;
  limit?: number;
}) {
  const t = useTranslations("session");
  const format = useFormatter();
  const visible = limit ? rows.slice(0, limit) : rows;

  if (visible.length === 0) {
    return <p className="text-center text-sm text-gray-500">{t("noPlayers")}</p>;
  }

  return (
    <ol className="flex flex-col gap-1.5">
      {visible.map((row, i) => (
        <li
          key={row.id}
          className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm ${
            row.id === highlightId ? "bg-violet-100 font-semibold" : "bg-gray-100"
          }`}
        >
          <span className="flex items-center gap-2">
            <span className="w-5 text-gray-500">{i + 1}</span>
            <span>{row.name}</span>
          </span>
          <span className="tabular-nums">{format.number(row.score)}</span>
        </li>
      ))}
    </ol>
  );
}
