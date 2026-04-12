"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { Bell, User, CaretRight, MagnifyingGlass, CalendarBlank } from "@phosphor-icons/react";

const ROUTE_LABELS: Record<string, string> = {
  "/": "Dashboard",
  "/analyze": "New Analysis",
  "/demo": "Demo Scenarios",
  "/history": "History",
  "/about": "Documentation",
};

function getBreadcrumbs(pathname: string) {
  const crumbs: { label: string; href: string }[] = [
    { label: "Dashboard", href: "/" },
  ];

  if (pathname === "/") return crumbs;

  const segments = pathname.split("/").filter(Boolean);
  let currentPath = "";

  for (let i = 0; i < segments.length; i++) {
    currentPath += `/${segments[i]}`;
    const label = ROUTE_LABELS[currentPath];
    if (label) {
      crumbs.push({ label, href: currentPath });
    } else {
      crumbs.push({
        label: segments[i].length > 12
          ? `${segments[i].slice(0, 12)}...`
          : segments[i],
        href: currentPath,
      });
    }
  }

  return crumbs;
}

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function getFormattedDate() {
  return new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export function TopBar() {
  const pathname = usePathname();
  const breadcrumbs = getBreadcrumbs(pathname);

  return (
    <header className="flex h-16 shrink-0 items-center justify-between border-b border-border bg-card/80 backdrop-blur-sm pl-16 pr-6 md:px-6">
      {/* Left: Breadcrumbs */}
      <div className="flex flex-col">
        <nav className="flex items-center gap-1.5 text-sm">
          {breadcrumbs.map((crumb, i) => (
            <span key={crumb.href} className="flex items-center gap-1.5">
              {i > 0 && (
                <CaretRight size={10} className="text-muted-foreground/50" />
              )}
              {i === breadcrumbs.length - 1 ? (
                <span className="font-semibold text-foreground">
                  {crumb.label}
                </span>
              ) : (
                <Link
                  href={crumb.href}
                  className="text-muted-foreground hover:text-foreground transition-colors"
                >
                  {crumb.label}
                </Link>
              )}
            </span>
          ))}
        </nav>
        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground mt-0.5">
          <CalendarBlank size={11} />
          <span>{getFormattedDate()}</span>
        </div>
      </div>

      {/* Right side */}
      <div className="flex items-center gap-3">
        {/* Search */}
        <div className="hidden md:flex items-center gap-2 rounded-xl bg-muted/60 px-3 py-2 text-sm text-muted-foreground w-56 cursor-pointer hover:bg-muted transition-colors">
          <MagnifyingGlass size={14} />
          <span className="text-xs">Search...</span>
          <kbd className="ml-auto text-[10px] font-medium bg-background rounded px-1.5 py-0.5 border border-border">
            /
          </kbd>
        </div>

        {/* Notifications */}
        <button className="relative flex h-9 w-9 items-center justify-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground transition-colors">
          <Bell size={18} />
          <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-primary animate-pulse-dot" />
        </button>

        {/* Divider */}
        <div className="h-6 w-px bg-border" />

        {/* User */}
        <div className="flex items-center gap-2.5 cursor-pointer hover:bg-muted rounded-xl px-2 py-1.5 transition-colors">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg gradient-primary text-white text-xs font-bold">
            CG
          </div>
          <div className="hidden md:flex flex-col">
            <span className="text-xs font-semibold text-foreground">CropGuard</span>
            <span className="text-[10px] text-muted-foreground">{getGreeting()}</span>
          </div>
        </div>
      </div>
    </header>
  );
}
