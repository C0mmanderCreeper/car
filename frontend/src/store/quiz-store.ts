import { create } from "zustand";

export type Component = {
  id: string;
  type: string;
  x: number;
  y: number;
  w: number;
  h: number;
  [key: string]: unknown;
};

export type Slide = {
  id: string;
  background: string;
  components: Component[];
};

type QuizState = {
  quizId: string | null;
  title: string;
  slides: Slide[];
  activeSlideId: string | null;
  selectedComponentId: string | null;
  setQuiz: (quizId: string, title: string, slides: Slide[]) => void;
  selectComponent: (id: string | null) => void;
};

export const useQuizStore = create<QuizState>((set) => ({
  quizId: null,
  title: "",
  slides: [],
  activeSlideId: null,
  selectedComponentId: null,
  setQuiz: (quizId, title, slides) =>
    set({ quizId, title, slides, activeSlideId: slides[0]?.id ?? null }),
  selectComponent: (id) => set({ selectedComponentId: id }),
}));
