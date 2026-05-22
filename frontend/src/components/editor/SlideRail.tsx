"use client";

import { useTranslations } from "next-intl";

import { CANVAS_HEIGHT, CANVAS_WIDTH, useQuizStore } from "@/store/quiz-store";

const THUMB_WIDTH = 168;
const THUMB_HEIGHT = (THUMB_WIDTH * CANVAS_HEIGHT) / CANVAS_WIDTH;

export function SlideRail() {
  const t = useTranslations("editor.slides");
  const slides = useQuizStore((s) => s.slides);
  const activeSlideId = useQuizStore((s) => s.activeSlideId);
  const selectSlide = useQuizStore((s) => s.selectSlide);
  const addSlide = useQuizStore((s) => s.addSlide);
  const deleteSlide = useQuizStore((s) => s.deleteSlide);

  const scale = THUMB_WIDTH / CANVAS_WIDTH;

  return (
    <aside className="flex w-56 flex-col gap-3 border-r bg-gray-50 p-3 overflow-y-auto">
      <h2 className="sr-only">{t("title")}</h2>
      {slides.map((slide, index) => {
        const n = index + 1;
        const isActive = slide.id === activeSlideId;
        return (
          <div key={slide.id} className="group relative">
            <button
              type="button"
              onClick={() => selectSlide(slide.id)}
              aria-label={t("selectLabel", { n })}
              aria-current={isActive ? "true" : undefined}
              className={`block w-full overflow-hidden rounded border text-left transition ${
                isActive ? "border-violet-500 ring-2 ring-violet-400" : "border-gray-300"
              }`}
            >
              <div className="flex items-center justify-between px-2 py-1 text-xs text-gray-600">
                <span>{n}</span>
              </div>
              <div
                className="relative"
                style={{
                  width: THUMB_WIDTH,
                  height: THUMB_HEIGHT,
                  background: slide.background,
                }}
              >
                <div
                  className="absolute left-0 top-0 origin-top-left"
                  style={{
                    width: CANVAS_WIDTH,
                    height: CANVAS_HEIGHT,
                    transform: `scale(${scale})`,
                  }}
                >
                  {slide.components.map((c) => (
                    <div
                      key={c.id}
                      className="absolute rounded bg-violet-300/60"
                      style={{ left: c.x, top: c.y, width: c.w, height: c.h }}
                    />
                  ))}
                </div>
              </div>
            </button>
            {slides.length > 1 && (
              <button
                type="button"
                onClick={() => deleteSlide(slide.id)}
                aria-label={t("deleteLabel", { n })}
                className="absolute right-1 top-1 hidden rounded bg-white px-1.5 py-0.5 text-xs text-red-600 shadow group-hover:block"
              >
                ×
              </button>
            )}
          </div>
        );
      })}
      <button
        type="button"
        onClick={addSlide}
        className="block w-full rounded border border-dashed border-gray-400 py-3 text-center text-sm text-gray-600 hover:bg-gray-100"
      >
        + {t("add")}
      </button>
    </aside>
  );
}
