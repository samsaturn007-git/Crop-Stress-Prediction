import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { AppShell } from "@/components/layout/app-shell";
import { AuthProvider } from "@/providers/auth-provider";
import { I18nProvider } from "@/providers/i18n-provider";
import { Toaster } from "@/components/ui/sonner";
import { PwaBootstrap } from "@/components/pwa/pwa-bootstrap";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "CropGuard - Crop Analysis Dashboard",
  description:
    "Professional crop stress analysis dashboard using plant images, real-time weather, and soil intelligence for smarter farming decisions.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    title: "CropGuard",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: "#003629",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="h-screen overflow-hidden bg-surface">
        <AuthProvider>
          <I18nProvider>
            <AppShell>{children}</AppShell>
          </I18nProvider>
        </AuthProvider>
        <Toaster />
        <PwaBootstrap />
      </body>
    </html>
  );
}
