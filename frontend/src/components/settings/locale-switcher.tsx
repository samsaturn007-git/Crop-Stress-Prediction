"use client";

import { SUPPORTED_LOCALES, useI18n } from "@/i18n";
import { cn } from "@/lib/utils";

export function LocaleSwitcher() {
  const { locale, setLocale } = useI18n();
  return (
    <div className="flex flex-wrap gap-2">
      {SUPPORTED_LOCALES.map((l) => (
        <button
          key={l.code}
          type="button"
          onClick={() => setLocale(l.code)}
          className={cn(
            "flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium border transition-all duration-150",
            locale === l.code
              ? "border-primary bg-primary/10 text-primary"
              : "border-border text-muted-foreground hover:border-primary/40 hover:text-foreground",
          )}
        >
          <span className="text-base leading-none">{l.flag}</span>
          <span>{l.label}</span>
        </button>
      ))}
    </div>
  );
}
