import "server-only";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getVerifiedUser } from "@/lib/auth/session.next.server";
import { safeNextPath } from "@/lib/safe-next";
import { DevDemoHint } from "./dev-demo-hint";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; dev?: string }> }) {
  const { next, dev } = await searchParams;
  const destination = safeNextPath(next);
  if (await getVerifiedUser()) redirect(destination);
  return (
    <div className="mx-auto w-full max-w-md space-y-5 pt-2 sm:pt-8">
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Sign in to Khata Grid</CardTitle>
          <CardDescription>Use the e-mail address and password of the account created for you.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <LoginForm next={destination} />
          <ul className="text-muted-foreground list-disc space-y-1.5 border-t pt-4 pl-5 text-xs">
            <li>
              <strong className="text-foreground font-medium">Owners and Admins</strong> are asked for a six-digit code
              from an authenticator app after the password (two-step verification).
            </li>
            <li>
              <strong className="text-foreground font-medium">No account yet?</strong> Access is by invitation only: ask
              a company Owner to send you an invitation link.
            </li>
          </ul>
        </CardContent>
      </Card>
      {/* Rendered only by `next dev`; compiled out of production builds (an end-to-end test checks the HTML). */}
      {process.env.NODE_ENV === "development" ? <DevDemoHint problem={dev ?? null} /> : null}
    </div>
  );
}
