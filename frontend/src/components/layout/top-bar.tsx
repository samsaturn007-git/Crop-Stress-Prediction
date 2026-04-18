"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  MagnifyingGlass,
  SquaresFour,
  Play,
  ClockCounterClockwise,
  BookOpen,
  ArrowRight,
  X,
} from "@phosphor-icons/react";
import { getHistory, getImageUrl } from "@/lib/api";
import { RISK_COLORS } from "@/lib/constants";
import type { HistorySummary } from "@/types";
import { AlertBell } from "./alert-bell";

const PAGE_RESULTS = [
  { href: "/", label: "Dashboard", icon: SquaresFour, description: "Overview & stats" },
  { href: "/analyze", label: "New Analysis", icon: MagnifyingGlass, description: "Upload & analyze crops" },
  { href: "/demo", label: "Demo Scenarios", icon: Play, description: "Pre-built examples" },
  { href: "/history", label: "History", icon: ClockCounterClockwise, description: "Past analyses" },
  { href: "/about", label: "Documentation", icon: BookOpen, description: "How it works" },
];

export function TopBar() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [analyses, setAnalyses] = useState<HistorySummary[]>([]);
  const [loaded, setLoaded] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

  // Load history on first focus
  const loadHistory = useCallback(() => {
    if (loaded) return;
    getHistory()
      .then((data) => setAnalyses(data.analyses))
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, [loaded]);

  // Keyboard shortcut: "/" to focus, Escape to close
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "/" && !open && document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "TEXTAREA") {
        e.preventDefault();
        inputRef.current?.focus();
      }
      if (e.key === "Escape" && open) {
        setOpen(false);
        setQuery("");
        inputRef.current?.blur();
      }
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open]);

  // Click outside to close
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const q = query.toLowerCase().trim();

  const filteredPages = q
    ? PAGE_RESULTS.filter(
        (p) =>
          p.label.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q)
      )
    : PAGE_RESULTS;

  const filteredAnalyses = q
    ? analyses.filter(
        (a) =>
          a.crop_name.toLowerCase().includes(q) ||
          (a.top_prediction && a.top_prediction.toLowerCase().includes(q)) ||
          a.risk_band.toLowerCase().includes(q)
      )
    : analyses.slice(0, 3);

  const navigate = (href: string) => {
    setOpen(false);
    setQuery("");
    inputRef.current?.blur();
    router.push(href);
  };

  return (
    <header className="flex h-[60px] shrink-0 items-center gap-4 glass pl-16 pr-6 md:px-8 z-10">
      {/* Search */}
      <div ref={wrapperRef} className="relative w-full max-w-md">
        <div className="flex items-center gap-2.5 rounded-xl bg-surface-container-low px-3.5 py-2 text-sm text-muted-foreground hover:bg-surface-container transition-all duration-200">
          <MagnifyingGlass size={15} className="shrink-0 text-muted-foreground/70" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => { setOpen(true); loadHistory(); }}
            placeholder="Search fields, reports..."
            className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground/60 outline-none"
          />
          {query ? (
            <button
              onMouseDown={(e) => { e.preventDefault(); setQuery(""); inputRef.current?.focus(); }}
              className="text-muted-foreground hover:text-foreground transition-colors"
            >
              <X size={13} />
            </button>
          ) : (
            <kbd className="hidden sm:inline-flex text-[10px] font-medium bg-surface-container-lowest rounded-md px-1.5 py-0.5 text-muted-foreground/60">
              /
            </kbd>
          )}
        </div>

        {/* Dropdown */}
        {open && (
          <div className="absolute top-full left-0 right-0 mt-2 rounded-2xl glass-card shadow-[var(--shadow-float)] overflow-hidden z-50 max-h-[400px] overflow-y-auto">
            {/* Pages */}
            {filteredPages.length > 0 && (
              <div className="p-1.5">
                <p className="px-3 pt-2 pb-1.5 text-label-upper text-muted-foreground/60">
                  Pages
                </p>
                {filteredPages.map((page) => {
                  const Icon = page.icon;
                  return (
                    <div
                      key={page.href}
                      role="button"
                      onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); navigate(page.href); }}
                      className="flex w-full items-center gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-surface-container-low transition-all duration-150 cursor-pointer"
                    >
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-container-low">
                        <Icon size={16} className="text-muted-foreground" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-foreground">{page.label}</p>
                        <p className="text-[11px] text-muted-foreground/70 truncate">{page.description}</p>
                      </div>
                      <ArrowRight size={12} className="text-muted-foreground/30" />
                    </div>
                  );
                })}
              </div>
            )}

            {/* Analyses */}
            {filteredAnalyses.length > 0 && (
              <div className="p-1.5">
                <div className="mx-3 section-divide mb-1" />
                <p className="px-3 pt-2 pb-1.5 text-label-upper text-muted-foreground/60">
                  Analyses{q && ` matching "${query}"`}
                </p>
                {filteredAnalyses.slice(0, 5).map((a) => {
                  const riskColor = RISK_COLORS[a.risk_band as keyof typeof RISK_COLORS] || RISK_COLORS.Moderate;
                  return (
                    <div
                      key={a.id}
                      role="button"
                      onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); navigate(`/history/${a.id}`); }}
                      className="flex w-full items-center gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-surface-container-low transition-all duration-150 cursor-pointer"
                    >
                      <div className="h-9 w-9 rounded-xl overflow-hidden bg-surface-container shrink-0">
                        <img
                          src={getImageUrl(a.image_path)}
                          alt={a.crop_name}
                          className="w-full h-full object-cover"
                          onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-foreground capitalize">{a.crop_name}</p>
                        <p className="text-[11px] text-muted-foreground/70 truncate">
                          {a.top_prediction
                            ? a.top_prediction.replace(/___/g, " - ").replace(/_/g, " ")
                            : new Date(a.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                        </p>
                      </div>
                      <span className="text-xs font-bold tabular-nums" style={{ color: riskColor.hex }}>
                        {a.risk_score.toFixed(0)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* No results */}
            {q && filteredPages.length === 0 && filteredAnalyses.length === 0 && (
              <div className="px-3 py-8 text-center">
                <p className="text-sm text-muted-foreground/60">No results for &quot;{query}&quot;</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Spacer */}
      <div className="flex-1" />

      {/* Notifications */}
      <AlertBell />
    </header>
  );
}
