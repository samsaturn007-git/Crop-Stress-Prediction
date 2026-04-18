"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Bell, CheckCircle, BellSlash, BellRinging } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  acknowledgeAlert,
  acknowledgeAllAlerts,
  listAlerts,
  type FiredAlert,
} from "@/lib/api";
import {
  isPushSubscribed,
  subscribeToPush,
  unsubscribeFromPush,
} from "@/lib/push";

const SEVERITY_COLORS: Record<string, string> = {
  severe: "#ef4444",
  high: "#f97316",
  moderate: "#eab308",
  low: "#40916C",
};

type Filter = "all" | "unread" | "ack";

export default function AlertsPage() {
  const [alerts, setAlerts] = useState<FiredAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>("all");
  const [severityFilter, setSeverityFilter] = useState<string>("");
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { alerts } = await listAlerts();
      setAlerts(alerts);
    } catch {} finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { isPushSubscribed().then(setPushEnabled); }, []);

  const filtered = useMemo(() => {
    return alerts.filter(a => {
      if (filter === "unread" && a.acknowledged_at) return false;
      if (filter === "ack" && !a.acknowledged_at) return false;
      if (severityFilter && a.severity !== severityFilter) return false;
      return true;
    });
  }, [alerts, filter, severityFilter]);

  const handleAck = async (id: string) => {
    await acknowledgeAlert(id).catch(() => {});
    setAlerts(prev => prev.map(a => a.id === id ? { ...a, acknowledged_at: new Date().toISOString() } : a));
  };

  const handleAckAll = async () => {
    await acknowledgeAllAlerts().catch(() => {});
    setAlerts(prev => prev.map(a => ({ ...a, acknowledged_at: a.acknowledged_at ?? new Date().toISOString() })));
  };

  const togglePush = async () => {
    setPushBusy(true);
    try {
      if (pushEnabled) {
        await unsubscribeFromPush();
        setPushEnabled(false);
      } else {
        const ok = await subscribeToPush();
        setPushEnabled(ok);
      }
    } finally {
      setPushBusy(false);
    }
  };

  return (
    <div className="flex-1 overflow-auto p-6 md:p-8 space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="font-heading text-2xl font-semibold">Alerts</h1>
          <p className="text-sm text-muted-foreground">
            Weather-triggered disease-risk notifications for your fields.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={togglePush} disabled={pushBusy}>
            {pushEnabled ? <BellSlash /> : <BellRinging />}
            {pushEnabled ? "Disable browser push" : "Enable browser push"}
          </Button>
          <Button variant="outline" size="sm" onClick={handleAckAll}>
            <CheckCircle /> Mark all read
          </Button>
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {(["all", "unread", "ack"] as Filter[]).map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors ${filter === f ? "bg-primary text-primary-foreground" : "bg-surface-container-low text-muted-foreground hover:bg-surface-container"}`}
          >
            {f === "ack" ? "Acknowledged" : f}
          </button>
        ))}
        <div className="h-4 w-px bg-foreground/10 mx-1" />
        {["", "severe", "high", "moderate", "low"].map(sev => (
          <button
            key={sev || "any"}
            onClick={() => setSeverityFilter(sev)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors ${severityFilter === sev ? "bg-primary text-primary-foreground" : "bg-surface-container-low text-muted-foreground hover:bg-surface-container"}`}
          >
            {sev || "Any severity"}
          </button>
        ))}
      </div>

      {loading && <p className="text-sm text-muted-foreground">Loading…</p>}
      {!loading && filtered.length === 0 && (
        <Card className="p-10 flex flex-col items-center text-center gap-3">
          <Bell size={32} className="text-muted-foreground/40" />
          <p className="text-sm text-muted-foreground">No alerts match this filter.</p>
          <Link href="/fields" className="text-xs text-primary underline">
            Set up alert rules on a field
          </Link>
        </Card>
      )}
      <div className="space-y-3">
        {filtered.map(a => {
          const color = SEVERITY_COLORS[a.severity] || "#eab308";
          const unread = !a.acknowledged_at;
          return (
            <Card key={a.id} className={`p-4 flex gap-3 ${unread ? "ring-1 ring-primary/20" : ""}`}>
              <div className="h-3 w-3 mt-1 rounded-full shrink-0" style={{ backgroundColor: color }} />
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline gap-2 flex-wrap">
                  <p className="text-sm font-medium capitalize">{a.rule_type.replace(/_/g, " ")}</p>
                  <span className="text-xs text-muted-foreground uppercase">{a.severity}</span>
                  {a.trigger_date && (
                    <span className="text-xs text-muted-foreground">· triggers {a.trigger_date}</span>
                  )}
                </div>
                <p className="text-sm text-muted-foreground mt-1">{a.message}</p>
                <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground/70">
                  <span>{new Date(a.fired_at).toLocaleString()}</span>
                  {a.field_id && (
                    <Link href={`/fields/${a.field_id}`} className="text-primary hover:underline">
                      Open field
                    </Link>
                  )}
                  <Link href={`/analyze?field_id=${a.field_id}`} className="text-primary hover:underline">
                    Analyze now
                  </Link>
                </div>
              </div>
              {unread && (
                <Button variant="ghost" size="sm" onClick={() => handleAck(a.id)}>
                  Mark read
                </Button>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
