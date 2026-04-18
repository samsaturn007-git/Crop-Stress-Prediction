"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  I18nContext,
  type Locale,
  detectLocale,
  getMessages,
  resolvePath,
} from "@/i18n";

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("en");

  useEffect(() => {
    setLocaleState(detectLocale());
  }, []);

  const messages = useMemo(() => getMessages(locale), [locale]);
  const fallback = useMemo(() => getMessages("en"), []);

  const t = useCallback(
    (path: string, fallbackText?: string) => {
      return (
        resolvePath(messages, path) ??
        resolvePath(fallback, path) ??
        fallbackText ??
        path
      );
    },
    [messages, fallback],
  );

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("cropguard.locale", next);
    }
  }, []);

  return (
    <I18nContext.Provider value={{ locale, t, setLocale }}>
      {children}
    </I18nContext.Provider>
  );
}
