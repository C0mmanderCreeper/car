"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

// A read-only, copyable join URL for the host lobby. The origin is resolved
// after mount so server and first client render agree (no hydration mismatch).
export function JoinLink({ code }: { code: string }) {
  const t = useTranslations("session");
  const [origin, setOrigin] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const url = `${origin}/play/${code}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable (insecure context / denied) — the input is
      // still selectable so the host can copy manually.
    }
  }

  return (
    <div className="mx-auto mb-6 flex max-w-md items-center gap-2">
      <input
        readOnly
        value={url}
        aria-label={t("joinLink")}
        onFocus={(e) => e.target.select()}
        className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700"
      />
      <button
        type="button"
        onClick={copy}
        aria-live="polite"
        className="shrink-0 rounded-lg border px-3 py-2 text-sm font-medium transition hover:bg-gray-100"
      >
        {copied ? t("copied") : t("copyLink")}
      </button>
    </div>
  );
}
