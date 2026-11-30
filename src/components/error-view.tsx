import type { ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

/** Reference id safe to show: only Next.js's opaque `digest` (a hash), and only if it has a plain shape. */
export function safeDigest(error: unknown): string | null {
  if (typeof error !== "object" || error === null) return null;
  const digest = (error as { digest?: unknown }).digest;
  return typeof digest === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(digest) ? digest : null;
}

/**
 * Generic failure UI. It NEVER renders `error.message` or the stack: server errors can carry SQL, tenant or
 * financial detail. The user gets a fixed message and the opaque digest, which support can match to the
 * (redacted) server log line.
 *
 * It is also used by `global-error.tsx`, which replaces the root layout: so it uses a plain `<a>` (a full page load is
 * the right way back after a crash, and it needs no router) and only static markup.
 */
export function ErrorView({ error, action }: { error: unknown; action: ReactNode }) {
  const digest = safeDigest(error);
  return (
    <section role="alert" className="mx-auto w-full max-w-lg pt-2 sm:pt-8">
      <Card>
        <CardContent className="flex flex-col items-center gap-4 py-8 text-center sm:py-10">
          <span
            aria-hidden="true"
            className="bg-danger-soft text-destructive grid size-12 place-items-center rounded-full"
          >
            <svg
              viewBox="0 0 24 24"
              className="size-6"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 4 3 20h18L12 4Z" />
              <path d="M12 10v4M12 17.5v.01" />
            </svg>
          </span>
          <div className="space-y-2">
            <h1 className="text-xl font-semibold tracking-tight">Something went wrong</h1>
            <p className="text-muted-foreground mx-auto max-w-sm text-sm">
              The request could not be completed. Your data has not been changed by this error. You can try again; if
              the problem continues, contact support and quote the reference below.
            </p>
          </div>
          {digest ? (
            <p className="bg-muted text-muted-foreground max-w-full rounded-lg px-3 py-1.5 text-xs break-all">
              Reference: <span className="text-foreground font-mono">{digest}</span>
            </p>
          ) : null}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            {action}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- global-error has no router context; a full page load is the intended way out of a crash */}
            <a href="/companies" className={buttonVariants({ variant: "outline" })}>
              Back to your companies
            </a>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
