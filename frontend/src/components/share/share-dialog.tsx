"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Share, Copy, Trash, Eye } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  createShareLink,
  listShareLinks,
  revokeShareLink,
  type ShareLink,
} from "@/lib/api";

function buildPublicUrl(token: string): string {
  if (typeof window === "undefined") return `/share/${token}`;
  return `${window.location.origin}/share/${token}`;
}

export function ShareDialog({ analysisId }: { analysisId: string }) {
  const [open, setOpen] = useState(false);
  const [links, setLinks] = useState<ShareLink[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [ttl, setTtl] = useState<string>("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { links } = await listShareLinks(analysisId);
      setLinks(links);
    } catch {} finally {
      setLoading(false);
    }
  }, [analysisId]);

  useEffect(() => { if (open) load(); }, [open, load]);

  const handleCreate = async () => {
    setCreating(true);
    try {
      const link = await createShareLink(analysisId, ttl ? parseInt(ttl, 10) : undefined);
      setLinks(l => [link, ...l]);
      navigator.clipboard?.writeText(buildPublicUrl(link.token)).catch(() => {});
      toast.success("Share link created and copied");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to create link");
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (id: string) => {
    try {
      await revokeShareLink(id);
      setLinks(l => l.map(x => x.id === id ? { ...x, revoked: true } : x));
      toast.success("Link revoked");
    } catch {
      toast.error("Failed to revoke");
    }
  };

  const copy = (token: string) => {
    navigator.clipboard?.writeText(buildPublicUrl(token));
    toast.success("Copied");
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm"><Share size={14} /> Share</Button>} />
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Share analysis</DialogTitle>
          <p className="text-xs text-ink-3">
            Generate a public read-only link. Optionally set an expiration in
            hours.
          </p>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex gap-2 items-end">
            <div className="flex-1 space-y-1">
              <Label>Expires in (hours, optional)</Label>
              <Input value={ttl} onChange={e => setTtl(e.target.value.replace(/\D/g, ""))} placeholder="e.g. 72" />
            </div>
            <Button onClick={handleCreate} disabled={creating}>
              {creating ? "Creating…" : "Create link"}
            </Button>
          </div>

          {loading && <p className="text-xs text-ink-3">Loading…</p>}
          {!loading && links.length === 0 && (
            <p className="text-xs text-ink-3">No share links yet.</p>
          )}
          <div className="space-y-2 max-h-[240px] overflow-y-auto">
            {links.map(link => (
              <div key={link.id} className={`rounded-lg border border-rule p-2.5 space-y-1 ${link.revoked ? "opacity-50" : ""}`}>
                <div className="flex items-center gap-2">
                  <Input readOnly value={buildPublicUrl(link.token)} className="text-xs" />
                  <Button variant="ghost" size="icon-sm" onClick={() => copy(link.token)}>
                    <Copy size={14} />
                  </Button>
                  {!link.revoked && (
                    <Button variant="ghost" size="icon-sm" onClick={() => handleRevoke(link.id)}>
                      <Trash size={14} className="text-destructive" />
                    </Button>
                  )}
                </div>
                <p className="text-[10px] text-ink-3 flex gap-3">
                  <span className="flex items-center gap-1"><Eye size={10} /> {link.view_count}</span>
                  {link.expires_at && <span>Expires {new Date(link.expires_at).toLocaleString()}</span>}
                  {link.revoked && <span className="text-destructive">Revoked</span>}
                </p>
              </div>
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
