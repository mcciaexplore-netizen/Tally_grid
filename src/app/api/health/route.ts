/**
 * Liveness probe. Deliberately trivial: it reads no environment variables, touches no database
 * or secret, and returns a fixed body so it can never leak configuration, versions or data.
 *
 * Route Handlers are not cached by default in this Next.js version (docs: "Route Handlers >
 * Caching"); the explicit `no-store` header also stops any intermediary cache from keeping it.
 */
export function GET(): Response {
  return Response.json({ status: "ok" }, { headers: { "Cache-Control": "no-store" } });
}
