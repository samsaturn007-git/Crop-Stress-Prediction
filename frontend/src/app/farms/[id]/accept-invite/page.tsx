"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { acceptInvite } from "@/lib/api";

export default function AcceptInvitePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [status, setStatus] = useState<"pending" | "ok" | "err">("pending");
  const [message, setMessage] = useState("");

  useEffect(() => {
    acceptInvite(id)
      .then(() => setStatus("ok"))
      .catch(e => { setStatus("err"); setMessage(e instanceof Error ? e.message : "Failed"); });
  }, [id]);

  return (
    <div className="flex-1 flex items-center justify-center p-8">
      <Card className="p-6 max-w-md w-full text-center space-y-3">
        {status === "pending" && <p className="text-sm text-muted-foreground">Accepting invitation…</p>}
        {status === "ok" && (
          <>
            <h1 className="font-heading text-lg">Welcome to the team</h1>
            <p className="text-sm text-muted-foreground">You now have access to this farm.</p>
            <Link href={`/farms/${id}`}>
              <Button>Open farm</Button>
            </Link>
          </>
        )}
        {status === "err" && (
          <>
            <h1 className="font-heading text-lg">Couldn’t accept invite</h1>
            <p className="text-sm text-destructive">{message}</p>
            <Link href="/farms">
              <Button variant="outline">Go to farms</Button>
            </Link>
          </>
        )}
      </Card>
    </div>
  );
}
