"use client";

export function Toolbar({ quizId }: { quizId: string }) {
  // TODO: title input, save button, start-session button, slide nav
  return (
    <header className="flex items-center justify-between border-b p-3">
      <span className="text-sm">Editing quiz {quizId}</span>
      <div className="flex gap-2">
        <button className="rounded bg-gray-200 px-3 py-1 text-sm">Save</button>
        <button className="rounded bg-black px-3 py-1 text-sm text-white">Start session</button>
      </div>
    </header>
  );
}
