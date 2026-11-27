"use server";

import { redirect } from "next/navigation";
import { signInWithPassword } from "@/lib/auth/session.next.server";
import { provisionUser } from "@/lib/db";

export interface LoginState {
  error: string | null;
}

/** ONE message for every failure (unknown account, wrong password, unconfirmed e-mail, rate limit, outage): SD-12. */
const FAILED: LoginState = { error: "Sign-in failed. Check your e-mail address and password, then try again." };

/**
 * Sign in with e-mail + password through the real Auth service. The browser never sees a token: the cookies are
 * httpOnly and set here. Next.js Server Actions also reject cross-origin form posts (Origin / Host check).
 */
export async function signInAction(_previous: LoginState, formData: FormData): Promise<LoginState> {
  const user = await signInWithPassword(formData.get("email"), formData.get("password"));
  if (!user) return FAILED;
  try {
    await provisionUser(user); // first verified sign-in creates the app user (confirmed e-mail only, SD-10)
  } catch {
    return FAILED; // e.g. unconfirmed e-mail or an e-mail already bound to another account: never linked
  }
  redirect("/companies"); // throws NEXT_REDIRECT: deliberately outside the try/catch
}
