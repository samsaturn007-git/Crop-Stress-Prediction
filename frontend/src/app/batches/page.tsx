"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus, StackSimple } from "@phosphor-icons/react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { listBatches, type Batch } from "@/lib/api";

export default function BatchesPage() {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    listBatches()
      .then((r) => setBatches(r.batches))
      .catch(() => setBatches([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
            <StackSimple size={20} className="text-primary" weight="fill" />
          </div>
          <div>
            <h1 className="text-headline text-2xl">Batches</h1>
            <p className="text-sm text-muted-foreground">Drone missions and bulk scouting uploads</p>
          </div>
        </div>
        <Link href="/batches/new">
          <Button className="gap-2"><Plus size={16} /> New Batch</Button>
        </Link>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : batches.length === 0 ? (
        <Card>
          <CardContent className="py-14 text-center space-y-3">
            <p className="text-sm text-muted-foreground">No batches yet.</p>
            <Link href="/batches/new">
              <Button variant="outline">Create your first batch</Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {batches.map((b) => {
            const pct = b.total_images > 0 ? Math.round((b.processed_count / b.total_images) * 100) : 0;
            return (
              <Link key={b.id} href={`/batches/${b.id}`}>
                <Card className="hover:bg-accent/30 transition">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-base">{b.name}</CardTitle>
                      <span className="text-xs uppercase text-muted-foreground">{b.status}</span>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center justify-between text-sm text-muted-foreground mb-2">
                      <span>
                        {b.processed_count}/{b.total_images} images
                      </span>
                      <span>{new Date(b.created_at).toLocaleDateString()}</span>
                    </div>
                    <div className="h-2 rounded-full bg-muted overflow-hidden">
                      <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
                    </div>
                    {b.failed_count > 0 && (
                      <p className="mt-2 text-xs text-amber-600">{b.failed_count} failed</p>
                    )}
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
