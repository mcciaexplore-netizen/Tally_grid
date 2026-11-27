"use server";

import { redirect } from "next/navigation";
import { signOut } from "@/lib/auth/session.next.server";

/** Revokes THIS session at the Auth server, clears both cookies, and returns to the sign-in page. */
export async function signOutAction(): Promise<void> {
  await signOut();
  redirect("/login");
}
