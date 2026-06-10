"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  COMPONENT_REGISTRY,
  DEFAULT_COLOR_SWATCHES,
  type FieldDef,
  type IconName,
} from "./component-registry";
import { MediaPickerModal } from "@/components/media/MediaPickerModal";
import { type ComponentType, type SlideComponent, useQuizStore } from "@/store/quiz-store";

const SLIDE_BACKGROUND_SWATCHES = ["#ffffff", "#ede9fe", "#d1fae5", "#dbeafe", "#1f2937"];

const COMPONENT_LABEL_KEYS = {
  text: "text",
  image: "image",
  video: "video",
  audio: "audio",
  single_choice: "single_choice",
  multiple_choice: "multiple_choice",
  free_text: "free_text",
  timer: "timer",
  info: "info",
  scoreboard: "scoreboard",
} as const satisfies Record<ComponentType, string>;

// ─── Generic field renderers ─────────────────────────────────────────────

function TextField({
  component,
  field,
}: {
  component: SlideComponent;
  field: Extract<FieldDef, { kind: "text" }>;
}) {
  const t = useTranslations("editor.properties");
  const update = useQuizStore((s) => s.updateComponent);
  const value = typeof component[field.key] === "string" ? (component[field.key] as string) : "";
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-gray-600">{t(field.labelKey)}</span>
      <textarea
        value={value}
        rows={field.rows ?? 2}
        onChange={(e) => update(component.id, { [field.key]: e.target.value })}
        className="w-full rounded border border-gray-300 p-1.5 text-sm"
      />
    </label>
  );
}

function UrlField({
  component,
  field,
}: {
  component: SlideComponent;
  field: Extract<FieldDef, { kind: "url" }>;
}) {
  const t = useTranslations("editor.properties");
  const update = useQuizStore((s) => s.updateComponent);
  const value = typeof component[field.key] === "string" ? (component[field.key] as string) : "";
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-gray-600">{t(field.labelKey)}</span>
      <input
        type="url"
        value={value}
        placeholder={t("srcPlaceholder")}
        onChange={(e) => update(component.id, { [field.key]: e.target.value })}
        className="w-full rounded border border-gray-300 p-1.5 text-sm"
      />
    </label>
  );
}

