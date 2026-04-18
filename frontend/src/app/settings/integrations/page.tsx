"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  ArrowLeft,
  Copy,
  Plus,
  Trash,
  Broadcast as WebhookIcon,
  Key as KeyIcon,
  Plug,
  PaperPlaneTilt,
  CheckCircle,
} from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  connectFarmOS,
  createApiKey,
  createWebhook,
  deleteWebhook,
  disconnectIntegration,
  listApiKeys,
  listIntegrations,
  listWebhooks,
  revokeApiKey,
  testWebhook,
  type ApiKey,
  type Integration,
  type Webhook,
} from "@/lib/api";
import { useI18n } from "@/i18n";

const AVAILABLE_EVENTS = [
  { id: "analysis.created", label: "New analysis created" },
  { id: "analysis.high_risk", label: "High-risk detection" },
  { id: "alert.fired", label: "Alert rule triggered" },
  { id: "batch.completed", label: "Batch upload complete" },
];

export default function IntegrationsPage() {
  const { t } = useI18n();
  const [webhooks, setWebhooks] = useState<Webhook[]>([]);
  const [integrations, setIntegrations] = useState<Integration[]>([]);
  const [apiKeys, setApiKeys] = useState<ApiKey[]>([]);
  const [newSecret, setNewSecret] = useState<{ url: string; secret: string } | null>(null);
  const [newKey, setNewKey] = useState<{ name: string; key: string } | null>(null);
  const [loading, setLoading] = useState(true);

  // Form state
  const [webhookUrl, setWebhookUrl] = useState("");
  const [webhookEvents, setWebhookEvents] = useState<string[]>(["analysis.created"]);
  const [farmosUrl, setFarmosUrl] = useState("");
  const [farmosUser, setFarmosUser] = useState("");
  const [farmosPass, setFarmosPass] = useState("");
  const [keyName, setKeyName] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [wh, integ, keys] = await Promise.allSettled([
        listWebhooks(),
        listIntegrations(),
        listApiKeys(),
      ]);
      if (wh.status === "fulfilled") setWebhooks(wh.value.webhooks);
      if (integ.status === "fulfilled") setIntegrations(integ.value.integrations);
      if (keys.status === "fulfilled") setApiKeys(keys.value.keys);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const handleCreateWebhook = async () => {
    if (!webhookUrl || webhookEvents.length === 0) {
      toast.error("Enter a URL and pick at least one event.");
      return;
    }
    try {
      const hook = await createWebhook({ url: webhookUrl, event_types: webhookEvents });
      if (hook.secret) setNewSecret({ url: hook.url, secret: hook.secret });
      setWebhookUrl("");
      refresh();
      toast.success("Webhook created");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    }
  };

  const handleDeleteWebhook = async (id: string) => {
    if (!confirm("Remove this webhook?")) return;
    await deleteWebhook(id);
    refresh();
  };

  const handleTestWebhook = async (id: string) => {
    try {
      await testWebhook(id);
      toast.success("Test ping queued");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Test failed");
    }
  };

  const handleConnectFarmOS = async () => {
    try {
      await connectFarmOS({
        base_url: farmosUrl,
        username: farmosUser,
        password: farmosPass,
      });
      toast.success("FarmOS connected");
      setFarmosUrl("");
      setFarmosUser("");
      setFarmosPass("");
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Connection failed");
    }
  };

  const handleDisconnect = async (provider: string) => {
    if (!confirm(`Disconnect ${provider}?`)) return;
    await disconnectIntegration(provider);
    refresh();
  };

  const handleCreateKey = async () => {
    if (!keyName.trim()) return;
    try {
      const key = await createApiKey(keyName.trim());
      setNewKey({ name: key.name, key: key.key });
      setKeyName("");
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    }
  };

  const handleRevokeKey = async (id: string) => {
    if (!confirm("Revoke this API key?")) return;
    await revokeApiKey(id);
    refresh();
  };

  const copy = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success(t("common.copied", "Copied!"));
  };

  const toggleEvent = (id: string) => {
    setWebhookEvents((prev) =>
      prev.includes(id) ? prev.filter((e) => e !== id) : [...prev, id],
    );
  };

  const farmos = integrations.find((i) => i.provider === "farmos");

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/settings">
          <Button variant="ghost" size="sm" className="gap-1.5">
            <ArrowLeft size={14} /> Back
          </Button>
        </Link>
        <h1 className="text-display text-2xl">{t("integrations.webhooks", "Integrations")}</h1>
      </div>

      {/* One-shot secret banner */}
      {newSecret && (
        <Card className="border-primary/50 bg-primary/5">
          <CardContent className="pt-5 pb-5 space-y-2">
            <p className="text-sm font-semibold">Save this webhook secret — it will not be shown again.</p>
            <div className="flex items-center gap-2">
              <code className="flex-1 px-3 py-2 rounded-lg bg-background text-xs font-mono break-all">
                {newSecret.secret}
              </code>
              <Button size="sm" variant="outline" onClick={() => copy(newSecret.secret)}>
                <Copy size={14} />
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setNewSecret(null)}>
                Dismiss
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              We sign each delivery with HMAC-SHA256 using this secret. Verify via the
              <code className="mx-1 px-1 rounded bg-background text-[11px]">X-CropGuard-Signature</code>
              header.
            </p>
          </CardContent>
        </Card>
      )}

      {newKey && (
        <Card className="border-primary/50 bg-primary/5">
          <CardContent className="pt-5 pb-5 space-y-2">
            <p className="text-sm font-semibold">
              API key <em>{newKey.name}</em> created. Copy it now.
            </p>
            <div className="flex items-center gap-2">
              <code className="flex-1 px-3 py-2 rounded-lg bg-background text-xs font-mono break-all">
                {newKey.key}
              </code>
              <Button size="sm" variant="outline" onClick={() => copy(newKey.key)}>
                <Copy size={14} />
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setNewKey(null)}>
                Dismiss
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Send with header <code className="px-1 rounded bg-background text-[11px]">X-API-Key: cgk_...</code>
            </p>
          </CardContent>
        </Card>
      )}

      {/* Webhooks */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center gap-2">
            <WebhookIcon size={18} className="text-primary" weight="duotone" />
            <CardTitle className="text-headline text-base">
              {t("integrations.webhooks", "Webhooks")}
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2 items-end">
            <div className="space-y-1.5">
              <Label htmlFor="webhook-url">URL</Label>
              <Input
                id="webhook-url"
                placeholder="https://example.com/hooks/cropguard"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
              />
            </div>
            <Button onClick={handleCreateWebhook} className="gap-1.5">
              <Plus size={14} /> {t("integrations.create", "Create")}
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {AVAILABLE_EVENTS.map((ev) => (
              <button
                type="button"
                key={ev.id}
                onClick={() => toggleEvent(ev.id)}
                className={`text-xs px-3 py-1.5 rounded-full border transition-all ${
                  webhookEvents.includes(ev.id)
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border text-muted-foreground hover:border-primary/40"
                }`}
              >
                {ev.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="h-20 animate-shimmer rounded-xl" />
          ) : webhooks.length === 0 ? (
            <p className="text-xs text-muted-foreground">No webhooks configured yet.</p>
          ) : (
            <div className="divide-y divide-border">
              {webhooks.map((w) => (
                <div key={w.id} className="py-3 flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-mono truncate">{w.url}</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {w.event_types.join(", ")}
                      {w.last_delivery_at && ` · last ${new Date(w.last_delivery_at).toLocaleString()}`}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-1.5"
                    onClick={() => handleTestWebhook(w.id)}
                  >
                    <PaperPlaneTilt size={12} /> {t("integrations.test", "Test")}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => handleDeleteWebhook(w.id)}>
                    <Trash size={14} className="text-destructive" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* FarmOS */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center gap-2">
            <Plug size={18} className="text-primary" weight="duotone" />
            <CardTitle className="text-headline text-base">
              {t("integrations.farmos", "FarmOS")}
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {farmos ? (
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold flex items-center gap-2">
                  <CheckCircle size={16} weight="fill" className="text-green-600" />
                  Connected
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {String((farmos.config as { base_url?: string }).base_url || "")}
                </p>
              </div>
              <Button size="sm" variant="outline" onClick={() => handleDisconnect("farmos")}>
                {t("integrations.disconnect", "Disconnect")}
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5 sm:col-span-3">
                <Label htmlFor="farmos-url">FarmOS base URL</Label>
                <Input
                  id="farmos-url"
                  placeholder="https://myfarm.farmos.app"
                  value={farmosUrl}
                  onChange={(e) => setFarmosUrl(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="farmos-user">Username</Label>
                <Input id="farmos-user" value={farmosUser} onChange={(e) => setFarmosUser(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="farmos-pass">Password</Label>
                <Input
                  id="farmos-pass"
                  type="password"
                  value={farmosPass}
                  onChange={(e) => setFarmosPass(e.target.value)}
                />
              </div>
              <div className="flex items-end">
                <Button onClick={handleConnectFarmOS} className="w-full gap-1.5">
                  <Plus size={14} /> {t("integrations.connect", "Connect")}
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* API keys */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center gap-2">
            <KeyIcon size={18} className="text-primary" weight="duotone" />
            <CardTitle className="text-headline text-base">
              {t("integrations.api_keys", "API keys")}
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2 items-end">
            <div className="space-y-1.5">
              <Label htmlFor="key-name">Name</Label>
              <Input
                id="key-name"
                placeholder="Zapier, Deploy, CI, …"
                value={keyName}
                onChange={(e) => setKeyName(e.target.value)}
              />
            </div>
            <Button onClick={handleCreateKey} className="gap-1.5">
              <Plus size={14} /> {t("integrations.create", "Create")}
            </Button>
          </div>

          {loading ? (
            <div className="h-20 animate-shimmer rounded-xl" />
          ) : apiKeys.length === 0 ? (
            <p className="text-xs text-muted-foreground">No API keys yet.</p>
          ) : (
            <div className="divide-y divide-border">
              {apiKeys.map((k) => (
                <div key={k.id} className="py-3 flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold truncate">{k.name}</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Created {new Date(k.created_at).toLocaleDateString()}
                      {k.last_used_at && ` · last used ${new Date(k.last_used_at).toLocaleDateString()}`}
                      {k.revoked && <span className="text-destructive ml-2">revoked</span>}
                    </p>
                  </div>
                  {!k.revoked && (
                    <Button size="sm" variant="ghost" onClick={() => handleRevokeKey(k.id)}>
                      <Trash size={14} className="text-destructive" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
