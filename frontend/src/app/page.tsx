export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-8">
      <h1 className="text-3xl font-bold">C.A.R</h1>
      <p className="text-sm text-gray-600">Call And Response — quiz platform</p>
      <nav className="flex gap-4 text-blue-600 underline">
        <a href="/login">Login</a>
        <a href="/register">Register</a>
        <a href="/dashboard">Dashboard</a>
      </nav>
    </main>
  );
}
