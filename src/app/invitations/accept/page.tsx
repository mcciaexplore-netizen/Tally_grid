import type { Metadata } from "next";
import { getVerifiedUser } from "@/lib/auth/session.next.server";
import { AcceptInvitation } from "./accept-invitation";

export const metadata: Metadata = { title: "Accept invitation" };

/**
 * Public on purpose: a visitor who is not signed in must be able to open the link, stash the token and be sent to
 * sign in. Nothing about the invitation (company, role, inviter) is revealed here; that is only known once the token
 * is redeemed by the right account.
 */
export default async function AcceptInvitationPage() {
  const user = await getVerifiedUser();
  return (
    <div className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Accept an invitation</h1>
      <AcceptInvitation signedInAs={user?.email ?? null} />
    </div>
  );
}
