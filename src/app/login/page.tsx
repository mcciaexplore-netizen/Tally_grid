import "server-only";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageContainer } from "@/components/ui/page-container";
import { getVerifiedUser } from "@/lib/auth/session.next.server";
import { safeNextPath } from "@/lib/safe-next";
import { BrandPanel } from "./brand";
import { DevDemoHint } from "./dev-demo-hint";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; dev?: string }> }) {
  const { next, dev } = await searchParams;
  const destination = safeNextPath(next);
  if (await getVerifiedUser()) redirect(destination);
  return (
    <PageContainer className="space-y-6 sm:py-12">
      {/* Large screens: brand panel and sign-in side by side in one frame. Phones and tablets: the card alone (the top bar carries the brand). */}
      <div className="mx-auto w-full max-w-md lg:grid lg:max-w-none lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:overflow-hidden lg:rounded-lg lg:border lg:bg-card">
        <BrandPanel />
        <section className="bg-card flex flex-col justify-center rounded-lg border p-6 sm:p-8 lg:rounded-none lg:border-0 lg:px-12 lg:py-14">
          <div className="mx-auto w-full max-w-sm space-y-6">
            <div className="space-y-1.5">
              <h1 className="text-xl font-semibold tracking-tight">Sign in to Khata Grid</h1>
              <p className="text-muted-foreground text-sm">
                Use the e-mail address and password of the account created for you.
              </p>
            </div>
            <LoginForm next={destination} />
            <ul className="text-muted-foreground list-disc space-y-2 border-t pt-5 pl-5 text-[13px] leading-5">
              <li>
                <strong className="text-foreground font-medium">Owners and Admins</strong> are asked for a six-digit
                code from an authenticator app after the password (two-step verification).
              </li>
              <li>
                <strong className="text-foreground font-medium">No account yet?</strong> Access is by invitation only:
                ask a company Owner to send you an invitation link.
              </li>
            </ul>
          </div>
        </section>
      </div>
      {/* Rendered only by `next dev`; compiled out of production builds (an end-to-end test checks the HTML). */}
      {process.env.NODE_ENV === "development" ? <DevDemoHint problem={dev ?? null} /> : null}
    </PageContainer>
  );
}
