"use client";

export function Canvas({ quizId }: { quizId: string }) {
  // TODO: render slide background + components, integrate dnd-kit + react-rnd
  return (
    <div className="flex-1 overflow-auto bg-gray-100 p-4">
      <div className="mx-auto h-[540px] w-[960px] bg-white shadow">
        <p className="p-4 text-sm text-gray-500">Canvas for quiz {quizId}</p>
      </div>
    </div>
  );
}
