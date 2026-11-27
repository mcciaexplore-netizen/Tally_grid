import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Khata Grid", template: "%s | Khata Grid" },
  description: "Multi-company accounting and inventory (Tally-style, India-first).",
  // Pre-production accounting application: keep it out of search indexes until launch.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  // Render per request: Next.js can only stamp the per-request CSP nonce (src/proxy.ts) on dynamically
  // rendered pages, and accounting data must never be statically cached across users anyway.
  await connection();
  return (
    <html lang="en" className="font-sans">
      <body className="flex min-h-dvh flex-col">
        {/* Keyboard users can jump past the header straight to the content. */}
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:ring-2 focus:ring-ring"
        >
          Skip to main content
        </a>
        <header className="border-b">
          <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
            <span className="text-base font-semibold tracking-tight">Khata Grid</span>
            <span className="text-muted-foreground text-xs">Engineering foundation</span>
          </div>
        </header>
        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 outline-none sm:px-6"
        >
          {children}
        </main>
        <footer className="text-muted-foreground border-t">
          <div className="mx-auto w-full max-w-5xl px-4 py-4 text-xs sm:px-6">
            Pre-production. No accounting features are available yet.
          </div>
        </footer>
      </body>
    </html>
  );
}
