"use client";

import Link from "next/link";
import {
  Download,
  Plug,
  Globe,
  Sun,
  Moon,
  ArrowRight,
} from "@phosphor-icons/react";
import { LocaleSwitcher } from "@/components/settings/locale-switcher";
import { PageHead, Pill, Segment } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import {
  useTweaks,
  type TweakDensity,
  type TweakMode,
  type TweakTheme,
} from "@/providers/tweaks-provider";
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

const THEMES: { id: TweakTheme; label: string }[] = [
  { id: "moss", label: "Moss" },
  { id: "clay", label: "Clay" },
  { id: "ink", label: "Ink" },
  { id: "olive", label: "Olive" },
];

export default function SettingsIndexPage() {
  const { t } = useI18n();
  const { tweaks, setTweak, resetTweaks } = useTweaks();
  const isDark = tweaks.mode === "dark";

  return (
    <div className="page animate-in" style={{ padding: 0, maxWidth: 880 }}>
      <PageHead
        eyebrow="Preferences"
        title={t("nav.settings", "Settings")}
        sub="Personal preferences for this account. Changes apply immediately and are saved to this device."
      />

      <div className="flex flex-col gap-5">
        {/* Appearance */}
        <section
          className="overflow-hidden"
          style={{
            background: "var(--card)",
            border: "1px solid var(--rule-soft)",
            borderRadius: 14,
          }}
        >
          <header
            style={{
              padding: "20px 24px 16px",
              borderBottom: "1px solid var(--rule-soft)",
            }}
          >
            <h2
              style={{
                fontFamily: "var(--font-display)",
                fontSize: 18,
                fontWeight: 500,
                letterSpacing: "-0.01em",
                margin: 0,
              }}
            >
              Appearance
            </h2>
            <p className="m-0 mt-1 text-[13px] text-ink-3">
              Control how CropGuard looks in this browser.
            </p>
          </header>

          <SettingsRow
            title="Dark mode"
            sub="Reduces glare in low-light field conditions. Charts and risk colours remain calibrated."
            control={
              <DarkModeToggle
                isDark={isDark}
                onChange={(v) => setTweak("mode", v ? "dark" : "light")}
              />
            }
          />

          <SettingsRow
            title="Follow system"
            sub="Match your operating-system theme automatically."
            control={
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const prefersDark = window.matchMedia(
                    "(prefers-color-scheme: dark)",
                  ).matches;
                  setTweak("mode", prefersDark ? "dark" : "light");
                }}
              >
                Sync now
              </Button>
            }
          />

          <SettingsRow
            title="Accent palette"
            sub="Primary colour used across charts and actions."
            control={
              <div className="flex flex-wrap gap-2">
                {THEMES.map((t) => {
                  const on = tweaks.theme === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTweak("theme", t.id)}
                      data-theme={t.id}
                      data-mode={tweaks.mode}
                      aria-label={t.label}
                      className="inline-flex items-center gap-2 rounded-full pl-2 pr-3 py-[7px] text-[12.5px] cursor-pointer transition-all"
                      style={{
                        border: on
                          ? "1px solid var(--ink)"
                          : "1px solid var(--rule)",
                        background: "var(--card)",
                        color: on ? "var(--ink)" : "var(--ink-2)",
                        boxShadow: on
                          ? "0 0 0 1px var(--ink) inset"
                          : "none",
                      }}
                    >
                      <span
                        className="block h-3.5 w-3.5 rounded-full"
                        style={{
                          background: themeDot(t.id, tweaks.mode),
                          boxShadow: "0 0 0 1px var(--rule)",
                        }}
                      />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>
            }
          />

          <SettingsRow
            title="Density"
            sub="Compact density fits more fields per screen — useful for operations review."
            control={
              <Segment<TweakDensity>
                value={tweaks.density}
                onChange={(v) => setTweak("density", v)}
                options={[
                  { value: "compact", label: "Compact" },
                  { value: "normal", label: "Normal" },
                  { value: "spacious", label: "Spacious" },
                ]}
              />
            }
          />

          <SettingsRow
            title="Reset preferences"
            sub="Restore the default theme, density, and chart variants."
            control={
              <Button variant="ghost" size="sm" onClick={resetTweaks}>
                Reset
              </Button>
            }
            last
          />
        </section>

        {/* Data tools */}
        <section
          className="overflow-hidden"
          style={{
            background: "var(--card)",
            border: "1px solid var(--rule-soft)",
            borderRadius: 14,
          }}
        >
          <header
            style={{
              padding: "20px 24px 16px",
              borderBottom: "1px solid var(--rule-soft)",
            }}
          >
            <h2
              style={{
                fontFamily: "var(--font-display)",
                fontSize: 18,
                fontWeight: 500,
                letterSpacing: "-0.01em",
                margin: 0,
              }}
            >
              Data tools
            </h2>
            <p className="m-0 mt-1 text-[13px] text-ink-3">
              Pipelines for getting data in and out of CropGuard.
            </p>
          </header>
          {LINKS.map((l, i) => {
            const Icon = l.icon;
            return (
              <Link
                key={l.href}
                href={l.href}
                className="block transition-colors hover:bg-moss-tint"
                style={{
                  padding: "16px 24px",
                  borderBottom:
                    i < LINKS.length - 1
                      ? "1px solid var(--rule-soft)"
                      : undefined,
                }}
              >
                <div className="flex items-center gap-4">
                  <div
                    className="grid h-10 w-10 place-items-center rounded-xl shrink-0"
                    style={{ background: "var(--moss-tint)" }}
                  >
                    <Icon size={18} className="text-moss" weight="duotone" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-ink">{l.title}</p>
                    <p className="text-xs text-ink-3 mt-0.5">{l.desc}</p>
                  </div>
                  <ArrowRight size={14} className="text-ink-4" />
                </div>
              </Link>
            );
          })}
        </section>

        {/* Language */}
        <section
          className="overflow-hidden"
          style={{
            background: "var(--card)",
            border: "1px solid var(--rule-soft)",
            borderRadius: 14,
          }}
        >
          <header
            style={{
              padding: "20px 24px 16px",
              borderBottom: "1px solid var(--rule-soft)",
            }}
          >
            <h2
              style={{
                fontFamily: "var(--font-display)",
                fontSize: 18,
                fontWeight: 500,
                letterSpacing: "-0.01em",
                margin: 0,
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
              }}
            >
              <Globe size={18} className="text-moss" weight="duotone" />
              Language
            </h2>
            <p className="m-0 mt-1 text-[13px] text-ink-3">
              Choose the interface language for this device.
            </p>
          </header>
          <div style={{ padding: "16px 24px" }}>
            <LocaleSwitcher />
          </div>
        </section>

        {/* Notifications (illustrative) */}
        <section
          className="overflow-hidden"
          style={{
            background: "var(--card)",
            border: "1px solid var(--rule-soft)",
            borderRadius: 14,
          }}
        >
          <header
            style={{
              padding: "20px 24px 16px",
              borderBottom: "1px solid var(--rule-soft)",
            }}
          >
            <h2
              style={{
                fontFamily: "var(--font-display)",
                fontSize: 18,
                fontWeight: 500,
                letterSpacing: "-0.01em",
                margin: 0,
              }}
            >
              Notifications
            </h2>
            <p className="m-0 mt-1 text-[13px] text-ink-3">
              How CropGuard reaches you when risk escalates.
            </p>
          </header>
          <SettingsRow
            title="High-risk alerts"
            sub="SMS + in-app · Tier 1 threshold (risk ≥ 60)"
            control={<Pill tone="moss" mono>On</Pill>}
          />
          <SettingsRow
            title="Weekly summary email"
            sub="Mondays 07:00 IST · audit-signed PDF"
            control={<Pill tone="moss" mono>On</Pill>}
          />
          <SettingsRow
            title="Model retraining notices"
            sub="Only when drift detected"
            control={
              <Pill mono>
                <span className="text-ink-4">Off</span>
              </Pill>
            }
            last
          />
        </section>
      </div>
    </div>
  );
}

