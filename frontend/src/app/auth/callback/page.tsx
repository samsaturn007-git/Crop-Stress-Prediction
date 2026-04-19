"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { SpinnerGap } from "@phosphor-icons/react";
import { getSupabase } from "@/lib/supabase-client";

export default function AuthCallbackPage() {
  const router = useRouter();

  useEffect(() => {
    const supabase = getSupabase();
    supabase.auth.getSession().then(({ data }) => {
      router.replace(data.session ? "/" : "/login");
    });
  }, [router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-paper-dim">
      <div className="flex items-center gap-3 text-ink-3">
        <SpinnerGap size={20} className="animate-spin" />
        <span className="text-sm">Completing sign-in…</span>
      </div>
    </div>
  );
}
