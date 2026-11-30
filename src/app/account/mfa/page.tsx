import type { Metadata } from "next";
import { redirect } from "next/navigation";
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
    <div className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Two-step verification</h1>
      {done ? (
        <p role="status" className="text-sm">
          This session is two-step verified.
        </p>
      ) : (
        <MfaPanel verifiedFactorId={state.verifiedFactorId} next={destination} />
      )}
    </div>
  );
}
