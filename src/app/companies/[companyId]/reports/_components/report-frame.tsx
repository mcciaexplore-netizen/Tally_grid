import type { ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { readableDate, type ReportFormData } from "@/modules/reports";
import { CompanyNav } from "../../../_components/company-nav";
import { PeriodForm } from "./period-form";

/**
 * The frame every report shares: header (title, back link, Export CSV), the company tabs, the scope note, the period
 * picker and the report itself. It receives what the server already loaded and verified.
 */
export function ReportFrame({
  companyId,
  form,
  title,
  description,
  from,
  to,
  periodError,
  exportHref,
  ledger,
  provisional,
  children,
}: {
  companyId: string;
  form: ReportFormData;
  title: string;
  description: string;
  /** What the period inputs show (a valid period, or what the person typed when it was invalid). */
  from: string;
  to: string;
  periodError: string | null;
  /** Where "Export CSV" goes; `null` hides the link (no valid report to export yet). */
  exportHref: string | null;
  /** Present on the Ledger statement only: the ledger picker and its current value. */
  ledger?: { id: string };
  /** An extra scope note (for example the Trial Balance's "without opening balances" label). */
  provisional?: ReactNode;
  children: ReactNode;
}) {
  const years = form.years.map((y) => ({
    id: y.id,
    startDate: y.startDate,
    endDate: y.endDate,
    text: `${y.label} (${readableDate(y.startDate)} to ${readableDate(y.endDate)})${y.status === "locked" ? ", locked" : ""}`,
  }));
  const ledgers = ledger
    ? form.ledgers.map((l) => ({
        id: l.id,
        text: `${l.name}${l.code ? ` (${l.code})` : ""} - ${l.groupName}${l.isActive ? "" : " - inactive"}`,
      }))
    : undefined;

  return (
    <div className="space-y-6">
      <div className="space-y-5">
        <PageHeader
          title={title}
          back={{ href: `/companies/${companyId}/reports`, label: "Back to reports" }}
          description={description}
          actions={
            exportHref ? (
              <a href={exportHref} className={buttonVariants({ variant: "outline" })}>
                Export CSV
              </a>
            ) : null
          }
        />
        <CompanyNav companyId={companyId} permissions={form.permissions} current="/reports" />
      </div>

      <Alert variant="info" className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Badge variant="info">Posted vouchers only</Badge>
        <span className="min-w-0 flex-1 basis-56">
          Drafts and discarded vouchers never appear in a report. A voucher that was reversed and its reversal both
          appear, and cancel each other out.
        </span>
      </Alert>
      {provisional ? (
        <Alert variant="warning" className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Badge variant="warning">Provisional</Badge>
          <span className="min-w-0 flex-1 basis-56">{provisional}</span>
        </Alert>
      ) : null}

      <Card>
        <CardContent className="space-y-4">
          <PeriodForm
            key={`${from}|${to}|${ledger?.id ?? ""}`}
            years={years}
            from={from}
            to={to}
            ledgers={ledgers}
            ledgerId={ledger?.id}
          />
          {periodError ? (
            <Alert variant="error" role="alert">
              {periodError}
            </Alert>
          ) : null}
        </CardContent>
      </Card>

      {children}
    </div>
  );
}
