"use client";

export function Player({ code }: { code: string }) {
  // TODO: prompt for nickname, open WS to /ws/session/<id>, render slides as host advances
  return (
    <main className="mx-auto max-w-md p-8">
      <h1 className="mb-2 text-2xl font-semibold">Join session</h1>
      <p className="text-sm text-gray-600">Code: {code}</p>
    </main>
  );
}
