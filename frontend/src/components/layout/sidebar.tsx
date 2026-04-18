"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Plant,
  SquaresFour,
  MagnifyingGlass,
  Play,
  ClockCounterClockwise,
  BookOpen,
  CaretLeft,
  CaretRight,
  List,
  X,
  SignOut,
  Leaf,
  Camera,
  Bell,
  StackSimple,
  Gear,
} from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/providers/auth-provider";
import { MapTrifold } from "@phosphor-icons/react";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: SquaresFour, description: "Overview & stats" },
  { href: "/analyze", label: "New Analysis", icon: MagnifyingGlass, description: "Upload & analyze" },
  { href: "/scout", label: "Scout", icon: Camera, description: "Offline field capture" },
  { href: "/farms", label: "Farms & Fields", icon: MapTrifold, description: "Manage your fields" },
  { href: "/alerts", label: "Alerts", icon: Bell, description: "Weather-triggered risk" },
  { href: "/batches", label: "Batch Upload", icon: StackSimple, description: "Drone missions & bulk" },
  { href: "/demo", label: "Demo Scenarios", icon: Play, description: "Pre-built examples" },
  { href: "/history", label: "History", icon: ClockCounterClockwise, description: "Past analyses" },
  { href: "/settings", label: "Settings", icon: Gear, description: "Exports, integrations, language" },
  { href: "/about", label: "Documentation", icon: BookOpen, description: "How it works" },
];

export function Sidebar() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, signOut } = useAuth();
  const initials = (user?.email || "?").charAt(0).toUpperCase();

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname.startsWith(href);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col">
      {/* Logo + Collapse Toggle */}
      <div className={cn(
        "flex items-center",
        collapsed ? "flex-col gap-3 px-3 py-5" : "h-[68px] gap-3 px-5"
      )}>
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl gradient-primary text-primary-foreground shadow-[0_2px_8px_-2px_rgba(0,54,41,0.3)]">
          <Plant size={20} weight="bold" />
        </div>
        {!collapsed && (
          <div className="flex flex-col flex-1 min-w-0">
            <span className="text-base font-bold tracking-tight text-sidebar-foreground">
              CropGuard
            </span>
            <span className="text-label-upper text-sidebar-muted">
              Crop Intelligence
            </span>
          </div>
        )}
        <button
          onClick={() => setCollapsed(!collapsed)}
          className={cn(
            "hidden md:flex shrink-0 items-center justify-center rounded-xl transition-all duration-200",
            collapsed
              ? "h-9 w-9 bg-surface-container-low text-sidebar-foreground hover:bg-primary/10 hover:text-primary"
              : "h-8 w-8 text-sidebar-muted hover:bg-surface-container-low hover:text-sidebar-foreground"
          )}
        >
          {collapsed ? <CaretRight size={16} weight="bold" /> : <CaretLeft size={16} />}
        </button>
      </div>

      {/* Organic divider */}
      <div className="mx-5 section-divide" />

      {/* Navigation */}
      <nav className="flex-1 space-y-0.5 px-3 py-5">
        <p className={cn(
          "px-3 pb-3 text-label-upper text-sidebar-muted",
          collapsed && "sr-only"
        )}>
          Menu
        </p>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200",
                active
                  ? "bg-primary/8 text-primary"
                  : "text-sidebar-muted hover:bg-surface-container-low hover:text-sidebar-foreground",
                collapsed && "justify-center px-2",
              )}
              title={collapsed ? item.label : undefined}
            >
              {active && (
                <motion.div
                  layoutId="sidebar-active"
                  className="absolute left-0 top-1/2 -translate-y-1/2 h-7 w-[3px] rounded-r-full gradient-primary"
                  transition={{ type: "spring", stiffness: 300, damping: 30 }}
                />
              )}
              <Icon
                size={20}
                weight={active ? "duotone" : "regular"}
                className="shrink-0"
              />
              {!collapsed && (
                <span className={cn(active && "font-semibold")}>{item.label}</span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* User Profile Section */}
      <div className="mx-3 mb-3">
        {collapsed ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl bg-surface-container-low p-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10">
              <Leaf size={16} className="text-primary" weight="fill" />
            </div>
          </div>
        ) : (
          <div className="rounded-2xl bg-surface-container-low p-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary font-semibold text-sm">
                {user ? initials : <Leaf size={18} className="text-primary" weight="fill" />}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-sidebar-foreground truncate">
                  {user?.email || "Guest"}
                </p>
                <p className="text-label-upper text-sidebar-muted mt-0.5">
                  {user ? "Signed in" : "Not signed in"}
                </p>
              </div>
              {user ? (
                <button
                  type="button"
                  onClick={() => signOut()}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-sidebar-muted hover:text-sidebar-foreground hover:bg-surface-container transition-all duration-200"
                  title="Sign out"
                >
                  <SignOut size={16} />
                </button>
              ) : null}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile toggle button */}
      <button
        className="fixed top-4 left-4 z-50 md:hidden flex h-10 w-10 items-center justify-center rounded-xl glass shadow-[var(--shadow-elevated)]"
        onClick={() => setMobileOpen(!mobileOpen)}
      >
        {mobileOpen ? <X size={20} /> : <List size={20} />}
      </button>

      {/* Mobile overlay */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm md:hidden"
            onClick={() => setMobileOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* Mobile sidebar */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.aside
            initial={{ x: -280 }}
            animate={{ x: 0 }}
            exit={{ x: -280 }}
            transition={{ type: "spring", damping: 25, stiffness: 300 }}
            className="fixed top-0 left-0 z-40 h-full w-[280px] bg-sidebar md:hidden shadow-[var(--shadow-float)]"
          >
            {sidebarContent}
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Desktop sidebar */}
      <aside
        className={cn(
          "hidden md:flex flex-col bg-sidebar transition-all duration-300 ease-[cubic-bezier(0.4,0,0.2,1)]",
          collapsed ? "w-[72px]" : "w-[260px]",
        )}
      >
        {sidebarContent}
      </aside>
    </>
  );
}
