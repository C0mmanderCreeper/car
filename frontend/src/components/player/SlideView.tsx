"use client";

import { useTranslations } from "next-intl";

import type { SlideComponent, Slide } from "@/lib/slides";
import { Scoreboard } from "@/components/player/Scoreboard";
import { CANVAS_HEIGHT, CANVAS_WIDTH } from "@/store/quiz-store";

// Read-only slide renderer shared by the host stage and the player screen.
// Components are positioned as percentages of the 960×540 canvas, so the whole
// slide scales with its container while preserving layout (16:9).

function isHttpUrl(value: unknown): value is string {
  return typeof value === "string" && /^(https?:|blob:|data:)/.test(value);
}

function optionLetter(index: number): string {
  return String.fromCharCode(65 + index);
}

function ComponentView({
  component,
  onAdjustScore,
}: {
  component: SlideComponent;
  onAdjustScore?: (participantId: string, delta: number) => void;
}) {
  const t = useTranslations("session");

  switch (component.type) {
    case "text":
    case "info":
      return (
        <div
          className="h-full w-full overflow-hidden break-words p-1 text-gray-900 [&_p]:m-0"
          dangerouslySetInnerHTML={{
            __html: typeof component.content === "string" ? component.content : "",
          }}
        />
      );
    case "image":
      return isHttpUrl(component.src) ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={component.src} alt="" className="h-full w-full object-contain" />
      ) : null;
    case "video":
      return isHttpUrl(component.src) ? (
        <video src={component.src} controls className="h-full w-full bg-black object-contain" />
      ) : null;
    case "audio":
      return isHttpUrl(component.src) ? (
        <div className="flex h-full w-full items-center">
          <audio src={component.src} controls className="w-full" />
        </div>
      ) : null;
    case "single_choice":
    case "multiple_choice": {
      const options = Array.isArray(component.options) ? component.options : [];
      return (
        <div className="flex h-full w-full flex-col justify-center gap-1.5">
          {options.map((opt, i) => (
            <div
              key={i}
              className="flex items-center gap-2 rounded border border-gray-300 bg-white/90 px-2 py-1 text-sm"
            >
              <span className="font-semibold text-violet-600">{optionLetter(i)}</span>
              <span>{typeof opt === "string" ? opt : ""}</span>
            </div>
          ))}
        </div>
      );
    }
    case "free_text":
      return (
        <div className="flex h-full w-full items-center justify-center rounded border border-dashed border-gray-300 text-xs text-gray-500">
          {t("freeTextPrompt")}
        </div>
      );
    case "scoreboard":
      return <Scoreboard component={component} onAdjustScore={onAdjustScore} />;
    case "timer":
      return (
        <div className="flex h-full w-full items-center justify-center rounded bg-gray-900 text-sm font-semibold text-white">
          {typeof component.seconds === "number" ? component.seconds : 0}
        </div>
      );
    default:
      return null;
  }
}

export function SlideView({
  slide,
  className,
  onAdjustScore,
}: {
  slide: Slide;
  className?: string;
  // Host-only: enables the +/- controls on scoreboard components.
  onAdjustScore?: (participantId: string, delta: number) => void;
}) {
  return (
    <div
      className={`relative aspect-video w-full overflow-hidden rounded-lg border ${className ?? ""}`}
      style={{ backgroundColor: slide.background || "#ffffff" }}
    >
      {slide.components.map((component) => (
        <div
          key={component.id}
          className="absolute"
          style={{
            left: `${(component.x / CANVAS_WIDTH) * 100}%`,
            top: `${(component.y / CANVAS_HEIGHT) * 100}%`,
            width: `${(component.w / CANVAS_WIDTH) * 100}%`,
            height: `${(component.h / CANVAS_HEIGHT) * 100}%`,
          }}
        >
          <ComponentView component={component} onAdjustScore={onAdjustScore} />
        </div>
      ))}
    </div>
  );
}

// Finds the first scorable component on a slide (the one players answer).
export function questionComponent(slide: Slide | null): SlideComponent | null {
  if (!slide) return null;
  return (
    slide.components.find((c) =>
      ["single_choice", "multiple_choice", "free_text"].includes(c.type),
    ) ?? null
  );
}
