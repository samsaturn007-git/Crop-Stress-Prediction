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
  PageHead,
  Pill,
  Segment,
  Eyebrow,
  type PillProps,
} from "@/components/ui/primitives";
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

const SEVERITY_PILL_TONE: Record<string, PillProps["tone"]> = {
  severe: "sev",
  high: "high",
  moderate: "mod",
  low: "low",
};

const STRESS_META: Record<
  "heat" | "water" | "waterlog",
  { label: string; icon: typeof Thermometer; tone: PillProps["tone"]; varName: string }
> = {
  heat: { label: "Heat stress", icon: Thermometer, tone: "heat", varName: "var(--heat)" },
  water: { label: "Water stress (drought)", icon: Drop, tone: "drought", varName: "var(--drought)" },
  waterlog: { label: "Waterlogging", icon: CloudRain, tone: "water", varName: "var(--water)" },
};

type Filter = "all" | "unread" | "ack";
type StressFilter = "" | "heat" | "water" | "waterlog";
type TabKey = "rule" | "stress";

function prettyFeature(name: string): string {
  return name.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function AlertsPage() {
  const [tab, setTab] = useState<TabKey>("stress");

  // rule-based alerts
  const [alerts, setAlerts] = useState<FiredAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>("all");
  const [severityFilter, setSeverityFilter] = useState<string>("");

  // stress-forecast alerts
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
    return alerts.filter((a) => {
      if (filter === "unread" && a.acknowledged_at) return false;
      if (filter === "ack" && !a.acknowledged_at) return false;
      if (severityFilter && a.severity !== severityFilter) return false;
      return true;
    });
  }, [alerts, filter, severityFilter]);

  const handleAck = async (id: string) => {
    await acknowledgeAlert(id).catch(() => {});
    setAlerts((prev) =>
      prev.map((a) =>
        a.id === id ? { ...a, acknowledged_at: new Date().toISOString() } : a,
      ),
    );
  };

  const handleAckAll = async () => {
    await acknowledgeAllAlerts().catch(() => {});
    setAlerts((prev) =>
      prev.map((a) => ({
        ...a,
        acknowledged_at: a.acknowledged_at ?? new Date().toISOString(),
      })),
    );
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

  const openCount = alerts.filter((a) => !a.acknowledged_at).length;

  return (
    <div className="page animate-in" style={{ padding: 0 }}>
      <PageHead
        eyebrow="Alerts · lead-time stress inbox"
        title="Alert inbox"
        sub="Lead-time stress forecasts and weather-rule notifications for your fields."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={togglePush} disabled={pushBusy}>
              {pushEnabled ? <BellSlash size={14} /> : <BellRinging size={14} />}
              {pushEnabled ? "Disable push" : "Enable push"}
            </Button>
            <Button variant="outline" size="sm" onClick={handleAckAll}>
              <CheckCircle size={14} /> Mark all read
            </Button>
          </>
        }
      />

      {/* Tab switcher (Segment) */}
      <div style={{ marginBottom: "var(--gap)" }}>
        <Segment<TabKey>
          value={tab}
          onChange={setTab}
          options={[
            { value: "stress", label: "Stress forecast" },
            { value: "rule", label: `Weather rules${openCount ? ` · ${openCount}` : ""}` },
          ]}
        />
      </div>

      {tab === "stress" ? (
        <>
          {/* Stress-type filter */}
          <div className="row wrap" style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: "var(--gap)" }}>
            {(["", "heat", "water", "waterlog"] as StressFilter[]).map((s) => {
              const active = stressTypeFilter === s;
              const meta = s ? STRESS_META[s] : null;
              return (
                <button
                  key={s || "any"}
                  type="button"
                  onClick={() => setStressTypeFilter(s)}
                  className={`pill ${active ? (meta?.tone ?? "moss") : ""}`}
                  style={{ cursor: "pointer", border: active ? "transparent" : undefined }}
                >
                  {meta?.icon ? (
                    <meta.icon size={11} weight="fill" />
                  ) : null}
                  {s ? meta!.label : "Any stress"}
                </button>
              );
            })}
          </div>

          {stressLoading && (
            <p className="text-sm text-ink-3" style={{ fontFamily: "var(--font-mono)" }}>
              Loading…
            </p>
          )}

          {!stressLoading && stressAlerts.length === 0 && (
            <Card className="p-10 flex flex-col items-center text-center gap-3">
              <Bell size={32} className="text-ink-4" />
              <p className="text-sm text-ink-3">
                No stress-forecast alerts have crossed the threshold yet.
              </p>
              <p className="text-xs text-ink-4 max-w-md">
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
                    style={{
                      backgroundColor: `color-mix(in oklab, ${meta.varName} 14%, transparent)`,
                      color: meta.varName,
                    }}
                  >
                    <Icon size={18} weight="fill" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-medium text-ink">{meta.label}</p>
                      <Pill tone={meta.tone} mono>
                        {(a.probability * 100).toFixed(0)}% · +{a.lead_hours}h
                      </Pill>
                    </div>
                    <p className="text-sm text-ink-2 mt-1.5">
                      {a.payload?.mitigation?.[0] ||
                        "Threshold-crossing forecast logged."}
                    </p>
                    <div
                      className="flex items-center gap-3 mt-2 text-xs text-ink-3 flex-wrap"
                      style={{ fontFamily: "var(--font-mono)" }}
                    >
                      <span>{new Date(a.fired_at).toLocaleString()}</span>
                      {a.payload?.lat != null && a.payload?.lon != null && (
                        <span>
                          · {a.payload.lat.toFixed(2)}, {a.payload.lon.toFixed(2)}
                        </span>
                      )}
                      {a.field_id && (
                        <Link
                          href={`/fields/${a.field_id}`}
                          className="text-moss hover:underline"
                          onClick={(e) => e.stopPropagation()}
                        >
                          Open field
                        </Link>
                      )}
                    </div>

                    {expanded && (
                      <div className="mt-4 space-y-3 border-t border-rule-soft pt-3">
                        {a.payload?.top_drivers?.length ? (
                          <div>
                            <div className="flex items-center gap-1.5 text-xs font-medium text-ink-2 mb-2">
                              <Brain size={12} className="text-moss" weight="duotone" />
                              Top model drivers
                            </div>
                            <ul className="space-y-1">
                              {a.payload.top_drivers.slice(0, 5).map((d) => (
                                <li
                                  key={d.feature}
                                  className="flex items-center justify-between text-xs"
                                >
                                  <span className="text-ink-3">
                                    {prettyFeature(d.feature)}
                                  </span>
                                  <span
                                    className="tabular-nums font-medium"
                                    style={{
                                      color:
                                        d.contribution >= 0
                                          ? "var(--moss)"
                                          : "var(--heat)",
                                      fontFamily: "var(--font-mono)",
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
                            <p className="text-xs font-medium text-ink-2 mb-1">
                              Suggested mitigation
                            </p>
                            <ul className="list-disc pl-4 space-y-0.5 text-xs text-ink-3">
                              {a.payload.mitigation.map((m, i) => (
                                <li key={i}>{m}</li>
                              ))}
                            </ul>
                          </div>
                        ) : null}
                        <Eyebrow style={{ fontSize: 9 }}>
                          Model {a.payload?.model_version} · confidence{" "}
                          {((a.payload?.confidence ?? 0) * 100).toFixed(0)}%
                        </Eyebrow>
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
          {/* Status + severity filters */}
          <div
            className="row wrap"
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              gap: 10,
              marginBottom: "var(--gap)",
            }}
          >
            <Segment<Filter>
              value={filter}
              onChange={setFilter}
              options={[
                { value: "all", label: "All" },
                { value: "unread", label: `Unread${openCount ? ` · ${openCount}` : ""}` },
                { value: "ack", label: "Acknowledged" },
              ]}
            />
            <div
              style={{
                width: 1,
                height: 20,
                background: "var(--rule)",
                margin: "0 6px",
              }}
            />
            <div className="row wrap" style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {["", "severe", "high", "moderate", "low"].map((sev) => {
                const active = severityFilter === sev;
                const tone = sev ? SEVERITY_PILL_TONE[sev] : "moss";
                return (
                  <button
                    key={sev || "any"}
                    type="button"
                    onClick={() => setSeverityFilter(sev)}
                    className={`pill ${active ? tone : ""}`}
                    style={{
                      cursor: "pointer",
                      textTransform: "capitalize",
                    }}
                  >
                    {sev || "Any severity"}
                  </button>
                );
              })}
            </div>
          </div>

          {loading && (
            <p className="text-sm text-ink-3" style={{ fontFamily: "var(--font-mono)" }}>
              Loading…
            </p>
          )}

          {!loading && filtered.length === 0 && (
            <Card className="p-10 flex flex-col items-center text-center gap-3">
              <Bell size={32} className="text-ink-4" />
              <p className="text-sm text-ink-3">No alerts match this filter.</p>
              <Link href="/fields" className="text-xs text-moss underline">
                Set up alert rules on a field
              </Link>
            </Card>
          )}

          <div className="space-y-3">
            {filtered.map((a) => {
              const tone = SEVERITY_PILL_TONE[a.severity] ?? "mod";
              const unread = !a.acknowledged_at;
              return (
                <Card
                  key={a.id}
                  className={`p-4 flex gap-3 ${
                    unread ? "ring-1 ring-moss-2/25" : ""
                  }`}
                  style={
                    unread
                      ? { borderLeft: "3px solid var(--moss)" }
                      : undefined
                  }
                >
                  <span
                    className={`status-dot ${unread ? "open" : "done"}`}
                    style={{ marginTop: 6 }}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-medium capitalize text-ink">
                        {a.rule_type.replace(/_/g, " ")}
                      </p>
                      <Pill tone={tone} mono>
                        {a.severity}
                      </Pill>
                      {a.trigger_date && (
                        <span
                          className="text-xs text-ink-3"
                          style={{ fontFamily: "var(--font-mono)" }}
                        >
                          · triggers {a.trigger_date}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-ink-2 mt-1.5">{a.message}</p>
                    <div
                      className="flex items-center gap-3 mt-2 text-xs text-ink-3"
                      style={{ fontFamily: "var(--font-mono)" }}
                    >
                      <span>{new Date(a.fired_at).toLocaleString()}</span>
                      {a.field_id && (
                        <Link
                          href={`/fields/${a.field_id}`}
                          className="text-moss hover:underline"
                        >
                          Open field
                        </Link>
                      )}
                      {a.field_id && (
                        <Link
                          href={`/analyze?field_id=${a.field_id}`}
                          className="text-moss hover:underline"
                        >
                          Analyze now
                        </Link>
                      )}
                    </div>
                  </div>
                  {unread && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleAck(a.id)}
                    >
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
