"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Plus, MapTrifold, Leaf, CaretRight, Trash } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Eyebrow, PageHead } from "@/components/ui/primitives";
import { listFarms, createFarm, deleteFarm, type Farm } from "@/lib/api";
import { useAuth } from "@/providers/auth-provider";

export default function FarmsPage() {
  const { loading: authLoading, user } = useAuth();
  const [farms, setFarms] = useState<Farm[]>([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (authLoading || !user) return;
    listFarms()
      .then((d) => setFarms(d.farms))
      .catch((e) =>
        toast.error(e instanceof Error ? e.message : "Failed to load farms"),
      )
      .finally(() => setLoading(false));
  }, [authLoading, user]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const f = await createFarm(newName.trim());
      setFarms((prev) => [
        { ...f, field_count: 0, total_area_hectares: 0 },
        ...prev,
      ]);
      setNewName("");
      toast.success("Farm created");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Create failed");
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this farm and all its fields?")) return;
    try {
      await deleteFarm(id);
      setFarms((prev) => prev.filter((f) => f.id !== id));
      toast.success("Farm deleted");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Delete failed");
    }
  }

  return (
    <div className="page animate-in" style={{ padding: 0, maxWidth: 1100 }}>
      <PageHead
        eyebrow="Farms · operation hierarchy"
        title="Farms & fields"
        sub="Organize analyses by farm and field so you can track trends over time."
      />

      <div className="fi-card" style={{ marginBottom: "var(--gap)" }}>
        <div className="card-head" style={{ marginBottom: 14 }}>
          <div>
            <h3>Create a new farm</h3>
            <div className="sub">
              Group fields together for shared analytics and team access.
            </div>
          </div>
        </div>
        <form onSubmit={handleCreate} className="flex items-end gap-3">
          <div className="flex-1">
            <Label htmlFor="farm-name" className="mb-1.5 block">
              Farm name
            </Label>
            <Input
              id="farm-name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. East Valley Orchard"
              className="h-10 rounded-lg"
            />
          </div>
          <Button
            type="submit"
            className="h-10"
            disabled={creating || !newName.trim()}
          >
            <Plus size={14} weight="bold" />
            {creating ? "Creating…" : "Create"}
          </Button>
        </form>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {loading ? (
          [1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 rounded-2xl animate-shimmer"
            />
          ))
        ) : farms.length === 0 ? (
          <div className="md:col-span-2 text-center py-14 fi-card">
            <div
              className="h-16 w-16 mx-auto rounded-2xl flex items-center justify-center mb-4"
              style={{ background: "var(--moss-tint)" }}
            >
              <MapTrifold size={28} className="text-moss" weight="duotone" />
            </div>
            <h3
              style={{
                fontFamily: "var(--font-display)",
                fontWeight: 500,
                fontSize: 20,
              }}
            >
              No farms yet
            </h3>
            <p className="mt-1.5 text-sm text-ink-3 max-w-sm mx-auto">
              Create your first farm above to start assigning analyses to
              specific fields.
            </p>
          </div>
        ) : (
          farms.map((f) => (
            <div key={f.id} className="fi-card card-hover">
              <div className="flex items-start justify-between">
                <Link href={`/farms/${f.id}`} className="flex-1 min-w-0">
                  <div className="flex items-center gap-3">
                    <div
                      className="h-11 w-11 rounded-xl flex items-center justify-center shrink-0"
                      style={{ background: "var(--moss-tint)" }}
                    >
                      <Leaf size={18} className="text-moss" weight="fill" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p
                        className="truncate text-ink"
                        style={{
                          fontFamily: "var(--font-display)",
                          fontWeight: 500,
                          fontSize: 16,
                        }}
                      >
                        {f.name}
                      </p>
                      <Eyebrow style={{ marginTop: 2 }}>
                        {f.field_count ?? 0} field
                        {(f.field_count ?? 0) === 1 ? "" : "s"}
                        {f.total_area_hectares
                          ? ` · ${f.total_area_hectares} ha`
                          : ""}
                      </Eyebrow>
                    </div>
                    <CaretRight size={14} className="text-ink-4" />
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={() => handleDelete(f.id)}
                  className="ml-2 p-2 rounded-lg text-ink-3 hover:text-destructive hover:bg-destructive/10 transition-colors"
                  title="Delete farm"
                >
                  <Trash size={14} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
