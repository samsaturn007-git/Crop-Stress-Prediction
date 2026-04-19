"use client";

import { SUPPORTED_LOCALES, useI18n } from "@/i18n";
import { cn } from "@/lib/utils";

export function LocaleSwitcher() {
  const { locale, setLocale } = useI18n();
  return (
    <div className="flex flex-wrap gap-2">
      {SUPPORTED_LOCALES.map((l) => {
        const active = locale === l.code;
        return (
          <button
            key={l.code}
            type="button"
            onClick={() => setLocale(l.code)}
            className={cn(
              "inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[12.5px] transition-all duration-150",
            )}
            style={{
              border: active
                ? "1px solid var(--ink)"
                : "1px solid var(--rule)",
              background: active ? "var(--moss-tint)" : "var(--card)",
              color: active ? "var(--ink)" : "var(--ink-2)",
              boxShadow: active
                ? "0 0 0 1px var(--ink) inset"
                : "none",
            }}
          >
            <span className="text-base leading-none">{l.flag}</span>
            <span className="font-medium">{l.label}</span>
          </button>
        );
      })}
    </div>
  );
}
