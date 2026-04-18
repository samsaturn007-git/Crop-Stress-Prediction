"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Plus, MapTrifold, Leaf, CaretRight, Trash } from "@phosphor-icons/react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
      .catch((e) => toast.error(e instanceof Error ? e.message : "Failed to load farms"))
      .finally(() => setLoading(false));
  }, [authLoading, user]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const f = await createFarm(newName.trim());
      setFarms((prev) => [{ ...f, field_count: 0, total_area_hectares: 0 }, ...prev]);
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
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-headline text-2xl">Farms & Fields</h1>
          <p className="text-sm text-muted-foreground/70 mt-1">
            Organize analyses by farm and field so you can track trends over time.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-headline text-base flex items-center gap-2">
            <Plus size={16} className="text-primary" weight="bold" />
            Create a new farm
          </CardTitle>
        </CardHeader>
        <CardContent>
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
                className="h-10 rounded-xl bg-surface-container-low"
              />
            </div>
            <Button type="submit" className="h-10 rounded-xl" disabled={creating || !newName.trim()}>
              {creating ? "Creating…" : "Create"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {loading ? (
          [1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-2xl animate-shimmer" />
          ))
        ) : farms.length === 0 ? (
          <div className="md:col-span-2 text-center py-14 rounded-2xl bg-surface-container-lowest">
            <div className="h-16 w-16 mx-auto rounded-2xl bg-primary/8 flex items-center justify-center mb-4">
              <MapTrifold size={28} className="text-primary" weight="duotone" />
            </div>
            <h3 className="text-headline text-base">No farms yet</h3>
            <p className="mt-1.5 text-sm text-muted-foreground/70 max-w-xs mx-auto">
              Create your first farm above to start assigning analyses to specific fields.
            </p>
          </div>
        ) : (
          farms.map((f) => (
            <Card key={f.id} className="card-hover">
              <CardContent className="pt-5">
                <div className="flex items-start justify-between">
                  <Link href={`/farms/${f.id}`} className="flex-1 min-w-0">
                    <div className="flex items-center gap-3">
                      <div className="h-11 w-11 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                        <Leaf size={18} className="text-primary" weight="fill" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold truncate">{f.name}</p>
                        <p className="text-xs text-muted-foreground/60">
                          {f.field_count ?? 0} field{(f.field_count ?? 0) === 1 ? "" : "s"}
                          {f.total_area_hectares ? ` • ${f.total_area_hectares} ha` : ""}
                        </p>
                      </div>
                      <CaretRight size={14} className="text-muted-foreground/30" />
                    </div>
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleDelete(f.id)}
                    className="ml-2 p-2 rounded-lg hover:bg-destructive/10 text-muted-foreground/60 hover:text-destructive transition-colors"
                    title="Delete farm"
                  >
                    <Trash size={14} />
                  </button>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
