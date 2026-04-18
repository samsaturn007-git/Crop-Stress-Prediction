"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, CheckCircle } from "@phosphor-icons/react";
import {
  acknowledgeAlert,
  acknowledgeAllAlerts,
  alertsUnreadCount,
  listAlerts,
  type FiredAlert,
} from "@/lib/api";

const SEVERITY_COLORS: Record<string, string> = {
  severe: "#ef4444",
  high: "#f97316",
  moderate: "#eab308",
  low: "#40916C",
};

export function AlertBell() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(0);
  const [alerts, setAlerts] = useState<FiredAlert[]>([]);
  const [loading, setLoading] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  const loadCount = useCallback(async () => {
    try {
      const { count } = await alertsUnreadCount();
      setCount(count);
    } catch {}
  }, []);

  const loadAlerts = useCallback(async () => {
    setLoading(true);
    try {
      const { alerts } = await listAlerts();
      setAlerts(alerts.slice(0, 8));
    } catch {} finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCount();
    const i = setInterval(loadCount, 60_000);
    return () => clearInterval(i);
  }, [loadCount]);

  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);

  const handleOpen = () => {
    const next = !open;
    setOpen(next);
    if (next) loadAlerts();
  };

  const handleAck = async (id: string) => {
    await acknowledgeAlert(id).catch(() => {});
    setAlerts(prev => prev.map(a => a.id === id ? { ...a, acknowledged_at: new Date().toISOString() } : a));
    setCount(c => Math.max(0, c - 1));
  };

  const handleAckAll = async () => {
    await acknowledgeAllAlerts().catch(() => {});
    setAlerts(prev => prev.map(a => ({ ...a, acknowledged_at: a.acknowledged_at ?? new Date().toISOString() })));
    setCount(0);
  };

  return (
    <div ref={wrapRef} className="relative">
      <button
        onClick={handleOpen}
        className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-muted-foreground hover:bg-surface-container-low hover:text-foreground transition-all duration-200"
        aria-label="Alerts"
      >
        <Bell size={18} />
        {count > 0 && (
          <span className="absolute -top-0.5 -right-0.5 inline-flex h-4 min-w-4 px-1 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white">
            {count > 9 ? "9+" : count}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-[360px] rounded-2xl glass-card shadow-[var(--shadow-float)] overflow-hidden z-50">
          <div className="flex items-center justify-between px-4 py-3 border-b border-foreground/5">
            <p className="text-sm font-medium">Alerts</p>
            {count > 0 && (
              <button
                onClick={handleAckAll}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-[400px] overflow-y-auto">
            {loading && (
              <p className="px-4 py-8 text-center text-xs text-muted-foreground">Loading…</p>
            )}
            {!loading && alerts.length === 0 && (
              <p className="px-4 py-8 text-center text-xs text-muted-foreground">No alerts yet.</p>
            )}
            {!loading && alerts.map(a => {
              const color = SEVERITY_COLORS[a.severity] || "#eab308";
              const unread = !a.acknowledged_at;
              return (
                <div
                  key={a.id}
                  className={`flex gap-3 px-4 py-3 border-b border-foreground/5 hover:bg-surface-container-low cursor-pointer ${unread ? "bg-surface-container-low/50" : ""}`}
                  onClick={() => { setOpen(false); router.push(`/alerts`); }}
                >
                  <div className="h-2 w-2 mt-1.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-foreground capitalize">
                      {a.rule_type.replace(/_/g, " ")}
                    </p>
                    <p className="text-xs text-muted-foreground line-clamp-2">{a.message}</p>
                    <p className="text-[10px] text-muted-foreground/60 mt-1">
                      {new Date(a.fired_at).toLocaleString()}
                    </p>
                  </div>
                  {unread && (
                    <button
                      onClick={(e) => { e.stopPropagation(); handleAck(a.id); }}
                      className="h-6 w-6 flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-surface-container"
                      aria-label="Mark read"
                    >
                      <CheckCircle size={14} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="px-4 py-2 border-t border-foreground/5">
            <Link
              href="/alerts"
              className="block text-center text-xs text-muted-foreground hover:text-foreground"
              onClick={() => setOpen(false)}
            >
              View all alerts
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
