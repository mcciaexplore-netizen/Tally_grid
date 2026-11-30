import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { getVerifiedUser } from "@/lib/auth/session.next.server";
import { listMyCompanies } from "@/modules/companies";

export const metadata: Metadata = { title: "Your companies" };

export default async function CompaniesPage() {
  const user = await getVerifiedUser();
  if (!user) redirect("/login");
  const companies = await listMyCompanies(user);
  // Two-step verification is required for Owner/Admin-grade roles (D-048): send the user to complete it first.
  if (user.aal !== "aal2" && companies.some((c) => c.requiresMfa)) redirect("/account/mfa?next=/companies");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Your companies"
        description="Pick a company to see its profile, people and settings, or start a new one."
        actions={
          <Link href="/companies/new" className={buttonVariants({ size: "default" })}>
            <span aria-hidden="true">+</span> New company
          </Link>
        }
      />
      {companies.length === 0 ? (
        <EmptyState
          title="No companies yet"
          action={
            <Link href="/companies/new" className={buttonVariants({ variant: "outline" })}>
              Create your first company
            </Link>
          }
        >
          You are not an active member of any company yet. Create one, or ask a company owner to invite you.
        </EmptyState>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Companies">
          {companies.map((c) => (
            <li key={c.id}>
              <Link
                href={`/companies/${c.id}`}
                className="group bg-card hover:border-ring/50 focus-visible:ring-ring/50 flex h-full flex-col gap-4 rounded-xl border p-5 shadow-xs transition-all outline-none hover:shadow-sm focus-visible:border-ring focus-visible:ring-3"
              >
                <span className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className="bg-accent text-accent-foreground grid size-10 shrink-0 place-items-center rounded-lg text-base font-semibold uppercase"
                  >
                    {c.name.trim().charAt(0)}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-base leading-6 font-semibold break-words">{c.name}</span>
                    {c.legalName ? (
                      <span className="text-muted-foreground block text-sm break-words">{c.legalName}</span>
                    ) : null}
                  </span>
                </span>
                <span className="mt-auto flex items-center justify-between gap-3 border-t pt-3">
                  {c.role ? (
                    <Badge variant="info">{c.role}</Badge>
                  ) : (
                    <span className="text-muted-foreground text-xs">No role</span>
                  )}
                  <span className="text-primary inline-flex items-center gap-1 text-sm font-medium">
                    Open
                    <span aria-hidden="true" className="transition-transform group-hover:translate-x-0.5">
                      →
                    </span>
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
