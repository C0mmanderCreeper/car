"use client";

import { type Editor, Extension } from "@tiptap/core";
import { Color } from "@tiptap/extension-color";
import { FontFamily } from "@tiptap/extension-font-family";
import { TextAlign } from "@tiptap/extension-text-align";
import { TextStyle } from "@tiptap/extension-text-style";
import { EditorContent, useEditor } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { createPortal } from "react-dom";

import { type SlideComponent, useQuizStore } from "@/store/quiz-store";

// ── Custom font-size extension ────────────────────────────────────────────
// TipTap doesn't ship a fontSize extension, but TextStyle exposes a global
// attribute hook we can extend. This adds a `fontSize` attribute to the
// textStyle mark and two commands to set/unset it.

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    fontSize: {
      setFontSize: (size: string) => ReturnType;
      unsetFontSize: () => ReturnType;
    };
  }
}

const FontSize = Extension.create({
  name: "fontSize",
  addGlobalAttributes() {
    return [
      {
        types: ["textStyle"],
        attributes: {
          fontSize: {
            default: null,
            parseHTML: (el: HTMLElement) =>
              el.style.fontSize?.replace(/['"]/g, "") || null,
            renderHTML: (attrs: { fontSize?: string | null }) => {
              if (!attrs.fontSize) return {};
              return { style: `font-size: ${attrs.fontSize}` };
            },
          },
        },
      },
    ];
  },
  addCommands() {
    return {
      setFontSize:
        (size: string) =>
        ({ chain }) =>
          chain().setMark("textStyle", { fontSize: size }).run(),
      unsetFontSize:
        () =>
        ({ chain }) =>
          chain()
            .setMark("textStyle", { fontSize: null })
            .removeEmptyTextStyle()
            .run(),
    };
  },
});

// ── Static option lists for the toolbar ───────────────────────────────────

const FONT_OPTIONS: ReadonlyArray<{ value: string; labelKey: string }> = [
  { value: "", labelKey: "fontOption.default" },
  { value: "system-ui, sans-serif", labelKey: "fontOption.sans" },
  { value: "Georgia, serif", labelKey: "fontOption.serif" },
  { value: "Menlo, ui-monospace, monospace", labelKey: "fontOption.mono" },
];

type AlignValue = "left" | "center" | "right" | "justify";

const ALIGN_OPTIONS: ReadonlyArray<{
  value: AlignValue;
  iconPath: string;
  labelKey: string;
}> = [
  { value: "left", iconPath: "M1 2h12M1 5h8M1 8h12M1 11h6", labelKey: "align.left" },
  { value: "center", iconPath: "M1 2h12M3 5h8M1 8h12M4 11h6", labelKey: "align.center" },
  { value: "right", iconPath: "M1 2h12M5 5h8M1 8h12M7 11h6", labelKey: "align.right" },
  { value: "justify", iconPath: "M1 2h12M1 5h12M1 8h12M1 11h12", labelKey: "align.justify" },
];

type ToolbarCoords = { top: number; left: number };

// Compute the viewport position above the current selection. Returns null for
// an empty (collapsed) selection so the toolbar hides.
function selectionCoords(editor: Editor): ToolbarCoords | null {
  const { from, to } = editor.state.selection;
  if (from === to) return null;
  try {
    const start = editor.view.coordsAtPos(from);
    const end = editor.view.coordsAtPos(to);
    return {
      top: Math.min(start.top, end.top),
      left: (start.left + end.left) / 2,
    };
  } catch {
    return null;
  }
}

// ── Editor ────────────────────────────────────────────────────────────────

export function TextEditor({ component }: { component: SlideComponent }) {
  const t = useTranslations("editor.properties");
  const updateComponent = useQuizStore((s) => s.updateComponent);
  const setEditing = useQuizStore((s) => s.setEditingComponent);

  // Floating-toolbar position (viewport coordinates from coordsAtPos).
  // Rendered via a React portal to <body> and positioned `fixed`: react-rnd
  // wraps each component in a CSS `transform`, which would otherwise become
  // the containing block for a `fixed` child and throw off the coordinates.
  // A portal escapes that transform. (We avoid TipTap's Tippy BubbleMenu,
  // which relocates its node imperatively and crashes on unmount.)
  const [coords, setCoords] = useState<ToolbarCoords | null>(null);

  const initialContent =
    typeof component.content === "string" && component.content !== ""
      ? component.content
      : "<p></p>";

  const editor = useEditor({
    // Defer first render to the client; avoids SSR hydration DOM mismatches.
    immediatelyRender: false,
    extensions: [
      StarterKit,
      TextStyle,
      FontFamily,
      FontSize,
      Color,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
    ],
    content: initialContent,
    autofocus: "end",
    editorProps: {
      attributes: {
        class:
          "outline-none h-full w-full overflow-hidden break-words p-2 text-gray-900",
      },
      handleKeyDown: (_view, event) => {
        if (event.key === "Escape") {
          setEditing(null);
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: e }) => {
      updateComponent(component.id, { content: e.getHTML() });
      setCoords(selectionCoords(e));
    },
    onSelectionUpdate: ({ editor: e }) => {
      setCoords(selectionCoords(e));
    },
  });

  if (!editor) return null;

  const currentFontFamily =
    (editor.getAttributes("textStyle").fontFamily as string | undefined) ?? "";
  const currentFontSizeRaw =
    (editor.getAttributes("textStyle").fontSize as string | undefined) ?? "";
  const currentFontSize = parseInt(currentFontSizeRaw, 10) || 16;
  const currentColor =
    (editor.getAttributes("textStyle").color as string | undefined) ?? "#000000";

  return (
    <>
      <EditorContent editor={editor} className="h-full w-full" />
      {coords &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed z-50 flex items-center gap-1 rounded border border-gray-300 bg-white p-1 shadow-lg"
            style={{
              top: coords.top,
              left: coords.left,
              transform: "translate(-50%, calc(-100% - 8px))",
            }}
          >
          <select
            value={currentFontFamily}
            onChange={(e) => {
              const v = e.target.value;
              if (v) editor.chain().focus().setFontFamily(v).run();
              else editor.chain().focus().unsetFontFamily().run();
            }}
            aria-label={t("font")}
            className="rounded border border-gray-300 p-1 text-xs"
          >
            {FONT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {t(opt.labelKey)}
              </option>
            ))}
          </select>

          <input
            type="number"
            value={currentFontSize}
            min={8}
            max={200}
            onChange={(e) =>
              editor.chain().focus().setFontSize(`${e.target.value}px`).run()
            }
            aria-label={t("fontSize")}
            className="w-14 rounded border border-gray-300 p-1 text-xs"
          />

          <label
            className="relative h-6 w-6 cursor-pointer overflow-hidden rounded border border-gray-300"
            style={{ background: currentColor }}
            title={t("textColor")}
          >
            <input
              type="color"
              value={
                /^#[0-9a-fA-F]{6}$/.test(currentColor) ? currentColor : "#000000"
              }
              onChange={(e) =>
                editor.chain().focus().setColor(e.target.value).run()
              }
              aria-label={t("textColor")}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </label>

          <div
            role="group"
            aria-label={t("alignment")}
            className="ml-1 inline-flex divide-x divide-gray-300 overflow-hidden rounded border border-gray-300"
          >
            {ALIGN_OPTIONS.map((opt) => {
              const isActive = editor.isActive({ textAlign: opt.value });
              const label = t(opt.labelKey);
              return (
                <button
                  key={opt.value}
                  type="button"
                  // preventDefault on mousedown stops the button from stealing
                  // focus from the editor, so the selection range survives the
                  // click. Selects/inputs don't get this — their native click
                  // behavior depends on the default mousedown.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() =>
                    editor.chain().focus().setTextAlign(opt.value).run()
                  }
                  aria-pressed={isActive}
                  aria-label={label}
                  title={label}
                  className={`flex items-center justify-center px-1.5 py-1 transition ${
                    isActive
                      ? "bg-violet-100 text-violet-700"
                      : "bg-white text-gray-700 hover:bg-gray-50"
                  }`}
                >
                  <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                    <path
                      d={opt.iconPath}
                      stroke="currentColor"
                      strokeWidth="1.5"
                      fill="none"
                    />
                  </svg>
                </button>
              );
            })}
          </div>
          </div>,
          document.body,
        )}
    </>
  );
}
