"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { FormEvent } from "react";

import { ApiError } from "@/lib/api-error";
import { login } from "@/lib/auth";
import { fetchCurrentUser } from "@/lib/auth";
import { useAuthStore } from "@/store/auth-store";

export default function LoginPage() {
  const t = useTranslations("auth.login");
  const tErrors = useTranslations("auth.errors");
  const router = useRouter();
  const setTokens = useAuthStore((s) => s.setTokens);
  const setUser = useAuthStore((s) => s.setUser);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      const tokens = await login(email, password);
      setTokens(tokens.access_token, tokens.refresh_token);
      try {
        setUser(await fetchCurrentUser());
      } catch {
        // Non-fatal: dashboard can re-fetch the user if needed.
      }
      router.push("/dashboard");
    } catch (err) {
      if (err instanceof ApiError && err.code === "auth.invalid_credentials") {
        setError(tErrors("invalid_credentials"));
      } else {
        setError(tErrors("unknown"));
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="mx-auto max-w-sm p-8">
      <h1 className="mb-4 text-2xl font-semibold">{t("title")}</h1>
      <form className="flex flex-col gap-3" onSubmit={onSubmit} noValidate>
        <label className="flex flex-col gap-1 text-sm">
          <span className="sr-only">{t("email")}</span>
          <input
            className="border p-2"
            type="email"
            required
            placeholder={t("email")}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="sr-only">{t("password")}</span>
          <input
            className="border p-2"
            type="password"
            required
            placeholder={t("password")}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
          />
        </label>
        {error !== null && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
        <button
          className="bg-black p-2 text-white disabled:opacity-50"
          type="submit"
          disabled={pending}
        >
          {pending ? t("submitting") : t("submit")}
        </button>
      </form>
    </main>
  );
}
