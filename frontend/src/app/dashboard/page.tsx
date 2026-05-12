import { getTranslations } from "next-intl/server";

export default async function DashboardPage() {
  const t = await getTranslations("dashboard");
  return (
    <main className="p-8">
      <h1 className="mb-4 text-2xl font-semibold">{t("title")}</h1>
      {/* TODO: list quizzes from GET /api/v1/quizzes, create-new button */}
      <p className="text-sm text-gray-600">{t("empty")}</p>
    </main>
  );
}
