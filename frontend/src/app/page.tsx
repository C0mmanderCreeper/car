import { getTranslations } from "next-intl/server";

export default async function HomePage() {
  const t = await getTranslations("home");
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-8">
      <h1 className="text-3xl font-bold">C.A.R</h1>
      <p className="text-sm text-gray-600">{t("tagline")}</p>
      <nav className="flex gap-4 text-blue-600 underline">
        <a href="/login">{t("login")}</a>
        <a href="/register">{t("register")}</a>
        <a href="/dashboard">{t("dashboard")}</a>
      </nav>
    </main>
  );
}
