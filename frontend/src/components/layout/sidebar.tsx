"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  SquaresFour,
  MagnifyingGlass,
  Play,
  ClockCounterClockwise,
  BookOpen,
  List,
  X,
  SignOut,
  Leaf,
  Bell,
  StackSimple,
  Gear,
  MapTrifold,
} from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/providers/auth-provider";
import { alertsUnreadCount } from "@/lib/api";

type NavItem = {
  href: string;
  label: string;
  icon: React.ElementType;
  badge?: string;
};

const NAV_PRIMARY: NavItem[] = [
  { href: "/", label: "Dashboard", icon: SquaresFour },
  { href: "/analyze", label: "Analyze", icon: MagnifyingGlass },
  { href: "/farms", label: "Fields", icon: MapTrifold },
  { href: "/alerts", label: "Alerts", icon: Bell },
];

const NAV_SECONDARY: NavItem[] = [
  { href: "/batches", label: "Batches", icon: StackSimple },
  { href: "/demo", label: "Demo", icon: Play },
  { href: "/history", label: "History", icon: ClockCounterClockwise },
];

const NAV_SYSTEM: NavItem[] = [
  { href: "/settings", label: "Settings", icon: Gear },
  { href: "/about", label: "Docs", icon: BookOpen },
];

export function Sidebar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const { user, signOut } = useAuth();
  const initials = (user?.email || "?").charAt(0).toUpperCase();

  // Poll the unread alert count while signed in. Silent-fail on network/auth
  // errors — the badge just stays at 0.
  useEffect(() => {
    if (!user) {
      setUnread(0);
      return;
    }
    let cancelled = false;
    const refresh = async () => {
      try {
        const { count } = await alertsUnreadCount();
        if (!cancelled) setUnread(count);
      } catch {
        /* ignore */
      }
    };
    void refresh();
    const id = setInterval(refresh, 60_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [user, pathname]);

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname.startsWith(href);
  };

  const renderItem = (item: NavItem) => {
    const Icon = item.icon;
    const active = isActive(item.href);
    // Dynamic badge for /alerts: real unread count (hidden when 0).
    const badge =
      item.href === "/alerts"
        ? unread > 0
          ? unread > 99
            ? "99+"
            : String(unread)
          : undefined
        : item.badge;
    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={() => setMobileOpen(false)}
        className={cn(
          "group relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition-colors",
          active
            ? "bg-card text-ink shadow-[0_1px_2px_rgba(0,0,0,0.04),0_0_0_1px_var(--rule)]"
            : "text-ink-2 hover:bg-moss-tint hover:text-ink",
        )}
      >
        <Icon
          size={17}
          weight={active ? "duotone" : "regular"}
          className="shrink-0"
        />
        <span>{item.label}</span>
        {badge && (
          <span className="ml-auto inline-grid h-[18px] min-w-[18px] place-items-center rounded-full bg-heat px-1.5 text-[10px] font-semibold text-white">
            {badge}
          </span>
        )}
      </Link>
    );
  };

  const section = (title: string, items: NavItem[]) => (
    <div className="flex flex-col gap-0.5">
      <p className="px-2.5 pt-3.5 pb-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-ink-4">
        {title}
      </p>
      {items.map(renderItem)}
    </div>
  );

  const sidebarContent = (
    <div className="flex h-full flex-col gap-1 px-3.5 py-[22px]">
      {/* Brand */}
      <div className="flex items-center gap-2.5 px-2.5 pb-4">
        <div
          className="grid h-7 w-7 place-items-center rounded-lg text-white"
          style={{
            background: "var(--moss)",
            fontFamily: "var(--font-display)",
            fontWeight: 600,
            fontSize: 14,
          }}
          aria-hidden
        >
          ◐
        </div>
        <div
          className="text-[16px] font-semibold tracking-[-0.01em]"
          style={{ fontFamily: "var(--font-display)" }}
        >
          CropGuard
        </div>
      </div>

      {/* Navigation groups */}
      {section("Workspace", NAV_PRIMARY)}
      {section("Tools", NAV_SECONDARY)}

      <div className="flex-1" />

      {section("System", NAV_SYSTEM)}

      {/* User card */}
      <div className="mt-2 flex items-center gap-2.5 rounded-[10px] border border-rule bg-card p-2.5">
        <div
          className="grid h-8 w-8 place-items-center rounded-full bg-moss-tint text-[13px] font-semibold text-ink"
          style={{ fontFamily: "var(--font-display)" }}
        >
          {user ? initials : <Leaf size={14} className="text-moss" weight="fill" />}
        </div>
        <div className="flex-1 min-w-0">
          <p className="truncate text-[12.5px] font-semibold text-ink">
            {user?.email || "Guest"}
          </p>
          <p className="font-mono text-[9.5px] uppercase tracking-[0.08em] text-ink-3">
            {user ? "Signed in" : "Not signed in"}
          </p>
        </div>
        {user && (
          <button
            type="button"
            onClick={() => signOut()}
            className="grid h-7 w-7 place-items-center rounded-md text-ink-3 transition-colors hover:bg-paper-dim hover:text-ink"
            title="Sign out"
          >
            <SignOut size={14} />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile toggle */}
      <button
        className="fixed top-4 left-4 z-50 flex h-10 w-10 items-center justify-center rounded-lg border border-rule bg-card shadow-[var(--shadow-elevated)] md:hidden"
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
            className="fixed top-0 left-0 z-40 h-full w-[260px] border-r border-rule bg-paper-dim md:hidden"
          >
            {sidebarContent}
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Desktop sidebar */}
      <aside
        className={cn(
          "hidden md:flex md:flex-col md:w-[232px] md:shrink-0",
          "border-r border-rule bg-paper-dim",
          "sticky top-0 h-screen",
        )}
      >
        {sidebarContent}
      </aside>
    </>
  );
}
