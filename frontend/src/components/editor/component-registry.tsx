"use client";

import { useTranslations } from "next-intl";

import { COMPONENT_DEFAULTS } from "./component-defaults";
import { TextEditor } from "./TextEditor";
import type { MediaKind } from "@/lib/media";
import type { ComponentType, SlideComponent } from "@/lib/slides";
import { useQuizStore } from "@/store/quiz-store";

// ─── Field schema ────────────────────────────────────────────────────────
// A `FieldDef` describes one editable property in the right-side panel.
// Adding a new property to a component = adding an entry to its `fields`
// array. Adding a new *kind* of property = adding a variant here and a
// matching renderer in SidePanel.

export type IconName = "alignLeft" | "alignCenter" | "alignRight" | "alignJustify";

export type FieldDef =
  | { kind: "text"; key: string; labelKey: string; rows?: number }
  | { kind: "url"; key: string; labelKey: string }
  // A "Choose from media library" picker that writes the selected asset's raw
  // URL into `key`. `accept` filters the picker to one media kind.
  | { kind: "media"; key: string; labelKey: string; accept: MediaKind }
  | { kind: "number"; key: string; labelKey: string; min?: number; max?: number }
  | {
      kind: "color";
      key: string;
      labelKey: string;
      // `null` represents "no color"; rendered as a slashed swatch.
      swatches?: ReadonlyArray<string | null>;
    }
  | { kind: "options"; optionsKey: string; correctKey: string; labelKey: string }
  | {
      kind: "select";
      key: string;
      labelKey: string;
      options: ReadonlyArray<{ value: string; labelKey: string }>;
    }
  | {
      kind: "buttonGroup";
      key: string;
      labelKey: string;
      options: ReadonlyArray<{ value: string; labelKey: string; icon?: IconName }>;
    };

export const DEFAULT_COLOR_SWATCHES: ReadonlyArray<string | null> = [
  null,
  "#ffffff",
  "#fde68a",
  "#fecaca",
  "#bbf7d0",
  "#bfdbfe",
  "#e9d5ff",
  "#1f2937",
];

// Reusable field shared by any component that wants a background.
export const BACKGROUND_COLOR_FIELD: FieldDef = {
  kind: "color",
  key: "backgroundColor",
  labelKey: "background",
};

// ─── Canvas renderers ────────────────────────────────────────────────────

function isHttpUrl(value: unknown): value is string {
  return typeof value === "string" && /^(https?:|blob:|data:)/.test(value);
}

function TextRenderer({ component }: { component: SlideComponent }) {
  // Double-click on the canvas wrapper sets editingComponentId. While that
  // matches this component, mount the TipTap editor in place of the static
  // HTML view; the BubbleMenu inside it is the floating toolbar.
  const editingId = useQuizStore((s) => s.editingComponentId);
  if (editingId === component.id) {
    return <TextEditor component={component} />;
  }

  const html = typeof component.content === "string" ? component.content : "";
  // Content comes from TipTap (HTML) or, for legacy / fresh components, plain
  // text — both work via dangerouslySetInnerHTML since plain text is a valid
  // HTML subset. The HTML originates from TipTap on the client, so it's
  // limited to TipTap's whitelist of marks/nodes; if user-pasted HTML becomes
  // a concern, sanitize here.
  return (
    <div
      className="h-full w-full overflow-hidden break-words p-2 text-gray-900 [&_p]:m-0"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

function ImageRenderer({ component }: { component: SlideComponent }) {
  const t = useTranslations("editor");
  if (isHttpUrl(component.src)) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={component.src as string}
        alt=""
        className="h-full w-full object-cover"
        draggable={false}
      />
    );
  }
  return (
    <div className="flex h-full w-full items-center justify-center bg-gray-100 text-xs text-gray-500">
      {t("imageEmpty")}
    </div>
  );
}

function VideoRenderer({ component }: { component: SlideComponent }) {
  const t = useTranslations("editor");
  if (isHttpUrl(component.src)) {
    return (
      <video
        src={component.src as string}
        className="h-full w-full bg-black object-cover"
        controls={false}
        muted
      />
    );
  }
  return (
    <div className="flex h-full w-full items-center justify-center bg-gray-200 text-xs text-gray-600">
      {t("videoEmpty")}
    </div>
  );
}

function AudioRenderer({ component }: { component: SlideComponent }) {
  const t = useTranslations("editor");
  if (isHttpUrl(component.src)) {
    return (
      <div className="flex h-full w-full items-center bg-gray-100 px-2">
        <audio src={component.src as string} controls className="w-full" />
      </div>
    );
  }
  return (
    <div className="flex h-full w-full items-center justify-center bg-gray-100 text-xs text-gray-500">
      {t("audioEmpty")}
    </div>
  );
}

function SingleChoiceRenderer({ component }: { component: SlideComponent }) {
  const options = Array.isArray(component.options) ? component.options : [];
  const correctIndex = typeof component.correct === "number" ? component.correct : -1;
  return (
    <div className="flex h-full w-full flex-col gap-1.5 p-2">
      {options.map((opt, i) => {
        const label = typeof opt === "string" ? opt : "";
        const isCorrect = i === correctIndex;
        return (
          <div
            key={i}
            className={`flex items-center rounded border px-2 py-1 text-sm ${
              isCorrect ? "border-emerald-400 bg-emerald-50" : "border-gray-300 bg-white"
            }`}
          >
            {label}
          </div>
        );
      })}
    </div>
  );
}