function SettingsRow({
  title,
  sub,
  control,
  last,
}: {
  title: string;
  sub: string;
  control: React.ReactNode;
  last?: boolean;
}) {
  return (
    <div
      className="grid gap-6 items-center"
      style={{
        gridTemplateColumns: "1fr auto",
        padding: "16px 24px",
        borderBottom: last ? undefined : "1px solid var(--rule-soft)",
      }}
    >
      <div>
        <div className="text-[14px] font-medium text-ink">{title}</div>
        <div className="text-[12.5px] text-ink-3 mt-0.5 max-w-[480px] leading-relaxed">
          {sub}
        </div>
      </div>
      <div>{control}</div>
    </div>
  );
}

function DarkModeToggle({
  isDark,
  onChange,
}: {
  isDark: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      role="switch"
      aria-checked={isDark}
      type="button"
      onClick={() => onChange(!isDark)}
      className="inline-flex items-center gap-2.5"
    >
      <span
        className="relative inline-flex items-center justify-between"
        style={{
          width: 58,
          height: 30,
          borderRadius: 999,
          padding: "0 7px",
          background: isDark ? "var(--moss-soft)" : "var(--paper-dim)",
          border: `1px solid ${isDark ? "var(--moss)" : "var(--rule)"}`,
          transition:
            "background-color .3s var(--ease-out), border-color .3s var(--ease-out)",
        }}
      >
        <Sun
          size={12}
          weight="bold"
          style={{
            color: isDark ? "var(--ink-4)" : "oklch(0.55 0.12 70)",
            opacity: isDark ? 0.5 : 1,
          }}
        />
        <Moon
          size={12}
          weight="fill"
          style={{
            color: isDark ? "var(--moss)" : "var(--ink-4)",
            opacity: isDark ? 1 : 0.5,
          }}
        />
        <span
          className="absolute"
          style={{
            top: 3,
            left: 3,
            width: 22,
            height: 22,
            borderRadius: "50%",
            background: "var(--card)",
            boxShadow:
              "0 1px 2px rgba(0,0,0,0.15), 0 0 0 1px var(--rule)",
            transition: "transform .28s cubic-bezier(0.4, 1.4, 0.5, 1)",
            transform: isDark ? "translateX(28px)" : "translateX(0)",
          }}
        />
      </span>
      <span
        style={{
          fontFamily: "var(--font-mono)",
          fontSize: 10.5,
          letterSpacing: 0.6,
          textTransform: "uppercase",
          color: "var(--ink-3)",
          minWidth: 32,
        }}
      >
        {isDark ? "Dark" : "Light"}
      </span>
    </button>
  );
}

function themeDot(theme: TweakTheme, mode: TweakMode): string {
  const dark = mode === "dark";
  switch (theme) {
    case "moss":
      return dark ? "oklch(0.62 0.12 150)" : "oklch(0.44 0.10 150)";
    case "clay":
      return dark ? "oklch(0.64 0.13 45)" : "oklch(0.44 0.11 45)";
    case "ink":
      return dark ? "oklch(0.62 0.12 210)" : "oklch(0.38 0.10 210)";
    case "olive":
      return dark ? "oklch(0.66 0.10 115)" : "oklch(0.44 0.07 115)";
  }
}
