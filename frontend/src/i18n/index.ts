"use client";

import { createContext, useContext } from "react";
import en from "./messages/en.json";
import es from "./messages/es.json";
import hi from "./messages/hi.json";
import pt from "./messages/pt.json";

export type Locale = "en" | "es" | "hi" | "pt";

type Messages = typeof en;

const BUNDLES: Record<Locale, Messages> = { en, es, hi, pt };

export const SUPPORTED_LOCALES: { code: Locale; label: string; flag: string }[] = [
  { code: "en", label: "English", flag: "🇺🇸" },
  { code: "es", label: "Español", flag: "🇪🇸" },
  { code: "hi", label: "हिन्दी", flag: "🇮🇳" },
  { code: "pt", label: "Português", flag: "🇧🇷" },
];

export function detectLocale(): Locale {
  if (typeof window === "undefined") return "en";
  const saved = window.localStorage.getItem("cropguard.locale") as Locale | null;
  if (saved && BUNDLES[saved]) return saved;
  const browser = (navigator.language || "en").slice(0, 2) as Locale;
  return BUNDLES[browser] ? browser : "en";
}

export function getMessages(locale: Locale): Messages {
  return BUNDLES[locale] ?? BUNDLES.en;
}

type I18nContextValue = {
  locale: Locale;
  t: (path: string, fallback?: string) => string;
  setLocale: (locale: Locale) => void;
};

export const I18nContext = createContext<I18nContextValue>({
  locale: "en",
  t: (path, fallback) => fallback ?? path,
  setLocale: () => {},
});

export function useI18n() {
  return useContext(I18nContext);
}

export function resolvePath(messages: Messages, path: string): string | undefined {
  const parts = path.split(".");
  let node: unknown = messages;
  for (const part of parts) {
    if (node && typeof node === "object" && part in node) {
      node = (node as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return typeof node === "string" ? node : undefined;
}
