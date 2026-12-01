/**
 * The rows of each report's CSV export (pure; `@/lib/csv` turns them into a file). One rule for every file: amounts are
 * plain decimal strings (`csvAmount`, never text-guarded because the system generated them) and everything a person
 * typed (narrations, ledger names, voucher numbers) is TEXT, so the formula-injection guard applies to it.
 */
import { csvAmount, type CsvCell } from "@/lib/csv";
import type { DayBook } from "./day-book";
import { balanceParts, voucherTypeLabel } from "./format";
import type { LedgerStatement } from "./ledger-statement";
import type { TrialBalance } from "./trial-balance";

/** A debit or credit amount, or an empty cell for the side a line does not use (exactly one side is positive). */
const side = (decimal: string): CsvCell => (decimal === "0.00" ? "" : csvAmount(decimal));

/** A signed balance as an absolute amount and a Dr/Cr marker, so a spreadsheet can still add the amounts. */
function balanceCells(signed: string): CsvCell[] {
  const { amount, side: marker } = balanceParts(signed);
  return [csvAmount(amount), marker];
}

export function dayBookCsv(book: DayBook): CsvCell[][] {
  const rows: CsvCell[][] = [
    ["Date", "Voucher type", "Voucher number", "Voucher narration", "Ledger", "Debit", "Credit", "Line narration"],
  ];
  for (const voucher of book.vouchers) {
    for (const line of voucher.lines) {
      rows.push([
        voucher.date,
        voucherTypeLabel(voucher.type),
        voucher.number,
        voucher.narration,
        line.ledgerName,
        side(line.debit),
        side(line.credit),
        line.narration,
      ]);
    }
  }
  rows.push(["Total", "", "", "", "", csvAmount(book.totalDebit), csvAmount(book.totalCredit), ""]);
  return rows;
}

export function ledgerStatementCsv(statement: LedgerStatement): CsvCell[][] {
  const rows: CsvCell[][] = [
    ["Date", "Voucher type", "Voucher number", "Narration", "Debit", "Credit", "Balance", "Dr/Cr"],
    [
      statement.period.from,
      "",
      "",
      "Opening (from earlier postings; opening balances are not available yet)",
      "",
      "",
      ...balanceCells(statement.opening),
    ],
  ];
  for (const line of statement.lines) {
    rows.push([
      line.date,
      voucherTypeLabel(line.voucherType),
      line.voucherNumber,
      [line.narration, line.lineNarration].filter((t): t is string => t !== null && t !== "").join(" | "),
      side(line.debit),
      side(line.credit),
      ...balanceCells(line.balance),
    ]);
  }
  rows.push(["", "", "", "Period total", csvAmount(statement.periodDebit), csvAmount(statement.periodCredit), "", ""]);
  rows.push([statement.period.to, "", "", "Closing balance", "", "", ...balanceCells(statement.closing)]);
  return rows;
}

/** Ledger rows only, with the group path as a column: no group subtotals, so the amount columns add up correctly. */
export function trialBalanceCsv(tb: TrialBalance): CsvCell[][] {
  const rows: CsvCell[][] = [
    ["Group", "Ledger", "Opening", "Opening Dr/Cr", "Debit", "Credit", "Closing", "Closing Dr/Cr"],
  ];
  for (const row of tb.rows) {
    if (row.kind !== "ledger") continue;
    rows.push([
      row.groupPath,
      row.name,
      ...balanceCells(row.opening),
      csvAmount(row.debit),
      csvAmount(row.credit),
      ...balanceCells(row.closing),
    ]);
  }
  // The Debit and Credit columns total here. The balance columns are one-sided per ledger, so their totals are shown
  // separately for the debit side and for the credit side; each pair must agree.
  rows.push(["Total", "", "", "", csvAmount(tb.totals.debit), csvAmount(tb.totals.credit), "", ""]);
  rows.push([
    "Debit-side balances",
    "",
    csvAmount(tb.totals.openingDebit),
    "Dr",
    "",
    "",
    csvAmount(tb.totals.closingDebit),
    "Dr",
  ]);
  rows.push([
    "Credit-side balances",
    "",
    csvAmount(tb.totals.openingCredit),
    "Cr",
    "",
    "",
    csvAmount(tb.totals.closingCredit),
    "Cr",
  ]);
  return rows;
}
