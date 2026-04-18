"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Download, X } from "@phosphor-icons/react";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function InstallPrompt() {
  const [event, setEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem("cropguard_install_dismissed") === "1";
  });

  useEffect(() => {
    if (dismissed) return;
    const h = (e: Event) => {
      e.preventDefault();
      setEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", h);
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, [dismissed]);

  if (!event || dismissed) return null;

  const install = async () => {
    await event.prompt();
    await event.userChoice;
    setEvent(null);
  };

  const dismiss = () => {
    localStorage.setItem("cropguard_install_dismissed", "1");
    setDismissed(true);
  };

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 max-w-sm w-[95%] rounded-2xl bg-surface-container shadow-lg p-4 flex items-center gap-3">
      <div className="flex-1">
        <p className="text-sm font-medium">Install CropGuard</p>
        <p className="text-xs text-muted-foreground">Add to home screen for offline use.</p>
      </div>
      <Button size="sm" onClick={install}><Download /> Install</Button>
      <button className="text-muted-foreground" onClick={dismiss}><X size={14} /></button>
    </div>
  );
}
