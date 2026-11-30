import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { getVerifiedUser } from "@/lib/auth/session.next.server";
import { getFinancialYearsView } from "@/modules/financial-years";
import { CompanyNav } from "../../_components/company-nav";
import { CreateYearForm, LockButton, ReopenForm } from "./year-forms";

export const metadata: Metadata = { title: "Financial years" };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-04-01" -> "1 Apr 2026". Pure string work (no Date, so no time-zone surprises); anything else is shown as is. */
function readableDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  const month = m ? MONTHS[Number(m[2]) - 1] : undefined;
  return m && month ? `${Number(m[3])} ${month} ${m[1]}` : iso;
}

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
    <div className="space-y-6">
      <PageHeader
        title="Financial years"
        back={{ href: `/companies/${companyId}`, label: "Back to the company" }}
        description="A locked year will block posting once vouchers exist. Closing a year, year-end and carry-forward are not available yet and need an accounting decision first."
      />
      <CompanyNav companyId={companyId} permissions={view.permissions} current="/financial-years" />

      <div className="grid items-start gap-6 lg:grid-cols-3">
        <section
          aria-labelledby="years-heading"
          className={`space-y-3 ${canManage ? "lg:col-span-2" : "lg:col-span-3"}`}
        >
          <h2 id="years-heading" className="text-base font-semibold">
            Your financial years
          </h2>
          {view.years.length === 0 ? (
            <EmptyState title="No financial years yet.">
              {canManage
                ? "Create the first one with the form."
                : "Someone with permission to manage financial years needs to create the first one."}
            </EmptyState>
          ) : (
            <Card>
              <ul className="divide-y" aria-label="Financial years">
                {view.years.map((y) => (
                  <li key={y.id} className="space-y-3 px-5 py-4 sm:px-6">
                    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                      <div className="min-w-0">
                        <p className="text-base font-semibold">{y.label}</p>
                        <p className="text-muted-foreground text-sm">
                          {readableDate(y.startDate)} to {readableDate(y.endDate)}
                        </p>
                      </div>
                      <Badge variant={y.status === "open" ? "success" : "warning"} className="capitalize">
                        {y.status}
                      </Badge>
                    </div>
                    {y.status === "locked" && y.statusReason ? (
                      <p className="text-muted-foreground text-sm">Reason: {y.statusReason}</p>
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
            </Card>
          )}
        </section>

        {canManage ? (
          <section aria-labelledby="new-year-heading">
            <Card>
              <CardHeader>
                <CardTitle id="new-year-heading">Create a financial year</CardTitle>
                <CardDescription>
                  The dates are suggested from the company&apos;s start month. You can change them.
                </CardDescription>
              </CardHeader>
              <CreateYearForm companyId={companyId} suggestion={view.suggestion} />
            </Card>
          </section>
        ) : null}
      </div>
    </div>
  );
}
