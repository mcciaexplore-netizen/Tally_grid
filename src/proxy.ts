import { NextResponse, type NextRequest } from "next/server";
import { buildContentSecurityPolicy, nonceFromBytes } from "@/lib/security-headers";

/**
 * Per-request nonce-based Content-Security-Policy (Next.js 16 "proxy", formerly middleware).
 * The proxy only sets headers; it makes NO authorisation decision (authentication and tenant checks live in
 * server code, D-024), so a proxy bypass can weaken CSP but cannot expose data.
 *
 * Pages must render dynamically for Next.js to stamp the nonce (see the root layout's `connection()`).
 */
export function proxy(request: NextRequest): NextResponse {
  const nonce = nonceFromBytes(crypto.getRandomValues(new Uint8Array(16)));
  // NODE_ENV is inlined by Next.js at build time; it is not a secret and is read only to choose CSP strictness.
  // eslint-disable-next-line khata/require-server-only-for-server-apis -- framework build flag, proxy is server-side
  const mode = process.env.NODE_ENV;
  const csp = buildContentSecurityPolicy({
    nonce,
    isDevelopment: mode === "development",
    isProduction: mode === "production",
  });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    {
      // Documents only: not API routes, static assets, images, or the favicon; not prefetches.
      source: "/((?!api|_next/static|_next/image|favicon.ico).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
