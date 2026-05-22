"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { MediaLibrary } from "@/components/media/MediaLibrary";

export default function MediaPage() {
  const t = useTranslations("media");
  const router = useRouter();

  return (
    <main className="flex h-screen flex-col">
      <header className="flex items-center gap-3 border-b bg-white p-3">
        <button
          type="button"
          onClick={() => router.push("/dashboard")}
          aria-label={t("back")}
          className="rounded p-1.5 text-gray-700 hover:bg-gray-100"
        >
          <span aria-hidden="true">←</span>
        </button>
        <h1 className="text-lg font-semibold text-gray-900">{t("title")}</h1>
      </header>
      <div className="min-h-0 flex-1">
        <MediaLibrary />
      </div>
    </main>
  );
}
