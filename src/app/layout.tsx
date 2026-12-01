import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { signOutAction } from "@/app/logout/actions";
import { CommandPalette, CommandPaletteProvider, CommandPaletteTrigger } from "@/components/command-palette";
import { Button } from "@/components/ui/button";
import { getVerifiedUser } from "@/lib/auth/session.next.server";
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

/** Brand mark: a small ledger-grid glyph (inline SVG, decorative) next to the product name. */
function Brand() {
  return (
    <Link
      href="/"
      className="flex items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span aria-hidden="true" className="bg-primary text-primary-foreground grid size-8 place-items-center rounded-lg">
        <svg
          viewBox="0 0 24 24"
          className="size-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <rect x="4" y="4" width="16" height="16" rx="3" />
          <path d="M4 10h16M10 10v10" />
        </svg>
      </span>
      <span className="text-base font-semibold tracking-tight">Khata Grid</span>
    </Link>
  );
}

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  // Render per request: Next.js can only stamp the per-request CSP nonce (src/proxy.ts) on dynamically
  // rendered pages, and accounting data must never be statically cached across users anyway.
  await connection();
  const user = await getVerifiedUser();
  return (
    <html lang="en" className="font-sans">
      <body className="flex min-h-dvh flex-col">
        <CommandPaletteProvider>
          {/* Keyboard users can jump past the header straight to the content. */}
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-card focus:px-3 focus:py-2 focus:ring-2 focus:ring-ring"
          >
            Skip to main content
          </a>
          <header className="bg-card/90 sticky top-0 z-40 border-b backdrop-blur">
            <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5 sm:px-6">
              <Brand />
              {user ? (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <CommandPaletteTrigger />
                  <Link
                    href="/companies"
                    className="text-muted-foreground hover:text-foreground text-sm underline-offset-4 hover:underline"
                  >
                    Companies
                  </Link>
                  <Link
                    href="/account/mfa"
                    className="text-muted-foreground hover:text-foreground text-sm underline-offset-4 hover:underline"
                  >
                    Two-step verification
                  </Link>
                  <span
                    className="bg-muted text-muted-foreground max-w-56 truncate rounded-full px-3 py-1 text-xs"
                    data-testid="signed-in-as"
                  >
                    {user.email ?? "Signed in"}
                  </span>
                  <form action={signOutAction}>
                    <Button type="submit" variant="outline" size="sm">
                      Sign out
                    </Button>
                  </form>
                </div>
              ) : null}
            </div>
          </header>
          <main
            id="main-content"
            tabIndex={-1}
            className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 outline-none sm:px-6 sm:py-10"
          >
            {children}
          </main>
          <footer className="text-muted-foreground border-t">
            <div className="mx-auto w-full max-w-6xl px-4 py-4 text-xs sm:px-6">
              Pre-production. Sign-in, companies and members only; accounting features are not available yet.
            </div>
          </footer>
          {user ? <CommandPalette /> : null}
        </CommandPaletteProvider>
      </body>
    </html>
  );
}
