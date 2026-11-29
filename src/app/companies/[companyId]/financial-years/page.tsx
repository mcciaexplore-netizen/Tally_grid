import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getVerifiedUser } from "@/lib/auth/session.next.server";
import { getFinancialYearsView } from "@/modules/financial-years";
import { CompanyNav } from "../../_components/company-nav";
import { CreateYearForm, LockButton, ReopenForm } from "./year-forms";

export const metadata: Metadata = { title: "Financial years" };

/** `companyId` is a SELECTION HINT (tenant-input review TIR-002); membership and `fy.view` are verified in the database. */
export default async function FinancialYearsPage({ params }: { params: Promise<{ companyId: string }> }) {
  const user = await getVerifiedUser();
  if (!user) redirect("/login");
  const { companyId } = await params;
  const view = await getFinancialYearsView(user, companyId);
  if (!view) notFound();
  const canManage = view.permissions.includes("fy.manage");
  const canUnlock = view.permissions.includes("fy.unlock");

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <Link href={`/companies/${companyId}`} className="text-muted-foreground text-xs underline underline-offset-4">
          Back to the company
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Financial years</h1>
        <p className="text-muted-foreground text-sm">
          A locked year will block posting once vouchers exist. Closing a year, year-end and carry-forward are not
          available yet and need an accounting decision first.
        </p>
      </div>
      <CompanyNav companyId={companyId} permissions={view.permissions} current="/financial-years" />

      <section aria-labelledby="years-heading" className="space-y-3">
        <h2 id="years-heading" className="text-lg font-medium">
          Your financial years
        </h2>
        {view.years.length === 0 ? (
          <p className="text-muted-foreground text-sm">No financial years yet.</p>
        ) : (
          <ul className="divide-y rounded-md border" aria-label="Financial years">
            {view.years.map((y) => (
              <li key={y.id} className="space-y-2 px-4 py-3 text-sm">
                <p>
                  <span className="font-medium">{y.label}</span>{" "}
                  <span className="text-muted-foreground">
                    {y.startDate} to {y.endDate}
                  </span>{" "}
                  <span className="rounded border px-1.5 py-0.5 text-xs capitalize">{y.status}</span>
                </p>
                {y.status === "locked" && y.statusReason ? (
                  <p className="text-muted-foreground text-xs">Reason: {y.statusReason}</p>
                ) : null}
                {canManage && y.status === "open" ? (
                  <LockButton companyId={companyId} yearId={y.id} label={y.label} />
                ) : null}
                {canUnlock && y.status === "locked" ? (
                  <ReopenForm companyId={companyId} yearId={y.id} label={y.label} />
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      {canManage ? (
        <section aria-labelledby="new-year-heading" className="space-y-3">
          <h2 id="new-year-heading" className="text-lg font-medium">
            Create a financial year
          </h2>
          <CreateYearForm companyId={companyId} suggestion={view.suggestion} />
        </section>
      ) : null}
    </div>
  );
}
