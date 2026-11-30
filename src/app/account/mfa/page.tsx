import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { getMfaPageState } from "@/lib/auth/session.next.server";
import { safeNextPath } from "@/lib/safe-next";
import { MfaPanel } from "./mfa-panel";

export const metadata: Metadata = { title: "Two-step verification" };

export default async function MfaPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const state = await getMfaPageState();
  if (!state) redirect("/login");
  const { next } = await searchParams;
  const destination = safeNextPath(next);
  const done = state.user.aal === "aal2";
  return (
    <div className="mx-auto w-full max-w-lg pt-2 sm:pt-8">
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
              <path d="M12 3 5 6v5c0 4.5 3 8.2 7 10 4-1.8 7-5.5 7-10V6l-7-3Z" />
              <path d="m9 12 2 2 4-4" />
            </svg>
          </span>
          <h1 className="text-xl font-semibold tracking-tight">Two-step verification</h1>
          <CardDescription className="max-w-sm">
            A second check on top of your password, so that nobody else can open your companies even if they learn it.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {done ? (
            <Alert variant="success" role="status">
              This session is two-step verified.
            </Alert>
          ) : (
            <MfaPanel verifiedFactorId={state.verifiedFactorId} next={destination} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