function MediaField({
  component,
  field,
}: {
  component: SlideComponent;
  field: Extract<FieldDef, { kind: "media" }>;
}) {
  const t = useTranslations("editor.properties");
  const update = useQuizStore((s) => s.updateComponent);
  const [pickerOpen, setPickerOpen] = useState(false);
  const current = typeof component[field.key] === "string" ? (component[field.key] as string) : "";

  return (
    <div>
      <span className="mb-1 block text-xs text-gray-600">{t(field.labelKey)}</span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          className="rounded border border-gray-300 px-2 py-1.5 text-sm hover:bg-gray-50"
        >
          {current ? t("changeMedia") : t("chooseMedia")}
        </button>
        {current && (
          <button
            type="button"
            onClick={() => update(component.id, { [field.key]: "" })}
            aria-label={t("clearMedia")}
            className="text-xs text-red-600 hover:underline"
          >
            {t("clearMedia")}
          </button>
        )}
      </div>
      {pickerOpen && (
        <MediaPickerModal
          accept={field.accept}
          onSelect={(asset) => update(component.id, { [field.key]: asset.url })}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </div>
  );
}

function NumberField({
  component,
  field,
}: {
  component: SlideComponent;
  field: Extract<FieldDef, { kind: "number" }>;
}) {
  const t = useTranslations("editor.properties");
  const update = useQuizStore((s) => s.updateComponent);
  const raw = component[field.key];
  const value = typeof raw === "number" ? raw : 0;
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-gray-600">{t(field.labelKey)}</span>
      <input
        type="number"
        value={value}
        min={field.min}
        onChange={(e) => update(component.id, { [field.key]: Number(e.target.value) })}
        className="w-full rounded border border-gray-300 p-1.5 text-sm"
      />
    </label>
  );
}

function ColorField({
  component,
  field,
}: {
  component: SlideComponent;
  field: Extract<FieldDef, { kind: "color" }>;
}) {
  const t = useTranslations("editor.properties");
  const update = useQuizStore((s) => s.updateComponent);
  const raw = component[field.key];
  const value: string | null = typeof raw === "string" && raw !== "" ? raw : null;
  const swatches = field.swatches ?? DEFAULT_COLOR_SWATCHES;
  // "Custom" = a value that isn't one of the preset swatches. Visually echoes
  // the current selection so the user can tell their custom pick is live.
  const isCustom = value !== null && !swatches.includes(value);
  return (
    <div>
      <span className="mb-1 block text-xs text-gray-600">{t(field.labelKey)}</span>
      <div className="flex flex-wrap items-center gap-1.5">
        {swatches.map((swatch, i) => {
          const isActive = value === swatch;
          const isNone = swatch === null;
          return (
            <button
              key={i}
              type="button"
              onClick={() => update(component.id, { [field.key]: swatch })}
              aria-pressed={isActive}
              aria-label={isNone ? t("colorNone") : swatch}
              title={isNone ? t("colorNone") : swatch}
              className={`relative h-6 w-6 overflow-hidden rounded-full border ${
                isActive ? "border-violet-500 ring-2 ring-violet-300" : "border-gray-300"
              }`}
              style={isNone ? undefined : { background: swatch }}
            >
              {isNone && (
                <span
                  aria-hidden="true"
                  className="absolute inset-0"
                  style={{
                    background:
                      "linear-gradient(to top right, transparent calc(50% - 1px), #ef4444 calc(50% - 1px), #ef4444 calc(50% + 1px), transparent calc(50% + 1px))",
                  }}
                />
              )}
            </button>
          );
        })}
        <label
          aria-label={t("colorCustom")}
          title={t("colorCustom")}
          className={`relative h-6 w-6 cursor-pointer overflow-hidden rounded-full border ${
            isCustom ? "border-violet-500 ring-2 ring-violet-300" : "border-gray-300"
          }`}
          style={
            isCustom
              ? { background: value as string }
              : {
                  background:
                    "conic-gradient(#ef4444, #f59e0b, #eab308, #22c55e, #06b6d4, #3b82f6, #a855f7, #ec4899, #ef4444)",
                }
          }
        >
          <input
            type="color"
            value={value && /^#[0-9a-fA-F]{6}$/.test(value) ? value : "#000000"}
            onChange={(e) => update(component.id, { [field.key]: e.target.value })}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            aria-label={t("colorCustom")}
          />
        </label>
      </div>
    </div>
  );
}

function OptionsField({
  component,
  field,
}: {
  component: SlideComponent;
  field: Extract<FieldDef, { kind: "options" }>;
}) {
  const t = useTranslations("editor.properties");
  const update = useQuizStore((s) => s.updateComponent);
  const rawOptions = component[field.optionsKey];
  const options = Array.isArray(rawOptions) ? (rawOptions as string[]) : [];
  const rawCorrect = component[field.correctKey];
  const correct = typeof rawCorrect === "number" ? rawCorrect : 0;

  function setOption(i: number, value: string) {
    const next = [...options];
    next[i] = value;
    update(component.id, { [field.optionsKey]: next });
  }

  function removeOption(i: number) {
    const next = options.filter((_, idx) => idx !== i);
    const nextCorrect = correct === i ? 0 : correct > i ? correct - 1 : correct;
    update(component.id, {
      [field.optionsKey]: next,
      [field.correctKey]: nextCorrect,
    });
  }

  function addOption() {
    update(component.id, { [field.optionsKey]: [...options, ""] });
  }

  return (
    <div>
      <span className="mb-1 block text-xs text-gray-600">{t(field.labelKey)}</span>
      <ul className="space-y-1.5">
        {options.map((opt, i) => (
          <li key={i} className="flex items-center gap-2">
            <input
              type="radio"
              name={`${component.id}-${field.correctKey}`}
              checked={correct === i}
              onChange={() => update(component.id, { [field.correctKey]: i })}
              aria-label={t("correct")}
            />
            <input
              value={opt}
              onChange={(e) => setOption(i, e.target.value)}
              aria-label={t("option", { n: i + 1 })}
              className="flex-1 rounded border border-gray-300 p-1.5 text-sm"
            />
            {options.length > 1 && (
              <button
                type="button"
                onClick={() => removeOption(i)}
                aria-label={t("removeOption", { n: i + 1 })}
                className="text-xs text-red-600"
              >
                ×
              </button>
            )}
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={addOption}
        className="mt-2 text-xs text-violet-700 hover:underline"
      >
        + {t("addOption")}
      </button>
    </div>
  );
}

const ICON_PATHS: Record<IconName, string> = {
  alignLeft: "M1 2h12M1 5h8M1 8h12M1 11h6",
  alignCenter: "M1 2h12M3 5h8M1 8h12M4 11h6",
  alignRight: "M1 2h12M5 5h8M1 8h12M7 11h6",
  alignJustify: "M1 2h12M1 5h12M1 8h12M1 11h12",
};

function Icon({ name }: { name: IconName }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path d={ICON_PATHS[name]} stroke="currentColor" strokeWidth="1.5" fill="none" />
    </svg>
  );
}

function SelectField({
  component,
  field,
}: {
  component: SlideComponent;
  field: Extract<FieldDef, { kind: "select" }>;
}) {
  const t = useTranslations("editor.properties");
  const update = useQuizStore((s) => s.updateComponent);
  const raw = component[field.key];
  const value = typeof raw === "string" ? raw : "";
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-gray-600">{t(field.labelKey)}</span>
      <select
        value={value}
        onChange={(e) => update(component.id, { [field.key]: e.target.value })}
        className="w-full rounded border border-gray-300 p-1.5 text-sm"
      >
        {field.options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {t(opt.labelKey)}
          </option>
        ))}
      </select>
    </label>
  );
}

function ButtonGroupField({
  component,
  field,
}: {
  component: SlideComponent;
  field: Extract<FieldDef, { kind: "buttonGroup" }>;
}) {
  const t = useTranslations("editor.properties");
  const update = useQuizStore((s) => s.updateComponent);
  const value = component[field.key];
  return (
    <div>
      <span className="mb-1 block text-xs text-gray-600">{t(field.labelKey)}</span>
      <div
        role="group"
        aria-label={t(field.labelKey)}
        className="inline-flex divide-x divide-gray-300 overflow-hidden rounded border border-gray-300"
      >
        {field.options.map((opt) => {
          const isActive = value === opt.value;
          const label = t(opt.labelKey);
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => update(component.id, { [field.key]: opt.value })}
              aria-pressed={isActive}
              aria-label={label}
              title={label}
              className={`flex items-center justify-center px-2.5 py-1.5 text-sm transition ${
                isActive
                  ? "bg-violet-100 text-violet-700"
                  : "bg-white text-gray-700 hover:bg-gray-50"
              }`}
            >
              {opt.icon ? <Icon name={opt.icon} /> : label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function FieldRenderer({ component, field }: { component: SlideComponent; field: FieldDef }) {
  switch (field.kind) {
    case "text":
      return <TextField component={component} field={field} />;
    case "url":
      return <UrlField component={component} field={field} />;
    case "media":
      return <MediaField component={component} field={field} />;
    case "number":
      return <NumberField component={component} field={field} />;
    case "color":
      return <ColorField component={component} field={field} />;
    case "options":
      return <OptionsField component={component} field={field} />;
    case "select":
      return <SelectField component={component} field={field} />;
    case "buttonGroup":
      return <ButtonGroupField component={component} field={field} />;
  }
}

// ─── Panels ──────────────────────────────────────────────────────────────

function ComponentList() {
  const t = useTranslations("editor.components");
  const tLabel = useTranslations("editor.components.label");
  const slides = useQuizStore((s) => s.slides);
  const activeSlideId = useQuizStore((s) => s.activeSlideId);
  const selectedComponentId = useQuizStore((s) => s.selectedComponentId);
  const selectComponent = useQuizStore((s) => s.selectComponent);

  const slide = slides.find((s) => s.id === activeSlideId);
  const components = slide?.components ?? [];

  return (
    <section>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
        {t("title")}
      </h3>
      {components.length === 0 ? (
        <p className="text-xs text-gray-500">{t("empty")}</p>
      ) : (
        <ul className="space-y-1">
          {components.map((c) => {
            const label = tLabel(COMPONENT_LABEL_KEYS[c.type]);
            const isSelected = c.id === selectedComponentId;
            return (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => selectComponent(c.id)}
                  aria-label={t("selectLabel", { label })}
                  aria-current={isSelected ? "true" : undefined}
                  className={`block w-full rounded border px-2 py-1.5 text-left text-sm ${
                    isSelected
                      ? "border-violet-500 bg-violet-50"
                      : "border-gray-200 bg-white hover:bg-gray-50"
                  }`}
                >
                  {label}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function PropertiesPanel() {
  const t = useTranslations("editor.properties");
  const slides = useQuizStore((s) => s.slides);
  const activeSlideId = useQuizStore((s) => s.activeSlideId);
  const selectedComponentId = useQuizStore((s) => s.selectedComponentId);
  const setSlideBackground = useQuizStore((s) => s.setSlideBackground);
  const deleteComponent = useQuizStore((s) => s.deleteComponent);

  const slide = slides.find((s) => s.id === activeSlideId);
  const selected = slide?.components.find((c) => c.id === selectedComponentId) ?? null;
  const fields = selected ? COMPONENT_REGISTRY[selected.type].fields : [];

  return (
    <section>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
        {t("title")}
      </h3>

      {selected === null ? (
        <p className="mb-4 text-xs text-gray-500">{t("none")}</p>
      ) : (
        <div className="mb-4 space-y-3">
          {fields.map((field, i) => (
            <FieldRenderer key={i} component={selected} field={field} />
          ))}
          <button
            type="button"
            onClick={() => deleteComponent(selected.id)}
            className="text-xs text-red-600 hover:underline"
          >
            {t("delete")}
          </button>
        </div>
      )}

      <div>
        <span className="mb-1 block text-xs text-gray-600">{t("background")}</span>
        <div className="flex items-center gap-1.5">
          {SLIDE_BACKGROUND_SWATCHES.map((color) => {
            const isActive = slide?.background === color;
            return (
              <button
                key={color}
                type="button"
                onClick={() => setSlideBackground(color)}
                aria-label={color}
                aria-pressed={isActive}
                style={{ background: color }}
                className={`h-6 w-6 rounded-full border ${
                  isActive ? "border-violet-500 ring-2 ring-violet-300" : "border-gray-300"
                }`}
              />
            );
          })}
          {(() => {
            const bg = slide?.background;
            const isCustom = !!bg && !SLIDE_BACKGROUND_SWATCHES.includes(bg);
            return (
              <label
                aria-label={t("colorCustom")}
                title={t("colorCustom")}
                className={`relative h-6 w-6 cursor-pointer overflow-hidden rounded-full border ${
                  isCustom ? "border-violet-500 ring-2 ring-violet-300" : "border-gray-300"
                }`}
                style={
                  isCustom
                    ? { background: bg }
                    : {
                        background:
                          "conic-gradient(#ef4444, #f59e0b, #eab308, #22c55e, #06b6d4, #3b82f6, #a855f7, #ec4899, #ef4444)",
                      }
                }
              >
                <input
                  type="color"
                  value={bg && /^#[0-9a-fA-F]{6}$/.test(bg) ? bg : "#ffffff"}
                  onChange={(e) => setSlideBackground(e.target.value)}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  aria-label={t("colorCustom")}
                />
              </label>
            );
          })()}
        </div>
      </div>
    </section>
  );
}

export function SidePanel() {
  return (
    <aside className="w-72 space-y-5 overflow-y-auto border-l bg-white p-4">
      <ComponentList />
      <PropertiesPanel />
    </aside>
  );
}
