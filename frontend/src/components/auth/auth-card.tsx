"use client";

import Link from "next/link";
import { Eyebrow } from "@/components/ui/primitives";

export function AuthCard({
  title,
  subtitle,
  footer,
  children,
}: {
  title: string;
  subtitle: string;
  footer: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div
      className="min-h-screen flex items-center justify-center p-6"
      style={{ background: "var(--paper-dim)" }}
    >
      <div className="w-full max-w-md">
        <Link
          href="/"
          className="flex items-center gap-3 mb-8 justify-center"
        >
          <div
            className="grid h-10 w-10 place-items-center rounded-xl text-white"
            style={{
              background: "var(--moss)",
              fontFamily: "var(--font-display)",
              fontWeight: 600,
              fontSize: 18,
              boxShadow: "0 2px 8px -2px rgba(0,54,41,0.3)",
            }}
            aria-hidden
          >
            ◐
          </div>
          <div>
            <p
              style={{
                fontFamily: "var(--font-display)",
                fontWeight: 600,
                fontSize: 17,
                letterSpacing: "-0.01em",
              }}
            >
              CropGuard
            </p>
            <Eyebrow>Field Instrument</Eyebrow>
          </div>
        </Link>

        <div
          className="rounded-3xl p-7"
          style={{
            background: "var(--card)",
            border: "1px solid var(--rule-soft)",
            boxShadow: "var(--shadow-float)",
          }}
        >
          <Eyebrow style={{ color: "var(--moss)", marginBottom: 6 }}>
            {subtitle}
          </Eyebrow>
          <h1
            style={{
              fontFamily: "var(--font-display)",
              fontWeight: 500,
              fontSize: 26,
              letterSpacing: "-0.02em",
              marginBottom: 20,
            }}
          >
            {title}
          </h1>
          {children}
        </div>

        <div className="mt-5 text-center text-xs text-ink-3">{footer}</div>
      </div>
    </div>
  );
}
