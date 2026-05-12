export default function DashboardPage() {
  return (
    <main className="p-8">
      <h1 className="mb-4 text-2xl font-semibold">My quizzes</h1>
      {/* TODO: list quizzes from GET /api/v1/quizzes, create-new button */}
      <p className="text-sm text-gray-600">No quizzes yet.</p>
    </main>
  );
}
