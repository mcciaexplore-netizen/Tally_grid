import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableWrap, TBody, Td, Th, THead } from "@/components/ui/table";
import { getVerifiedUser } from "@/lib/auth/session.next.server";
import {
  formatAmount,
  formatBalance,
  getReportFormData,
  getTrialBalance,
  readableDate,
  readPeriodParams,
  type Period,
} from "@/modules/reports";
import { ReportFrame } from "../_components/report-frame";
import { indentClass, LINK_CLASS, reportHref, textParam, type SearchParams } from "../_lib/links";

export const metadata: Metadata = { title: "Trial Balance" };

const AMOUNT = "text-right tabular-nums whitespace-nowrap";
const NATURE_NAMES: Readonly<Record<string, string>> = {
  asset: "Assets",
  liability: "Liabilities",
  income: "Income",
  expense: "Expenses",
};

/**
 * `companyId` is a SELECTION HINT (TIR-002); `from` / `to` are untrusted FILTER inputs (TIR-004). Membership,
 * `vouchers.view` and `accounts.view` are verified in the database; every refusal is the same 404.
 */
export default async function TrialBalancePage({
  params,
  searchParams,
}: {
  params: Promise<{ companyId: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const user = await getVerifiedUser();
  if (!user) redirect("/login");
  const { companyId } = await params;
  const form = await getReportFormData(user, companyId);
  if (!form) notFound();

  const sp = await searchParams;
  const requested = readPeriodParams(sp);
  const period: Period | null =
    requested.kind === "ok" ? requested.period : requested.kind === "none" ? form.defaultPeriod : null;
  const tb = period ? await getTrialBalance(user, companyId, period) : null;
  if (period && !tb) notFound();

  return (
    <ReportFrame
      companyId={companyId}
      form={form}
      title="Trial Balance"
      description="Every ledger with activity in the period, grouped, with debit and credit totals and the closing balance."
      from={period?.from ?? textParam(sp, "from")}
      to={period?.to ?? textParam(sp, "to")}
      periodError={requested.kind === "invalid" ? requested.message : null}
      exportHref={period ? reportHref(companyId, "/trial-balance/export", { from: period.from, to: period.to }) : null}
      provisional="Without opening balances and without stock. Groups are provisional until your Chartered Accountant confirms them."
    >
      {!tb || !period ? (
        <EmptyState title={requested.kind === "invalid" ? "Choose a valid period." : "No financial year yet."}>
          {requested.kind === "invalid"
            ? "Fix the dates above and press Show report."
            : "Pick a first and a last date above, or create a financial year first."}
        </EmptyState>
      ) : (
        <section aria-labelledby="tb-heading" className="space-y-4">
          <div className="space-y-1">
            <h2 id="tb-heading" className="text-base font-semibold">
              {readableDate(period.from)} to {readableDate(period.to)}
            </h2>
            <p className="text-muted-foreground text-sm">
              {tb.ledgerCount} {tb.ledgerCount === 1 ? "ledger" : "ledgers"} with activity or a balance from earlier
              postings. Opening is the net of posted vouchers before {readableDate(period.from)}, not an entered opening
              balance. Dr is a debit balance and Cr is a credit balance.
            </p>
          </div>

          {tb.rows.length === 0 ? (
            <EmptyState title="No posted vouchers in this period.">
              Drafts do not appear in reports until they are posted.
            </EmptyState>
          ) : (
            <TableWrap>
              <Table>
                <caption className="sr-only">
                  Trial Balance from {readableDate(period.from)} to {readableDate(period.to)}
                </caption>
                <THead>
                  <tr>
                    <Th>Group and ledger</Th>
                    <Th className="text-right">Opening</Th>
                    <Th className="text-right">Debit</Th>
                    <Th className="text-right">Credit</Th>
                    <Th className="text-right">Closing balance</Th>
                  </tr>
                </THead>
                <TBody>
                  {tb.rows.map((row) =>
                    row.kind === "group" ? (
                      <tr key={`g-${row.id}`} className="bg-muted/40 font-semibold">
                        <Th scope="row" className="py-2.5 text-sm font-semibold whitespace-normal">
                          <span className={`${indentClass(row.depth)} block`}>
                            <span className="sr-only">Group: </span>
                            {row.name}
                            {row.nature ? (
                              <span className="text-muted-foreground ml-2 text-xs font-normal">
                                {NATURE_NAMES[row.nature] ?? row.nature}
                              </span>
                            ) : null}
                          </span>
                        </Th>
                        <Td className={AMOUNT}>{formatBalance(row.opening)}</Td>
                        <Td className={AMOUNT}>{formatAmount(row.debit)}</Td>
                        <Td className={AMOUNT}>{formatAmount(row.credit)}</Td>
                        <Td className={AMOUNT}>{formatBalance(row.closing)}</Td>
                      </tr>
                    ) : (
                      <tr key={`l-${row.id}`}>
                        <Th scope="row" className="py-2.5 font-normal whitespace-normal">
                          <span className={`${indentClass(row.depth)} block`}>
                            <span className="sr-only">Ledger: </span>
                            <Link
                              href={reportHref(companyId, "/ledger", {
                                ledgerId: row.id,
                                from: period.from,
                                to: period.to,
                              })}
                              className={LINK_CLASS}
                            >
                              {row.name}
                            </Link>
                            {row.isActive ? null : (
                              <Badge variant="neutral" className="ml-2">
                                Inactive
                              </Badge>
                            )}
                          </span>
                        </Th>
                        <Td className={AMOUNT}>{formatBalance(row.opening)}</Td>
                        <Td className={AMOUNT}>{formatAmount(row.debit)}</Td>
                        <Td className={AMOUNT}>{formatAmount(row.credit)}</Td>
                        <Td className={AMOUNT}>{formatBalance(row.closing)}</Td>
                      </tr>
                    ),
                  )}
                </TBody>
                <tfoot className="bg-muted/60 border-t font-semibold">
                  <tr>
                    <Th scope="row" className="text-foreground py-3 text-sm">
                      Total
                    </Th>
                    <Td />
                    <Td className={AMOUNT}>{formatAmount(tb.totals.debit)}</Td>
                    <Td className={AMOUNT}>{formatAmount(tb.totals.credit)}</Td>
                    <Td />
                  </tr>
                </tfoot>
              </Table>
            </TableWrap>
          )}

          {tb.agree ? (
            <Alert variant="success" role="status" className="space-y-1">
              <p>
                <Badge variant="success">Totals agree</Badge>
              </p>
              <p>
                Debit total {formatAmount(tb.totals.debit)} equals credit total {formatAmount(tb.totals.credit)}.
              </p>
              <p>
                Closing debit balances {formatAmount(tb.totals.closingDebit)} equal closing credit balances{" "}
                {formatAmount(tb.totals.closingCredit)}.
              </p>
            </Alert>
          ) : (
            <Alert variant="error" role="alert" className="space-y-1">
              <p>
                <strong>Totals do NOT agree.</strong> Every posted voucher must balance, so something is wrong with the
                books: do not rely on this report and contact support.
              </p>
              <p>
                Debit total {formatAmount(tb.totals.debit)}, credit total {formatAmount(tb.totals.credit)}. Closing
                debit balances {formatAmount(tb.totals.closingDebit)}, closing credit balances{" "}
                {formatAmount(tb.totals.closingCredit)}. Opening debit balances {formatAmount(tb.totals.openingDebit)},
                opening credit balances {formatAmount(tb.totals.openingCredit)}.
              </p>
            </Alert>
          )}
        </section>
      )}
    </ReportFrame>
  );
}
