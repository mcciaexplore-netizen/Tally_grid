import type { Metadata } from "next";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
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
    <div className="mx-auto w-full max-w-md pt-2 sm:pt-8">
      <Card>
        <CardHeader className="flex flex-col items-center gap-3 text-center">
          <span
            aria-hidden="true"
            className="bg-accent text-accent-foreground grid size-12 place-items-center rounded-full"
          >
            <svg
              viewBox="0 0 24 24"
              className="size-6"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3" y="5" width="18" height="14" rx="2" />
              <path d="m3 7 9 6 9-6" />
            </svg>
          </span>
          <h1 className="text-xl font-semibold tracking-tight">Accept an invitation</h1>
          <CardDescription className="max-w-sm">
            Join a company on Khata Grid with the account the invitation was sent to.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <AcceptInvitation signedInAs={user?.email ?? null} />
        </CardContent>
      </Card>
    </div>
  );
}
