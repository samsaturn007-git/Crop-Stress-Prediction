"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus, StackSimple } from "@phosphor-icons/react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Eyebrow, PageHead, Pill } from "@/components/ui/primitives";
import { listBatches, type Batch } from "@/lib/api";

const STATUS_TONE: Record<string, "low" | "mod" | "high" | "moss"> = {
  completed: "low",
  processing: "moss",
  queued: "mod",
  failed: "high",
};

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
    <div className="page animate-in" style={{ padding: 0 }}>
      <PageHead
        eyebrow="Batches · drone & bulk uploads"
        title="Batches"
        sub="Drone missions and bulk field uploads — tracked from queue to processed."
        actions={
          <Link href="/batches/new">
            <Button size="sm">
              <Plus size={14} weight="bold" />
              New batch
            </Button>
          </Link>
        }
      />

      {loading ? (
        <p
          className="text-sm text-ink-3"
          style={{ fontFamily: "var(--font-mono)" }}
        >
          Loading…
        </p>
      ) : batches.length === 0 ? (
        <Card>
          <CardContent className="py-14 text-center space-y-4">
            <div
              className="grid h-14 w-14 mx-auto place-items-center rounded-2xl"
              style={{ background: "var(--moss-tint)" }}
            >
              <StackSimple size={26} className="text-moss" weight="duotone" />
            </div>
            <div>
              <h3
                style={{
                  fontFamily: "var(--font-display)",
                  fontWeight: 500,
                  fontSize: 20,
                }}
              >
                No batches yet
              </h3>
              <p className="mt-1.5 text-sm text-ink-3 max-w-sm mx-auto">
                Upload a multi-image mission to see processing progress and
                bulk-analysis results here.
              </p>
            </div>
            <Link href="/batches/new">
              <Button variant="outline" size="sm">
                <Plus size={14} weight="bold" />
                Create your first batch
              </Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {batches.map((b) => {
            const pct =
              b.total_images > 0
                ? Math.round((b.processed_count / b.total_images) * 100)
                : 0;
            const tone = STATUS_TONE[b.status] ?? "moss";
            return (
              <Link key={b.id} href={`/batches/${b.id}`}>
                <div className="fi-card card-hover">
                  <div className="card-head" style={{ marginBottom: 10 }}>
                    <div>
                      <h3>{b.name}</h3>
                      <div className="sub">
                        {b.processed_count}/{b.total_images} images ·{" "}
                        {new Date(b.created_at).toLocaleDateString()}
                      </div>
                    </div>
                    <Pill tone={tone} mono>
                      {b.status}
                    </Pill>
                  </div>
                  <div className="flex items-center gap-3">
                    <div
                      className="flex-1 relative h-2 rounded-full overflow-hidden"
                      style={{ background: "var(--paper-dim)" }}
                    >
                      <div
                        className="absolute inset-0"
                        style={{
                          width: `${pct}%`,
                          background:
                            "linear-gradient(90deg, var(--moss), var(--moss-2))",
                          transition: "width .4s var(--ease)",
                        }}
                      />
                    </div>
                    <span
                      className="tabular-nums text-xs"
                      style={{
                        fontFamily: "var(--font-mono)",
                        color: "var(--ink-3)",
                        minWidth: 36,
                        textAlign: "right",
                      }}
                    >
                      {pct}%
                    </span>
                  </div>
                  {b.failed_count > 0 && (
                    <div className="mt-2 flex items-center gap-2">
                      <Eyebrow style={{ color: "var(--heat)" }}>
                        {b.failed_count} failed
                      </Eyebrow>
                    </div>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
