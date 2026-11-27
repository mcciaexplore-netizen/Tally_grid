import "server-only";
import { cookies } from "next/headers";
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
    delete: (name) => store.delete(name),
  };
  return {
    auth: createAuthClient(),
    jar,
    isProduction: getServerEnv().NODE_ENV === "production",
    log: (event) => logger.info(event),
  };
}

/** Who is signed in? Asks the Auth server (D-034); null when nobody is. Safe in Server Components. */
export async function getVerifiedUser(): Promise<VerifiedUser | null> {
  return resolveVerifiedUser(await deps());
}

/** Like `getVerifiedUser` but throws `UnauthenticatedError` (fail closed). */
export async function requireVerifiedUser(): Promise<VerifiedUser> {
  const user = await getVerifiedUser();
  if (!user) throw new UnauthenticatedError();
  return user;
}

/** For Server Actions / Route Handlers only (they may write cookies). */
export async function signInWithPassword(email: unknown, password: unknown): Promise<boolean> {
  return signIn(await deps(), email, password);
}

export async function signOut(): Promise<void> {
  await signOutSession(await deps());
}
