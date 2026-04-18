"use client";

import Link from "next/link";
import { Plant, Leaf } from "@phosphor-icons/react";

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
    <div className="min-h-screen flex items-center justify-center p-6 bg-surface-container-low">
      <div className="w-full max-w-md">
        <Link href="/" className="flex items-center gap-3 mb-8 justify-center">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl gradient-primary text-primary-foreground shadow-[0_2px_8px_-2px_rgba(0,54,41,0.3)]">
            <Plant size={20} weight="bold" />
          </div>
          <div>
            <p className="text-base font-bold tracking-tight">CropGuard</p>
            <p className="text-label-upper text-muted-foreground/70">Crop Intelligence</p>
          </div>
        </Link>
        <div className="rounded-3xl bg-surface-container-lowest p-7 shadow-[var(--shadow-float)]">
          <div className="flex items-center gap-2 mb-1">
            <Leaf size={14} weight="fill" className="text-primary/70" />
            <span className="text-label-upper text-primary/70">{subtitle}</span>
          </div>
          <h1 className="text-headline text-2xl mb-6">{title}</h1>
          {children}
        </div>
        <div className="mt-5 text-center text-xs text-muted-foreground/70">{footer}</div>
      </div>
    </div>
  );
}
