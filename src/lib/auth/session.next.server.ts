import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { getServerEnv } from "@/lib/env.server";
import { logger } from "@/lib/logger.server";
import { createAuthClient } from "./auth-client.server";
import { UnauthenticatedError } from "./errors";
import {
  resolveVerifiedUser,
  signInWithPassword as signIn,
  signOut as signOutSession,
  type CookieJar,
  type SessionDeps,
} from "./session.server";
import type { VerifiedUser } from "./verified-user.server";

/** Next.js wiring of the session core: cookies from the request, the real Auth client, the redacting logger. */
async function deps(): Promise<SessionDeps> {
  const store = await cookies();
  const jar: CookieJar = {
    get: (name) => store.get(name)?.value,
    set: (name, value, options) => store.set(name, value, options),
  };
  return {
    auth: createAuthClient(),
    jar,
    isProduction: getServerEnv().NODE_ENV === "production",
    log: (event) => logger.info(event),
  };
}

/**
 * Who is signed in? Asks the Auth server (D-034); null when nobody is. Safe in Server Components.
 * `cache()` de-duplicates the Auth round trip within ONE render pass (layout + page); Server Actions and Route
 * Handlers are not render passes, so there every call verifies afresh (Next.js docs, "Authentication").
 */
export const getVerifiedUser = cache(async (): Promise<VerifiedUser | null> => resolveVerifiedUser(await deps()));

/** Like `getVerifiedUser` but throws `UnauthenticatedError` (fail closed). */
export async function requireVerifiedUser(): Promise<VerifiedUser> {
  const user = await getVerifiedUser();
  if (!user) throw new UnauthenticatedError();
  return user;
}

/**
 * For Server Actions / Route Handlers only (they may write cookies). On success the cookies are written and the
 * freshly VERIFIED user is returned (the Auth server is asked once more, with the new token); any failure is a
 * single generic `null`.
 */
export async function signInWithPassword(email: unknown, password: unknown): Promise<VerifiedUser | null> {
  const d = await deps();
  if (!(await signIn(d, email, password))) return null;
  const user = await resolveVerifiedUser(d);
  if (!user) await signOutSession(d); // signed in but not verifiable: leave nothing behind
  return user;
}

export async function signOut(): Promise<void> {
  await signOutSession(await deps());
}
