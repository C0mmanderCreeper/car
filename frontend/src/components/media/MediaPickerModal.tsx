"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";

import type { MediaAsset, MediaKind } from "@/lib/media";

import { MediaLibrary } from "./MediaLibrary";

type Props = {
  // Restrict the picker to one media kind (e.g. only images for an image
  // component). Omit to allow any.
  accept?: MediaKind;
  onSelect: (asset: MediaAsset) => void;
  onClose: () => void;
};

export function MediaPickerModal({ accept, onSelect, onClose }: Props) {
  const t = useTranslations("media");

  // Close on Escape.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("pickerTitle")}
        className="flex h-[80vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b p-3">
          <h2 className="text-sm font-semibold text-gray-900">{t("pickerTitle")}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className="rounded p-1 text-gray-500 hover:bg-gray-100"
          >
            ✕
          </button>
        </header>
        <div className="min-h-0 flex-1">
          <MediaLibrary
            accept={accept}
            onSelect={(asset) => {
              onSelect(asset);
              onClose();
            }}
          />
        </div>
      </div>
    </div>
  );
}
