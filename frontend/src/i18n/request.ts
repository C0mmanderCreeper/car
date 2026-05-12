import { cookies, headers } from "next/headers";
import { getRequestConfig } from "next-intl/server";

import { defaultLocale, LOCALE_COOKIE, locales, type Locale } from "./config";

function negotiate(): Locale {
  const cookieLocale = cookies().get(LOCALE_COOKIE)?.value;
  if (cookieLocale && (locales as readonly string[]).includes(cookieLocale)) {
    return cookieLocale as Locale;
  }

  // TODO: parse Accept-Language properly (quality values, fallbacks).
  const accept = headers().get("accept-language") ?? "";
  for (const tag of accept.split(",")) {
    const code = tag.split(";")[0]?.trim().toLowerCase().split("-")[0];
    if (code && (locales as readonly string[]).includes(code)) {
      return code as Locale;
    }
  }
  return defaultLocale;
}

export default getRequestConfig(async () => {
  const locale = negotiate();
  return {
    locale,
    messages: (await import(`../../messages/${locale}.json`)).default,
  };
});
