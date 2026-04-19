"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Envelope, Lock, GoogleLogo, SpinnerGap } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthCard } from "@/components/auth/auth-card";
import { useAuth } from "@/providers/auth-provider";

export default function SignupPage() {
  const router = useRouter();
  const { signUpWithPassword, signInWithGoogle } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 6) {
      toast.error("Password must be at least 6 characters");
      return;
    }
    setBusy(true);
    try {
      const { needsConfirmation } = await signUpWithPassword(email, password);
      if (needsConfirmation) {
        toast.success("Check your email to confirm your account");
      } else {
        toast.success("Account created!");
        router.replace("/");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sign-up failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogle() {
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Google sign-in failed");
      setBusy(false);
    }
  }

  return (
    <AuthCard
      title="Create account"
      subtitle="Get started"
      footer={
        <span>
          Already have one?{" "}
          <Link href="/login" className="text-primary font-semibold hover:underline">
            Sign in
          </Link>
        </span>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <div className="relative">
            <Envelope
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground/60"
            />
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="you@farm.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-10 pl-9 rounded-xl"
              required
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <div className="relative">
            <Lock
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground/60"
            />
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              placeholder="At least 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-10 pl-9 rounded-xl"
              minLength={6}
              required
            />
          </div>
        </div>
        <Button
          type="submit"
          size="lg"
          className="w-full rounded-xl font-semibold"
          disabled={busy}
        >
          {busy ? <SpinnerGap size={16} className="animate-spin" /> : "Create account"}
        </Button>
      </form>

      <div className="flex items-center gap-3 my-5">
        <div className="flex-1 h-px bg-rule" />
        <span
          className="text-[10.5px] uppercase tracking-[0.08em] text-ink-3"
          style={{ fontFamily: "var(--font-mono)" }}
        >
          or continue with
        </span>
        <div className="flex-1 h-px bg-rule" />
      </div>

      <Button
        type="button"
        variant="outline"
        size="lg"
        className="w-full rounded-xl gap-2"
        onClick={handleGoogle}
        disabled={busy}
      >
        <GoogleLogo size={16} weight="bold" />
        Google
      </Button>
    </AuthCard>
  );
}
