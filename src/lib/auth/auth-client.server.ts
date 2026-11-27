import "server-only";
import { AuthClient } from "@supabase/auth-js";
import { getServerEnv } from "@/lib/env.server";
import type { AuthPort } from "./session.server";

/**
 * A stateless Auth (GoTrue) client for server use: no persisted session, no auto-refresh timers, no URL
 * session detection. It holds nothing between calls; every call carries the token it is about to check.
 * The server never uses the `service_role` / secret key (D-011): none of the calls below need it.
 */
export function createAuthClient(): AuthPort {
  const env = getServerEnv();
  const client = new AuthClient({
    url: env.AUTH_API_URL,
    headers: env.SUPABASE_PUBLISHABLE_KEY ? { apikey: env.SUPABASE_PUBLISHABLE_KEY } : {},
    autoRefreshToken: false,
    persistSession: false,
    detectSessionInUrl: false,
  });
  return client as unknown as AuthPort;
}
