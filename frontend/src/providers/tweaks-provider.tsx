"use client";

import * as React from "react";

export type TweakTheme = "moss" | "clay" | "ink" | "olive";
export type TweakMode = "light" | "dark";
export type TweakDensity = "compact" | "normal" | "spacious";
export type TweakLayout = "sidebar" | "topnav" | "split";
export type TweakRiskVariant = "gauge" | "bar" | "sparkline" | "radial";
export type TweakChartStyle = "bars" | "line" | "area" | "step";
export type TweakDriversVariant = "bars" | "pills" | "sentence";

export interface Tweaks {
  theme: TweakTheme;
  mode: TweakMode;
  density: TweakDensity;
  layout: TweakLayout;
  risk: TweakRiskVariant;
  chart: TweakChartStyle;
  drivers: TweakDriversVariant;
}

const DEFAULTS: Tweaks = {
  theme: "moss",
  mode: "light",
  density: "normal",
  layout: "sidebar",
  risk: "gauge",
  chart: "bars",
  drivers: "bars",
};

const STORAGE_KEY = "cg_tweaks_v1";

interface TweaksContextValue {
  tweaks: Tweaks;
  setTweak: <K extends keyof Tweaks>(key: K, value: Tweaks[K]) => void;
  resetTweaks: () => void;
}

const TweaksContext = React.createContext<TweaksContextValue | null>(null);

export function TweaksProvider({ children }: { children: React.ReactNode }) {
  const [tweaks, setTweaks] = React.useState<Tweaks>(DEFAULTS);
  const [hydrated, setHydrated] = React.useState(false);

  // Hydrate from localStorage once on mount.
  React.useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        setTweaks((t) => ({ ...t, ...parsed }));
      }
    } catch {
      /* ignore */
    }
    setHydrated(true);
  }, []);

  // Persist on change (after hydration to avoid clobbering with defaults).
  React.useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(tweaks));
    } catch {
      /* ignore */
    }
  }, [tweaks, hydrated]);

  // Apply data-* attributes on <html> so all CSS selectors that target
  // [data-theme]/[data-mode]/[data-density]/[data-layout] take effect globally.
  React.useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-theme", tweaks.theme);
    root.setAttribute("data-mode", tweaks.mode);
    root.setAttribute("data-density", tweaks.density);
    root.setAttribute("data-layout", tweaks.layout);
    // Keep tailwind's `dark:` variant in sync with the mode toggle.
    root.classList.toggle("dark", tweaks.mode === "dark");
  }, [tweaks]);

  const setTweak = React.useCallback(
    <K extends keyof Tweaks>(key: K, value: Tweaks[K]) => {
      setTweaks((t) => ({ ...t, [key]: value }));
    },
    [],
  );

  const resetTweaks = React.useCallback(() => {
    setTweaks(DEFAULTS);
  }, []);

  const value = React.useMemo(
    () => ({ tweaks, setTweak, resetTweaks }),
    [tweaks, setTweak, resetTweaks],
  );

  return (
    <TweaksContext.Provider value={value}>{children}</TweaksContext.Provider>
  );
}

export function useTweaks(): TweaksContextValue {
  const ctx = React.useContext(TweaksContext);
  if (!ctx) {
    // Return safe defaults when used outside provider — keeps SSR / tests simple.
    return {
      tweaks: DEFAULTS,
      setTweak: () => {},
      resetTweaks: () => {},
    };
  }
  return ctx;
}
