"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Bell,
  CheckCircle,
  BellSlash,
  BellRinging,
  Thermometer,
  Drop,
  CloudRain,
  Brain,
} from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  acknowledgeAlert,
  acknowledgeAllAlerts,
  listAlerts,
  listStressAlerts,
  type FiredAlert,
  type StressAlert,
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

const STRESS_META: Record<
  "heat" | "water" | "waterlog",
  { label: string; icon: typeof Thermometer; accent: string }
> = {
  heat: { label: "Heat stress", icon: Thermometer, accent: "#ef4444" },
  water: { label: "Water stress (drought)", icon: Drop, accent: "#f59e0b" },
  waterlog: { label: "Waterlogging", icon: CloudRain, accent: "#3b82f6" },
};

type Filter = "all" | "unread" | "ack";
type StressFilter = "" | "heat" | "water" | "waterlog";
type TabKey = "rule" | "stress";

function prettyFeature(name: string): string {
  return name.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function AlertsPage() {
  const [tab, setTab] = useState<TabKey>("rule");

  // rule-based alerts
  const [alerts, setAlerts] = useState<FiredAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>("all");
  const [severityFilter, setSeverityFilter] = useState<string>("");

  // stress-forecast alerts (Phase 3)
  const [stressAlerts, setStressAlerts] = useState<StressAlert[]>([]);
  const [stressLoading, setStressLoading] = useState(true);
  const [stressTypeFilter, setStressTypeFilter] = useState<StressFilter>("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // push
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

  const loadStress = useCallback(async () => {
    setStressLoading(true);
    try {
      const { alerts } = await listStressAlerts({
        stress_type: stressTypeFilter || undefined,
      });
      setStressAlerts(alerts);
    } catch {} finally {
      setStressLoading(false);
    }
  }, [stressTypeFilter]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { loadStress(); }, [loadStress]);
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
            Lead-time stress forecasts and weather-rule notifications for your fields.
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

      {/* Tab switcher */}
      <div className="inline-flex items-center gap-1 rounded-xl bg-surface-container-low p-1">
        <button
          onClick={() => setTab("stress")}
          className={`px-4 py-1.5 rounded-lg text-xs font-medium transition-colors ${
            tab === "stress"
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Stress forecast
        </button>
        <button
          onClick={() => setTab("rule")}
          className={`px-4 py-1.5 rounded-lg text-xs font-medium transition-colors ${
            tab === "rule"
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Weather rules
        </button>
      </div>

      {tab === "stress" ? (
        <>
          <div className="flex items-center gap-2 flex-wrap">
            {(["", "heat", "water", "waterlog"] as StressFilter[]).map((s) => (
              <button
                key={s || "any"}
                onClick={() => setStressTypeFilter(s)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors ${
                  stressTypeFilter === s
                    ? "bg-primary text-primary-foreground"
                    : "bg-surface-container-low text-muted-foreground hover:bg-surface-container"
                }`}
              >
                {s ? STRESS_META[s].label : "Any stress"}
              </button>
            ))}
          </div>

          {stressLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
          {!stressLoading && stressAlerts.length === 0 && (
            <Card className="p-10 flex flex-col items-center text-center gap-3">
              <Bell size={32} className="text-muted-foreground/40" />
              <p className="text-sm text-muted-foreground">
                No stress-forecast alerts have crossed the threshold yet.
              </p>
              <p className="text-xs text-muted-foreground/70 max-w-md">
                The BiLSTM forecast poller fires an alert when heat, water, or
                waterlogging probability exceeds 60% at the 48h horizon.
              </p>
            </Card>
          )}
          <div className="space-y-3">
            {stressAlerts.map((a) => {
              const meta = STRESS_META[a.stress_type] || STRESS_META.heat;
              const Icon = meta.icon;
              const expanded = expandedId === a.id;
              return (
                <Card
                  key={a.id}
                  className="p-4 flex gap-3 items-start cursor-pointer"
                  onClick={() => setExpandedId(expanded ? null : a.id)}
                >
                  <div
                    className="h-10 w-10 shrink-0 rounded-xl flex items-center justify-center"
                    style={{ backgroundColor: `${meta.accent}18`, color: meta.accent }}
                  >
                    <Icon size={18} weight="fill" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <p className="text-sm font-medium">{meta.label}</p>
                      <span className="text-xs text-muted-foreground uppercase">
                        {(a.probability * 100).toFixed(0)}% · +{a.lead_hours}h
                      </span>
                    </div>
                    <p className="text-sm text-muted-foreground mt-1">
                      {(a.payload?.mitigation?.[0]) || "Threshold-crossing forecast logged."}
                    </p>
                    <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground/70 flex-wrap">
                      <span>{new Date(a.fired_at).toLocaleString()}</span>
                      <span>
                        · {a.payload?.lat?.toFixed(2)}, {a.payload?.lon?.toFixed(2)}
                      </span>
                      {a.field_id && (
                        <Link
                          href={`/fields/${a.field_id}`}
                          className="text-primary hover:underline"
                          onClick={(e) => e.stopPropagation()}
                        >
                          Open field
                        </Link>
                      )}
                    </div>

                    {expanded && (
                      <div className="mt-4 space-y-3 border-t border-foreground/5 pt-3">
                        {a.payload?.top_drivers?.length ? (
                          <div>
                            <div className="flex items-center gap-1.5 text-xs font-medium text-foreground/80 mb-2">
                              <Brain size={12} className="text-primary" weight="duotone" />
                              Top model drivers
                            </div>
                            <ul className="space-y-1">
                              {a.payload.top_drivers.slice(0, 5).map((d) => (
                                <li
                                  key={d.feature}
                                  className="flex items-center justify-between text-xs"
                                >
                                  <span className="text-muted-foreground">
                                    {prettyFeature(d.feature)}
                                  </span>
                                  <span
                                    className="tabular-nums font-medium"
                                    style={{
                                      color:
                                        d.contribution >= 0 ? "#10b981" : "#ef4444",
                                    }}
                                  >
                                    {d.contribution >= 0 ? "+" : ""}
                                    {d.contribution.toFixed(3)}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : null}
                        {a.payload?.mitigation?.length ? (
                          <div>
                            <p className="text-xs font-medium text-foreground/80 mb-1">
                              Suggested mitigation
                            </p>
                            <ul className="list-disc pl-4 space-y-0.5 text-xs text-muted-foreground">
                              {a.payload.mitigation.map((m, i) => (
                                <li key={i}>{m}</li>
                              ))}
                            </ul>
                          </div>
                        ) : null}
                        <div className="text-[10px] text-muted-foreground/60 uppercase tracking-wider">
                          Model {a.payload?.model_version} · confidence{" "}
                          {((a.payload?.confidence ?? 0) * 100).toFixed(0)}%
                        </div>
                      </div>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        </>
      ) : (
        <>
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
        </>
      )}
    </div>
  );
}
