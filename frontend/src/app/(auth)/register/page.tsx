"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { FormEvent } from "react";

import { ApiError } from "@/lib/api-error";
import { fetchCurrentUser, register } from "@/lib/auth";
import { useAuthStore } from "@/store/auth-store";

export default function RegisterPage() {
  const t = useTranslations("auth.register");
  const tErrors = useTranslations("auth.errors");
  const router = useRouter();
  const setTokens = useAuthStore((s) => s.setTokens);
  const setUser = useAuthStore((s) => s.setUser);

  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      const tokens = await register(email, password, displayName.trim() || null);
      setTokens(tokens.access_token, tokens.refresh_token);
      try {
        setUser(await fetchCurrentUser());
      } catch {
        // Non-fatal: dashboard can re-fetch.
      }
      router.push("/dashboard");
    } catch (err) {
      if (err instanceof ApiError && err.code === "auth.email_taken") {
        setError(tErrors("email_taken"));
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
          <span className="sr-only">{t("displayName")}</span>
          <input
            className="border p-2"
            type="text"
            placeholder={t("displayName")}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            autoComplete="nickname"
            maxLength={120}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="sr-only">{t("password")}</span>
          <input
            className="border p-2"
            type="password"
            required
            minLength={8}
            placeholder={t("password")}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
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
