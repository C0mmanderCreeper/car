export default function LoginPage() {
  return (
    <main className="mx-auto max-w-sm p-8">
      <h1 className="mb-4 text-2xl font-semibold">Log in</h1>
      {/* TODO: wire form to POST /api/v1/auth/login */}
      <form className="flex flex-col gap-3">
        <input className="border p-2" type="email" placeholder="Email" />
        <input className="border p-2" type="password" placeholder="Password" />
        <button className="bg-black p-2 text-white" type="submit">
          Log in
        </button>
      </form>
    </main>
  );
}
