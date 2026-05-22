"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { useAuthStore } from "@/store/auth-store";

const FULLSCREEN_PREFIXES = ["/editor", "/host", "/play"];

export function Header() {
  const t = useTranslations("header");
  const router = useRouter();
  const pathname = usePathname();
  const accessToken = useAuthStore((s) => s.accessToken);
  const user = useAuthStore((s) => s.user);
  const clear = useAuthStore((s) => s.clear);

  // Zustand's persist middleware rehydrates after mount; rendering auth UI
  // on the SSR pass would flash the wrong state.
  const [mounted, setMounted] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!menuOpen) return;
    function onPointerDown(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [menuOpen]);

  if (pathname && FULLSCREEN_PREFIXES.some((p) => pathname.startsWith(p))) {
    return null;
  }

  function onLogout() {
    clear();
    setMenuOpen(false);
    router.push("/");
  }

  const loggedIn = mounted && accessToken !== null;
  const displayLabel = user?.display_name?.trim() || user?.email || "";
  const initial = displayLabel.charAt(0).toUpperCase() || "?";

  return (
    <header className="flex items-center justify-between border-b px-4 py-2">
      <Link href="/" className="text-sm font-semibold">
        C.A.R
      </Link>
      <div className="flex items-center gap-3 text-sm">
        {!mounted ? null : loggedIn ? (
          <div ref={menuRef} className="relative">
            <button
              type="button"
              aria-label={t("menuLabel")}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-black text-sm font-medium text-white"
            >
              {initial}
            </button>
            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-56 rounded border bg-white p-2 shadow-md"
              >
                <p className="break-all px-2 py-1 text-xs text-gray-600">{displayLabel}</p>
                <button
                  role="menuitem"
                  type="button"
                  onClick={onLogout}
                  className="w-full rounded px-2 py-1 text-left text-sm hover:bg-gray-100"
                >
                  {t("logout")}
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            <Link href="/login" className="underline">
              {t("login")}
            </Link>
            <Link href="/register" className="underline">
              {t("register")}
            </Link>
          </>
        )}
      </div>
    </header>
  );
}
