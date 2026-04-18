"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, Plus, Trash, Play } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  listAlertRules,
  createAlertRule,
  patchAlertRule,
  deleteAlertRule,
  evaluateRuleNow,
  type AlertRule,
} from "@/lib/api";

const RULE_PRESETS: Array<{
  type: string;
  label: string;
  description: string;
  defaults: Record<string, unknown>;
}> = [
  {
    type: "late_blight",
    label: "Late Blight Watch",
    description: "Smith Period — min temp > 10°C + ≥11h RH > 90% for 2 days.",
    defaults: { min_temp_c: 10, rh_pct: 90, rh_hours: 11 },
  },
  {
    type: "apple_scab",
    label: "Apple Scab (Mills)",
    description: "Leaf-wetness + temperature threshold for primary infection.",
    defaults: { leaf_wet_rh: 95 },
  },
  {
    type: "heat_stress",
    label: "Heat Stress",
    description: "2+ days at or above 35°C in the 7-day forecast.",
    defaults: { max_temp_c: 35, days: 2 },
  },
  {
    type: "drought",
    label: "Drought",
    description: "< 3mm forecast precipitation + low humidity spells.",
    defaults: { min_precip_mm_7d: 3, min_humidity_pct: 35 },
  },
  {
    type: "custom",
    label: "Custom: RH sustained",
    description: "Humidity above X% for Y consecutive hours.",
    defaults: { rh_pct: 85, hours: 8 },
  },
];

export default function FieldAlertsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [rules, setRules] = useState<AlertRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [customChannels, setCustomChannels] = useState<string[]>(["email"]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { rules } = await listAlertRules(id);
      setRules(rules);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const addPreset = async (preset: typeof RULE_PRESETS[number]) => {
    setCreating(true);
    try {
      const rule = await createAlertRule({
        field_id: id,
        rule_type: preset.type,
        thresholds: preset.defaults,
        channels: customChannels,
      });
      setRules(r => [rule, ...r]);
      toast.success(`${preset.label} enabled`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to create rule");
    } finally {
      setCreating(false);
    }
  };

  const toggleRule = async (rule: AlertRule) => {
    try {
      const updated = await patchAlertRule(rule.id, { enabled: !rule.enabled });
      setRules(r => r.map(x => x.id === rule.id ? updated : x));
    } catch {
      toast.error("Failed to toggle rule");
    }
  };

  const removeRule = async (rule: AlertRule) => {
    try {
      await deleteAlertRule(rule.id);
      setRules(r => r.filter(x => x.id !== rule.id));
      toast.success("Rule deleted");
    } catch {
      toast.error("Failed to delete rule");
    }
  };

  const runNow = async (rule: AlertRule) => {
    toast.info("Evaluating rule against current forecast…");
    try {
      const r = await evaluateRuleNow(rule.id);
      if (r.triggered) toast.success("Alert fired — check your inbox");
      else toast.info("No alert triggered now.");
    } catch {
      toast.error("Evaluation failed");
    }
  };

  const toggleChannel = (ch: string) => {
    setCustomChannels(prev => prev.includes(ch) ? prev.filter(c => c !== ch) : [...prev, ch]);
  };

  return (
    <div className="flex-1 overflow-auto p-6 md:p-8 space-y-6">
      <Link href={`/fields/${id}`} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
        <ArrowLeft size={14} /> Back to field
      </Link>

      <div>
        <h1 className="font-heading text-2xl font-semibold">Field Alerts</h1>
        <p className="text-sm text-muted-foreground">
          Fire a notification when weather forecast crosses an epidemiological threshold.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Notification channels for new rules</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {["email", "push", "webhook"].map(ch => (
            <label key={ch} className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={customChannels.includes(ch)}
                onChange={() => toggleChannel(ch)}
              />
              <span className="capitalize">{ch}</span>
            </label>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Quick-add preset</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2">
          {RULE_PRESETS.map(preset => (
            <div key={preset.type} className="flex items-start justify-between gap-3 p-3 rounded-lg border border-foreground/5">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium">{preset.label}</p>
                <p className="text-xs text-muted-foreground">{preset.description}</p>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => addPreset(preset)}
                disabled={creating}
              >
                <Plus /> Add
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>

      <div>
        <h2 className="font-heading text-lg font-semibold mb-3">Active rules</h2>
        {loading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {!loading && rules.length === 0 && (
          <p className="text-sm text-muted-foreground">No rules yet — add one above.</p>
        )}
        <div className="space-y-2">
          {rules.map(rule => (
            <Card key={rule.id} className="p-4 flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium capitalize">{rule.rule_type.replace(/_/g, " ")}</p>
                <p className="text-xs text-muted-foreground">
                  Channels: {rule.channels.join(", ")} · Thresholds: {JSON.stringify(rule.thresholds)}
                </p>
              </div>
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={rule.enabled}
                  onChange={() => toggleRule(rule)}
                />
                Enabled
              </label>
              <Button variant="outline" size="sm" onClick={() => runNow(rule)}>
                <Play /> Run now
              </Button>
              <Button variant="ghost" size="sm" onClick={() => removeRule(rule)}>
                <Trash className="text-destructive" />
              </Button>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
