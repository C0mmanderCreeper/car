export default function HostPage({ params }: { params: { sessionId: string } }) {
  return (
    <main className="p-8">
      <h1 className="mb-2 text-2xl font-semibold">Host session</h1>
      <p className="text-sm text-gray-600">Session: {params.sessionId}</p>
      {/* TODO: host controls — connect WS, advance slides, show leaderboard */}
    </main>
  );
}
