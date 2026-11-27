"use client";

import { ErrorView } from "@/components/error-view";
import { Button } from "@/components/ui/button";

/** Segment-level error boundary (Next.js 16 passes `retry`). Shows a fixed message, never the error text. */
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorView error={error} action={<Button onClick={() => retry()}>Try again</Button>} />;
}
