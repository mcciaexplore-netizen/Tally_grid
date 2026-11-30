import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Your companies</h1>
        <Link href="/companies/new" className="text-sm underline underline-offset-4">
          New company
        </Link>
      </div>
      {companies.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          You are not an active member of any company yet. Create one, or ask a company owner to invite you.
        </p>
      ) : (
        <ul className="divide-y rounded-md border" aria-label="Companies">
          {companies.map((c) => (
            <li key={c.id}>
              <Link
                href={`/companies/${c.id}`}
                className="hover:bg-muted flex items-center justify-between gap-4 px-4 py-3"
              >
                <span>
                  <span className="block text-sm font-medium">{c.name}</span>
                  {c.legalName ? <span className="text-muted-foreground block text-xs">{c.legalName}</span> : null}
                </span>
                {c.role ? <span className="text-muted-foreground text-xs">{c.role}</span> : null}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