function ScoreboardRenderer() {
  const t = useTranslations("editor.components.label");
  // Editor-only placeholder: live player rows only exist during a session, so
  // the canvas shows the heading plus skeleton rows to convey size and layout.
  return (
    <div className="flex h-full w-full flex-col gap-1.5 overflow-hidden rounded bg-white/80 p-2">
      <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">
        {t("scoreboard")}
      </span>
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="flex items-center justify-between rounded bg-gray-100 px-2 py-1.5"
        >
          <span aria-hidden="true" className="h-2 w-20 rounded bg-gray-300" />
          <span aria-hidden="true" className="h-2 w-8 rounded bg-gray-300" />
        </div>
      ))}
    </div>
  );
}

function FallbackRenderer({ component }: { component: SlideComponent }) {
  return (
    <div className="flex h-full w-full items-center justify-center bg-gray-100 text-xs text-gray-500">
      {component.type}
    </div>
  );
}

// ─── Component definitions ───────────────────────────────────────────────

export type ComponentDef = {
  type: ComponentType;
  defaults: { w: number; h: number; data: Record<string, unknown> };
  fields: ReadonlyArray<FieldDef>;
  render: (component: SlideComponent) => JSX.Element;
};

export const COMPONENT_REGISTRY: Record<ComponentType, ComponentDef> = {
  text: {
    type: "text",
    defaults: COMPONENT_DEFAULTS.text,
    // Per-selection styling (font, size, color, alignment) lives in the
    // floating BubbleMenu inside TextEditor — the side panel only owns
    // whole-component properties.
    fields: [BACKGROUND_COLOR_FIELD],
    render: (c) => <TextRenderer component={c} />,
  },
  image: {
    type: "image",
    defaults: COMPONENT_DEFAULTS.image,
    fields: [
      { kind: "media", key: "src", labelKey: "media", accept: "image" },
      { kind: "url", key: "src", labelKey: "src" },
    ],
    render: (c) => <ImageRenderer component={c} />,
  },
  video: {
    type: "video",
    defaults: COMPONENT_DEFAULTS.video,
    fields: [
      { kind: "media", key: "src", labelKey: "media", accept: "video" },
      { kind: "url", key: "src", labelKey: "src" },
    ],
    render: (c) => <VideoRenderer component={c} />,
  },
  audio: {
    type: "audio",
    defaults: COMPONENT_DEFAULTS.audio,
    fields: [
      { kind: "media", key: "src", labelKey: "media", accept: "audio" },
      { kind: "url", key: "src", labelKey: "src" },
    ],
    render: (c) => <AudioRenderer component={c} />,
  },
  single_choice: {
    type: "single_choice",
    defaults: COMPONENT_DEFAULTS.single_choice,
    fields: [
      { kind: "options", optionsKey: "options", correctKey: "correct", labelKey: "options" },
      { kind: "number", key: "points", labelKey: "points", min: 0 },
      { kind: "number", key: "timer", labelKey: "timer", min: 0 },
      BACKGROUND_COLOR_FIELD,
    ],
    render: (c) => <SingleChoiceRenderer component={c} />,
  },
  multiple_choice: {
    type: "multiple_choice",
    defaults: COMPONENT_DEFAULTS.multiple_choice,
    fields: [
      { kind: "number", key: "points", labelKey: "points", min: 0 },
      { kind: "number", key: "timer", labelKey: "timer", min: 0 },
    ],
    render: (c) => <FallbackRenderer component={c} />,
  },
  free_text: {
    type: "free_text",
    defaults: COMPONENT_DEFAULTS.free_text,
    fields: [
      { kind: "text", key: "answer", labelKey: "content" },
      { kind: "number", key: "points", labelKey: "points", min: 0 },
      { kind: "number", key: "timer", labelKey: "timer", min: 0 },
    ],
    render: (c) => <FallbackRenderer component={c} />,
  },
  timer: {
    type: "timer",
    defaults: COMPONENT_DEFAULTS.timer,
    fields: [{ kind: "number", key: "seconds", labelKey: "timer", min: 0 }],
    render: (c) => <FallbackRenderer component={c} />,
  },
  info: {
    type: "info",
    defaults: COMPONENT_DEFAULTS.info,
    fields: [BACKGROUND_COLOR_FIELD],
    render: (c) => <TextRenderer component={c} />,
  },
  scoreboard: {
    type: "scoreboard",
    defaults: COMPONENT_DEFAULTS.scoreboard,
    fields: [
      { kind: "number", key: "step", labelKey: "step", min: 1 },
      BACKGROUND_COLOR_FIELD,
    ],
    render: () => <ScoreboardRenderer />,
  },
};

export function ComponentRenderer({ component }: { component: SlideComponent }) {
  const def = COMPONENT_REGISTRY[component.type];
  if (!def) return <FallbackRenderer component={component} />;
  return def.render(component);
}
