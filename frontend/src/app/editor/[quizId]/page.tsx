"use client";

import {
  DndContext,
  type DragEndEvent,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { Canvas } from "@/components/editor/Canvas";
import { SidePanel } from "@/components/editor/SidePanel";
import { SlideRail } from "@/components/editor/SlideRail";
import { Toolbar } from "@/components/editor/Toolbar";
import { ApiError } from "@/lib/api-error";
import { getQuiz } from "@/lib/quizzes";
import { getSlides } from "@/lib/slides";
import { type ComponentType, useQuizStore } from "@/store/quiz-store";

type LoadState = { kind: "loading" } | { kind: "ready" } | { kind: "error" };

export default function EditorPage({ params }: { params: { quizId: string } }) {
  const t = useTranslations("editor");
  const router = useRouter();
  const load = useQuizStore((s) => s.load);
  const addComponent = useQuizStore((s) => s.addComponent);

  const [state, setState] = useState<LoadState>({ kind: "loading" });

  // PointerSensor with a 5px activation distance lets buttons remain clickable
  // — a click without movement won't start a drag.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [quiz, doc] = await Promise.all([
          getQuiz(params.quizId),
          getSlides(params.quizId),
        ]);
        if (cancelled) return;
        load(params.quizId, quiz.title, doc);
        setState({ kind: "ready" });
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          router.push("/login");
          return;
        }
        setState({ kind: "error" });
      }
    })();
    return () => {
      cancelled = true;
    };
    // Load once on mount per quizId. Router intentionally not in deps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.quizId]);

  function handleDragEnd(event: DragEndEvent) {
    const { active, over, delta, activatorEvent } = event;
    if (!over || over.id !== "canvas") return;
    const data = active.data.current as { type?: ComponentType } | undefined;
    const type = data?.type;
    if (!type) return;

    const mouse = activatorEvent as MouseEvent;
    const rect = over.rect;
    // `over.rect` is in screen pixels (already reflecting the canvas zoom), so
    // divide the in-canvas offset by the zoom to get canvas coordinates.
    const zoom = useQuizStore.getState().zoom;
    const x = (mouse.clientX + delta.x - rect.left) / zoom;
    const y = (mouse.clientY + delta.y - rect.top) / zoom;
    addComponent(type, { x, y });
  }

  if (state.kind === "loading") {
    return (
      <main className="flex h-screen items-center justify-center">
        <p className="text-sm text-gray-600">{t("loading")}</p>
      </main>
    );
  }

  if (state.kind === "error") {
    return (
      <main className="flex h-screen items-center justify-center">
        <p role="alert" className="text-sm text-red-600">
          {t("loadError")}
        </p>
      </main>
    );
  }

  return (
    <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
      <div className="flex h-screen flex-col">
        <Toolbar />
        <div className="flex flex-1 overflow-hidden">
          <SlideRail />
          <Canvas />
          <SidePanel />
        </div>
      </div>
    </DndContext>
  );
}
