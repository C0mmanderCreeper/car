import { getTranslations } from "next-intl/server";

export default async function LoginPage() {
  const t = await getTranslations("auth.login");
  return (
    <main className="mx-auto max-w-sm p-8">
      <h1 className="mb-4 text-2xl font-semibold">{t("title")}</h1>
      {/* TODO: wire form to POST /api/v1/auth/login */}
      <form className="flex flex-col gap-3">
        <input className="border p-2" type="email" placeholder={t("email")} />
        <input className="border p-2" type="password" placeholder={t("password")} />
        <button className="bg-black p-2 text-white" type="submit">
          {t("submit")}
        </button>
      </form>
    </main>
  );
}
