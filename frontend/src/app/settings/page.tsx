"use client";

import Link from "next/link";
import { Download, Plug, Key, Globe } from "@phosphor-icons/react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LocaleSwitcher } from "@/components/settings/locale-switcher";
import { useI18n } from "@/i18n";

const LINKS = [
  {
    href: "/settings/exports",
    title: "Exports",
    desc: "CSV, GeoJSON, PDF downloads of your data",
    icon: Download,
  },
  {
    href: "/settings/integrations",
    title: "Integrations",
    desc: "Webhooks, FarmOS, API keys for Zapier & curl",
    icon: Plug,
  },
];

export default function SettingsIndexPage() {
  const { t } = useI18n();
  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-display text-2xl">{t("nav.settings", "Settings")}</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Manage exports, integrations, API keys, and language.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {LINKS.map((l) => {
          const Icon = l.icon;
          return (
            <Link key={l.href} href={l.href}>
              <Card className="card-hover h-full">
                <CardContent className="pt-5 pb-5">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
                      <Icon size={20} className="text-primary" weight="duotone" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold">{l.title}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">{l.desc}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center gap-2">
            <Globe size={18} className="text-primary" weight="duotone" />
            <CardTitle className="text-headline text-base">Language</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <LocaleSwitcher />
        </CardContent>
      </Card>
    </div>
  );
}
