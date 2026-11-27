"use client";

import { ErrorView } from "@/components/error-view";

/**
 * Last-resort boundary for failures in the root layout. It replaces the layout, so it must render its own
 * <html>/<body>; global styles are not loaded here, hence the minimal inline-free markup. No inline styles
 * (the CSP forbids them) and no error text.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body>
        <title>Something went wrong | Khata Grid</title>
        <main>
          <ErrorView error={error} action={<button onClick={() => retry()}>Try again</button>} />
        </main>
      </body>
    </html>
  );
}
