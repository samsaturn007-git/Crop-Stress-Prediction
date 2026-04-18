"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, Envelope, Trash, UsersThree } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  getFarm,
  inviteMember,
  listFarmMembers,
  removeMember,
  type FarmMember,
} from "@/lib/api";

export default function TeamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [farmName, setFarmName] = useState<string>("");
  const [members, setMembers] = useState<FarmMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("viewer");
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [farm, res] = await Promise.all([getFarm(id), listFarmMembers(id)]);
      setFarmName(farm.name);
      setMembers(res.members);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    setSending(true);
    try {
      const member = await inviteMember(id, { email, role });
      setMembers(m => [member, ...m]);
      setEmail("");
      toast.success("Invitation sent");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Invite failed");
    } finally {
      setSending(false);
    }
  };

  const handleRemove = async (m: FarmMember) => {
    try {
      await removeMember(id, m.user_id);
      setMembers(prev => prev.filter(x => x.user_id !== m.user_id));
    } catch {
      toast.error("Remove failed");
    }
  };

  return (
    <div className="flex-1 overflow-auto p-6 md:p-8 space-y-6 max-w-3xl">
      <Link href={`/farms/${id}`} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
        <ArrowLeft size={14} /> Back to farm
      </Link>

      <div>
        <h1 className="font-heading text-2xl font-semibold flex items-center gap-2">
          <UsersThree size={22} /> Team · {farmName}
        </h1>
        <p className="text-sm text-muted-foreground">
          Invite agronomists and viewers to collaborate on this farm.
        </p>
      </div>

      <Card className="p-4">
        <form onSubmit={handleInvite} className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[200px] space-y-1">
            <Label>Email</Label>
            <Input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="agronomist@example.com"
              required
            />
          </div>
          <div className="space-y-1">
            <Label>Role</Label>
            <Select value={role} onValueChange={(v) => setRole(v ?? "viewer")}>
              <SelectTrigger className="w-[140px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="agronomist">Agronomist</SelectItem>
                <SelectItem value="viewer">Viewer</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button type="submit" disabled={sending}>
            <Envelope /> {sending ? "Sending…" : "Invite"}
          </Button>
        </form>
      </Card>

      <div>
        <h2 className="font-heading text-lg font-semibold mb-3">Members</h2>
        {loading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {!loading && members.length === 0 && (
          <p className="text-sm text-muted-foreground">No members yet.</p>
        )}
        <div className="space-y-2">
          {members.map(m => (
            <Card key={`${m.user_id}-${m.invited_email}`} className="p-4 flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium">{m.invited_email || m.user_id.slice(0, 8)}</p>
                <p className="text-xs text-muted-foreground capitalize">
                  {m.role} · {m.accepted_at ? "Accepted" : "Pending"}
                </p>
              </div>
              <Button variant="ghost" size="icon-sm" onClick={() => handleRemove(m)}>
                <Trash className="text-destructive" />
              </Button>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
