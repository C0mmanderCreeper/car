"use client";

import { useDroppable } from "@dnd-kit/core";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { Rnd } from "react-rnd";

import { ComponentRenderer } from "./component-registry";
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  ZOOM_MAX,
  ZOOM_MIN,
  ZOOM_STEP,
  type SlideComponent,
  useQuizStore,
} from "@/store/quiz-store";

function CanvasComponent({
  component,
  selected,
  zoom,
}: {
  component: SlideComponent;
  selected: boolean;
  zoom: number;
}) {
  const selectComponent = useQuizStore((s) => s.selectComponent);
  const updateComponent = useQuizStore((s) => s.updateComponent);
  const editingId = useQuizStore((s) => s.editingComponentId);
  const setEditing = useQuizStore((s) => s.setEditingComponent);
  const isEditing = editingId === component.id;
  const canEdit = component.type === "text" || component.type === "info";

  return (
    <Rnd
      size={{ width: component.w, height: component.h }}
      position={{ x: component.x, y: component.y }}
      bounds="parent"
      // The canvas is CSS-scaled by `zoom`; this keeps drag/resize deltas in
      // canvas coordinates instead of screen pixels.
      scale={zoom}
      disableDragging={isEditing}
      onDragStart={() => selectComponent(component.id)}
      onDragStop={(_e, d) => updateComponent(component.id, { x: d.x, y: d.y })}
      onResizeStop={(_e, _dir, ref, _delta, pos) =>
        updateComponent(component.id, {
          w: ref.offsetWidth,
          h: ref.offsetHeight,
          x: pos.x,
          y: pos.y,
        })
      }
      className={`group ${selected ? "outline outline-2 outline-violet-500" : "outline outline-1 outline-transparent hover:outline-gray-300"}`}
    >
      <div
        onMouseDown={(e) => {
          if (isEditing) return;
          // react-rnd's drag layer (react-draggable) wraps an ancestor element
          // and swallows the native dblclick, so onDoubleClick never fires once
          // the component is draggable. Detect the second click of a
          // double-click via the mousedown's click count instead, and stop the
          // event before it reaches the drag layer so no drag starts.
          if (canEdit && e.detail >= 2) {
            e.stopPropagation();
            setEditing(component.id);
            return;
          }
          selectComponent(component.id);
        }}
        onDoubleClick={() => {
          // Fallback for environments where the native dblclick does fire.
          if (canEdit) setEditing(component.id);
        }}
        className="h-full w-full"
        style={
          typeof component.backgroundColor === "string" && component.backgroundColor
            ? { background: component.backgroundColor }
            : undefined
        }
      >
        <ComponentRenderer component={component} />
      </div>
    </Rnd>
  );
}

function ZoomControls() {
  const t = useTranslations("editor.zoom");
  const format = useFormatter();
  const zoom = useQuizStore((s) => s.zoom);
  const zoomIn = useQuizStore((s) => s.zoomIn);
  const zoomOut = useQuizStore((s) => s.zoomOut);
  const resetZoom = useQuizStore((s) => s.resetZoom);

  return (
    <div className="absolute bottom-4 right-4 flex items-center gap-1 rounded-lg border border-neutral-700 bg-neutral-800/90 p-1 text-white shadow-lg">
      <button
        type="button"
        onClick={zoomOut}
        disabled={zoom <= ZOOM_MIN}
        aria-label={t("out")}
        className="rounded px-2 py-1 text-lg leading-none hover:bg-neutral-700 disabled:opacity-40"
      >
        −
      </button>
      <button
        type="button"
        onClick={resetZoom}
        aria-label={t("reset")}
        className="min-w-[3.5rem] rounded px-2 py-1 text-center text-xs tabular-nums hover:bg-neutral-700"
      >
        {format.number(zoom, { style: "percent" })}
      </button>
      <button
        type="button"
        onClick={zoomIn}
        disabled={zoom >= ZOOM_MAX}
        aria-label={t("in")}
        className="rounded px-2 py-1 text-lg leading-none hover:bg-neutral-700 disabled:opacity-40"
      >
        +
      </button>
    </div>
  );
}

export function Canvas() {
  const slides = useQuizStore((s) => s.slides);
  const activeSlideId = useQuizStore((s) => s.activeSlideId);
  const selectedComponentId = useQuizStore((s) => s.selectedComponentId);
  const selectComponent = useQuizStore((s) => s.selectComponent);
  const zoom = useQuizStore((s) => s.zoom);
  const setZoom = useQuizStore((s) => s.setZoom);

  const slide = slides.find((s) => s.id === activeSlideId) ?? null;

  const { setNodeRef, isOver } = useDroppable({ id: "canvas" });
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // Ctrl/⌘ + wheel zooms the canvas. React's onWheel is passive, so it can't
  // call preventDefault to suppress the browser's own page zoom — attach a
  // non-passive native listener instead.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    function onWheel(e: WheelEvent) {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const direction = e.deltaY < 0 ? 1 : -1;
      setZoom(useQuizStore.getState().zoom + direction * ZOOM_STEP);
    }
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [setZoom]);

  return (
    <div
      ref={scrollRef}
      className="relative flex flex-1 items-center justify-center overflow-auto bg-neutral-900 p-6"
    >
      {/* Sized to the scaled canvas so the scroll container can reach every
          edge when zoomed in; the inner box is the actual drop target. */}
      <div
        style={{ width: CANVAS_WIDTH * zoom, height: CANVAS_HEIGHT * zoom }}
        className="shrink-0"
      >
        <div
          ref={setNodeRef}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) selectComponent(null);
          }}
          style={{
            width: CANVAS_WIDTH,
            height: CANVAS_HEIGHT,
            background: slide?.background ?? "#ffffff",
            transform: `scale(${zoom})`,
            transformOrigin: "top left",
          }}
          className={`relative shadow-lg ${isOver ? "ring-2 ring-violet-400" : ""}`}
          data-testid="canvas"
        >
          {slide?.components.map((c) => (
            <CanvasComponent
              key={c.id}
              component={c}
              selected={c.id === selectedComponentId}
              zoom={zoom}
            />
          ))}
        </div>
      </div>
      <ZoomControls />
    </div>
  );
}
