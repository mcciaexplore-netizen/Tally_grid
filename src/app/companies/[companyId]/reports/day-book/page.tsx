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
  getDayBook,
  getReportFormData,
  readableDate,
  readPeriodParams,
  voucherTypeLabel,
  type Period,
} from "@/modules/reports";
import { ReportFrame } from "../_components/report-frame";
import { LINK_CLASS, reportHref, textParam, voucherHref, type SearchParams } from "../_lib/links";

export const metadata: Metadata = { title: "Day Book" };

const AMOUNT = "text-right tabular-nums whitespace-nowrap";

/**
 * `companyId` is a SELECTION HINT (TIR-002) and `from` / `to` are untrusted FILTER inputs (TIR-004): the module
 * validates both and verifies membership, `vouchers.view` and `accounts.view` in the database. Every refusal is the
 * same 404.
 */
export default async function DayBookPage({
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
  const book = period ? await getDayBook(user, companyId, period) : null;
  if (period && !book) notFound();

  return (
    <ReportFrame
      companyId={companyId}
      form={form}
      title="Day Book"
      description="Every posted voucher in the period, oldest first, with its lines."
      from={period?.from ?? textParam(sp, "from")}
      to={period?.to ?? textParam(sp, "to")}
      periodError={requested.kind === "invalid" ? requested.message : null}
      exportHref={period ? reportHref(companyId, "/day-book/export", { from: period.from, to: period.to }) : null}
    >
      {!book || !period ? (
        <EmptyState title={requested.kind === "invalid" ? "Choose a valid period." : "No financial year yet."}>
          {requested.kind === "invalid"
            ? "Fix the dates above and press Show report."
            : "Pick a first and a last date above, or create a financial year first."}
        </EmptyState>
      ) : (
        <section aria-labelledby="day-book-heading" className="space-y-4">
          <div className="space-y-1">
            <h2 id="day-book-heading" className="text-base font-semibold">
              {readableDate(period.from)} to {readableDate(period.to)}
            </h2>
            <p className="text-muted-foreground text-sm">
              {book.voucherCount} posted {book.voucherCount === 1 ? "voucher" : "vouchers"}.
            </p>
          </div>

          {book.truncated ? (
            <Alert variant="warning" role="status">
              Showing the first {book.vouchers.length} of {book.voucherCount} vouchers. The totals below cover all of
              them. Choose a shorter period to see the rest, or export the CSV.
            </Alert>
          ) : null}

          {book.vouchers.length === 0 ? (
            <EmptyState title="No posted vouchers in this period.">
              Drafts do not appear in reports until they are posted.
            </EmptyState>
          ) : (
            <TableWrap>
              <Table>
                <caption className="sr-only">
                  Day Book from {readableDate(period.from)} to {readableDate(period.to)}
                </caption>
                <THead>
                  <tr>
                    <Th>Date</Th>
                    <Th>Voucher</Th>
                    <Th>Particulars</Th>
                    <Th className="text-right">Debit</Th>
                    <Th className="text-right">Credit</Th>
                  </tr>
                </THead>
                {book.vouchers.map((voucher) => (
                  <TBody key={voucher.id} className="border-t">
                    <tr className="bg-muted/30">
                      <Th scope="row" className="py-2.5 font-medium">
                        {readableDate(voucher.date)}
                      </Th>
                      <Td className="py-2.5 whitespace-nowrap">
                        <Link href={voucherHref(companyId, voucher.id)} className={`${LINK_CLASS} font-medium`}>
                          {voucherTypeLabel(voucher.type)} {voucher.number}
                        </Link>
                      </Td>
                      <Td colSpan={3} className="text-muted-foreground py-2.5">
                        {voucher.narration ?? <span className="italic">No narration</span>}
                      </Td>
                    </tr>
                    {voucher.lines.map((line) => (
                      <tr key={line.lineNo}>
                        <Th scope="row" colSpan={3} className="py-2 pl-8 font-normal whitespace-normal">
                          <Link
                            href={reportHref(companyId, "/ledger", {
                              ledgerId: line.ledgerId,
                              from: period.from,
                              to: period.to,
                            })}
                            className={LINK_CLASS}
                          >
                            {line.ledgerName}
                          </Link>
                          {line.narration ? (
                            <span className="text-muted-foreground block text-xs">{line.narration}</span>
                          ) : null}
                        </Th>
                        <Td className={`${AMOUNT} py-2`}>{line.debit === "0.00" ? "" : formatAmount(line.debit)}</Td>
                        <Td className={`${AMOUNT} py-2`}>{line.credit === "0.00" ? "" : formatAmount(line.credit)}</Td>
                      </tr>
                    ))}
                  </TBody>
                ))}
                <tfoot className="bg-muted/60 border-t font-semibold">
                  <tr>
                    <Th scope="row" colSpan={3} className="text-foreground py-3 text-sm">
                      Period total
                    </Th>
                    <Td className={AMOUNT}>{formatAmount(book.totalDebit)}</Td>
                    <Td className={AMOUNT}>{formatAmount(book.totalCredit)}</Td>
                  </tr>
                </tfoot>
              </Table>
            </TableWrap>
          )}

          {book.agree ? (
            <Alert variant="success" role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <Badge variant="success">Totals agree</Badge>
              <span>Debits and credits are both {formatAmount(book.totalDebit)}.</span>
            </Alert>
          ) : (
            <Alert variant="error" role="alert">
              <strong>Totals do not agree.</strong> Debits are {formatAmount(book.totalDebit)} and credits are{" "}
              {formatAmount(book.totalCredit)}. Every posted voucher must balance, so something is wrong with the books:
              do not rely on this report and contact support.
            </Alert>
          )}
        </section>
      )}
    </ReportFrame>
  );
}
