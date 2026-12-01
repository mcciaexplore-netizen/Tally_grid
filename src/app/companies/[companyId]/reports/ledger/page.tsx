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
  getLedgerStatement,
  getReportFormData,
  readableDate,
  readLedgerParam,
  readPeriodParams,
  voucherTypeLabel,
  type Period,
} from "@/modules/reports";
import { ReportFrame } from "../_components/report-frame";
import { LINK_CLASS, reportHref, textParam, voucherHref, type SearchParams } from "../_lib/links";

export const metadata: Metadata = { title: "Ledger statement" };

const AMOUNT = "text-right tabular-nums whitespace-nowrap";
const OPENING_LABEL = "Opening (from earlier postings; opening balances are not available yet)";

/**
 * `companyId` is a SELECTION HINT (TIR-002); `ledgerId`, `from` and `to` are untrusted TARGET / FILTER inputs
 * (TIR-004): validated here and in the module, and the ledger is looked up INSIDE the verified company, so another
 * company's ledger id is the same 404 as a missing one.
 */
export default async function LedgerStatementPage({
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
  const ledgerParam = readLedgerParam(sp);
  const period: Period | null =
    requested.kind === "ok" ? requested.period : requested.kind === "none" ? form.defaultPeriod : null;
  const statement =
    period && ledgerParam.kind === "ok"
      ? await getLedgerStatement(user, companyId, { ledgerId: ledgerParam.ledgerId, from: period.from, to: period.to })
      : null;
  if (period && ledgerParam.kind === "ok" && !statement) notFound();

  return (
    <ReportFrame
      companyId={companyId}
      form={form}
      title="Ledger statement"
      description="One ledger over a period: its posted lines in order with a running balance."
      from={period?.from ?? textParam(sp, "from")}
      to={period?.to ?? textParam(sp, "to")}
      periodError={requested.kind === "invalid" ? requested.message : null}
      exportHref={
        period && statement
          ? reportHref(companyId, "/ledger/export", { ledgerId: statement.ledger.id, from: period.from, to: period.to })
          : null
      }
      ledger={{ id: ledgerParam.kind === "ok" ? ledgerParam.ledgerId : "" }}
    >
      {ledgerParam.kind === "invalid" ? (
        <Alert variant="error" role="alert">
          Choose a ledger from the list.
        </Alert>
      ) : null}
      {!statement || !period ? (
        <EmptyState title="Choose a ledger and a period.">
          {form.ledgers.length === 0
            ? "This company has no ledgers yet. Create some under Accounts first."
            : "Pick a ledger above and press Show report."}
        </EmptyState>
      ) : (
        <section aria-labelledby="statement-heading" className="space-y-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h2 id="statement-heading" className="text-base font-semibold">
                {statement.ledger.name}
              </h2>
              {statement.ledger.isActive ? null : <Badge variant="neutral">Inactive</Badge>}
            </div>
            <p className="text-muted-foreground text-sm">
              {statement.ledger.groupName}
              {statement.ledger.code ? ` · ${statement.ledger.code}` : ""} · {readableDate(period.from)} to{" "}
              {readableDate(period.to)} · {statement.lineCount} posted {statement.lineCount === 1 ? "line" : "lines"}
            </p>
          </div>

          {statement.truncated ? (
            <Alert variant="warning" role="status">
              Showing the first {statement.lines.length} of {statement.lineCount} lines. The totals and the closing
              balance cover all of them. Choose a shorter period to see the rest, or export the CSV.
            </Alert>
          ) : null}
          {statement.consistent ? null : (
            <Alert variant="error" role="alert">
              <strong>The running balances do not agree with the totals.</strong> Do not rely on this statement and
              contact support.
            </Alert>
          )}

          <TableWrap>
            <Table>
              <caption className="sr-only">
                Statement of {statement.ledger.name} from {readableDate(period.from)} to {readableDate(period.to)}
              </caption>
              <THead>
                <tr>
                  <Th>Date</Th>
                  <Th>Voucher</Th>
                  <Th>Narration</Th>
                  <Th className="text-right">Debit</Th>
                  <Th className="text-right">Credit</Th>
                  <Th className="text-right">Balance</Th>
                </tr>
              </THead>
              <TBody>
                <tr className="bg-muted/30">
                  <Th scope="row" colSpan={5} className="text-muted-foreground py-3 font-normal whitespace-normal">
                    {OPENING_LABEL}
                  </Th>
                  <Td className={`${AMOUNT} font-medium`}>{formatBalance(statement.opening)}</Td>
                </tr>
                {statement.lines.map((line, index) => (
                  <tr key={`${line.voucherId}-${index}`}>
                    <Th scope="row" className="font-normal">
                      {readableDate(line.date)}
                    </Th>
                    <Td className="whitespace-nowrap">
                      <Link href={voucherHref(companyId, line.voucherId)} className={LINK_CLASS}>
                        {voucherTypeLabel(line.voucherType)} {line.voucherNumber}
                      </Link>
                    </Td>
                    <Td>
                      {line.narration ?? <span className="text-muted-foreground italic">No narration</span>}
                      {line.lineNarration ? (
                        <span className="text-muted-foreground block text-xs">{line.lineNarration}</span>
                      ) : null}
                    </Td>
                    <Td className={AMOUNT}>{line.debit === "0.00" ? "" : formatAmount(line.debit)}</Td>
                    <Td className={AMOUNT}>{line.credit === "0.00" ? "" : formatAmount(line.credit)}</Td>
                    <Td className={AMOUNT}>{formatBalance(line.balance)}</Td>
                  </tr>
                ))}
              </TBody>
              <tfoot className="bg-muted/60 border-t font-semibold">
                <tr>
                  <Th scope="row" colSpan={3} className="text-foreground py-3 text-sm">
                    Period total
                  </Th>
                  <Td className={AMOUNT}>{formatAmount(statement.periodDebit)}</Td>
                  <Td className={AMOUNT}>{formatAmount(statement.periodCredit)}</Td>
                  <Td />
                </tr>
                <tr className="border-t">
                  <Th scope="row" colSpan={5} className="text-foreground py-3 text-sm">
                    Closing balance
                  </Th>
                  <Td className={AMOUNT}>{formatBalance(statement.closing)}</Td>
                </tr>
              </tfoot>
            </Table>
          </TableWrap>
          <p className="text-muted-foreground text-xs">
            Dr is a debit balance and Cr is a credit balance. The opening balance is the net of every posted voucher
            before {readableDate(period.from)}; an entered opening balance is not available yet.
          </p>
        </section>
      )}
    </ReportFrame>
  );
}
