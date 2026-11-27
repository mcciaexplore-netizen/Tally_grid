import { redirect } from "next/navigation";
import { getVerifiedUser } from "@/lib/auth/session.next.server";

/** The home route only routes: signed-in users go to their companies, everyone else to sign-in. */
export default async function HomePage() {
  redirect((await getVerifiedUser()) ? "/companies" : "/login");
}
