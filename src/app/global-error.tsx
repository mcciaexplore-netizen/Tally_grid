"use client";

import { ErrorView } from "@/components/error-view";
import { Button } from "@/components/ui/button";
import "./globals.css";

/**
 * Last-resort boundary for failures in the root layout. It replaces the layout, so it must render its own
 * <html>/<body> and does not inherit the layout's global styles: it imports `globals.css` itself so the same design
 * tokens apply (the stylesheet is a normal same-origin file, allowed by the CSP). No inline styles (the CSP forbids
 * them), no error text, no router: a plain button and a plain link only. `<html>`/`<body>` carry no classes because
 * `globals.css` already styles both elements.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body>
        <title>Something went wrong | Khata Grid</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-center px-4 py-8">
          <ErrorView error={error} action={<Button onClick={() => retry()}>Try again</Button>} />
        </main>
      </body>
    </html>
  );
}
