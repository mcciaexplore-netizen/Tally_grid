import type { ReactNode } from "react";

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
 */
export function ErrorView({ error, action }: { error: unknown; action: ReactNode }) {
  const digest = safeDigest(error);
  return (
    <section role="alert" className="space-y-3">
      <h1 className="text-xl font-semibold tracking-tight">Something went wrong</h1>
      <p className="text-muted-foreground text-sm">
        The request could not be completed. Your data has not been changed by this error. You can try again; if the
        problem continues, contact support and quote the reference below.
      </p>
      {digest ? (
        <p className="text-muted-foreground text-xs">
          Reference: <span className="font-mono">{digest}</span>
        </p>
      ) : null}
      {action}
    </section>
  );
}
