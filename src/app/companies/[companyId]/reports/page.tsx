import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { getVerifiedUser } from "@/lib/auth/session.next.server";
import { getReportFormData } from "@/modules/reports";
import { CompanyNav } from "../../_components/company-nav";

export const metadata: Metadata = { title: "Reports" };

const REPORTS = [
  {
    path: "/day-book",
    title: "Day Book",
    description: "Every posted voucher in a period, oldest first, with its lines.",
  },
  {
    path: "/ledger",
    title: "Ledger statement",
    description: "One ledger over a period: its postings in order with a running balance.",
  },
  {
    path: "/trial-balance",
    title: "Trial Balance",
    description:
      "Debit and credit totals and the closing balance of every ledger, grouped, with a check that they agree.",
  },
] as const;

/** `companyId` is a SELECTION HINT (TIR-002); membership, `vouchers.view` and `accounts.view` are verified in the database. */
export default async function ReportsPage({ params }: { params: Promise<{ companyId: string }> }) {
  const user = await getVerifiedUser();
  if (!user) redirect("/login");
  const { companyId } = await params;
  const form = await getReportFormData(user, companyId);
  if (!form) notFound();

  return (
    <div className="space-y-6">
      <div className="space-y-5">
        <PageHeader
          title="Reports"
          back={{ href: `/companies/${companyId}`, label: "Back to the company" }}
          description="Read-only views of your books. Each one can be exported as a CSV file."
        />
        <CompanyNav companyId={companyId} permissions={form.permissions} current="/reports" />
      </div>

      <Alert variant="info" className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Badge variant="info">Posted vouchers only</Badge>
        <span className="min-w-0 flex-1 basis-56">
          Reports read posted vouchers only. Drafts and discarded vouchers never appear.
        </span>
      </Alert>

      <section aria-labelledby="reports-heading" className="space-y-3">
        <h2 id="reports-heading" className="text-base font-semibold">
          Choose a report
        </h2>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {REPORTS.map((report) => (
            <li key={report.path} className="flex">
              <Card className="hover:bg-muted/40 focus-within:ring-ring relative flex-1 transition-colors focus-within:ring-2">
                <CardHeader className="pb-5 sm:pb-6">
                  <CardTitle>
                    <Link
                      href={`/companies/${companyId}/reports${report.path}`}
                      className="underline-offset-4 outline-none after:absolute after:inset-0 after:rounded-xl hover:underline"
                    >
                      {report.title}
                    </Link>
                  </CardTitle>
                  <CardDescription>{report.description}</CardDescription>
                </CardHeader>
              </Card>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
