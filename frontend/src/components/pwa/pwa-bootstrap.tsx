"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { flushQueue } from "@/lib/offline-queue";
import { InstallPrompt } from "./install-prompt";

export function PwaBootstrap() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
      navigator.serviceWorker.addEventListener("message", (event) => {
        if (event.data?.type === "flush-offline-queue") {
          flushQueue().then(r => {
            if (r.sent > 0) toast.success(`Synced ${r.sent} analyses`);
          }).catch(() => {});
        }
      });
    }

    const handleOnline = () => {
      flushQueue().then(r => {
        if (r.sent > 0) toast.success(`Synced ${r.sent} analyses`);
      }).catch(() => {});
    };
    window.addEventListener("online", handleOnline);
    const handleVis = () => {
      if (document.visibilityState === "visible") handleOnline();
    };
    document.addEventListener("visibilitychange", handleVis);
    return () => {
      window.removeEventListener("online", handleOnline);
      document.removeEventListener("visibilitychange", handleVis);
    };
  }, []);

  return <InstallPrompt />;
}
