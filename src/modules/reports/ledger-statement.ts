/**
 * Ledger statement: one ledger over a period: opening balance, the posted lines in order with a running balance,
 * period totals and the closing balance. The database computes the sums and the running balance (window function
 * over `numeric`); this file shapes them and CHECKS them again with `Money` (INV-07). A balance is a signed decimal
 * string: positive = debit (Dr), negative = credit (Cr).
 *
 * The opening balance is the net of every posted line BEFORE the first day of the period. It is NOT an entered
 * opening balance: those do not exist yet (Q-017), so the page labels it exactly that way.
 */
import { Money } from "@/lib/money";
import type { Period } from "./period";

export interface StatementRow {
  voucherId: string;
  voucherDate: string;
  voucherType: string;
  number: string;
  voucherNarration: string | null;
  lineNarration: string | null;
  debit: string;
  credit: string;
  /** Running balance after this line (opening + lines so far), signed, from the database's window function. */
  balance: string;
}

/** Sums over the WHOLE period (not only the lines shown), from the database. */
export interface StatementSummary {
  /** Net of all posted lines before the period, signed. */
  opening: string;
  debit: string;
  credit: string;
  lineCount: number;
}

export interface StatementLedger {
  id: string;
  name: string;
  code: string | null;
  isActive: boolean;
  groupName: string;
}

export interface StatementLine {
  date: string;
  voucherId: string;
  voucherType: string;
  voucherNumber: string;
  narration: string | null;
  lineNarration: string | null;
  debit: string;
  credit: string;
  /** Signed running balance. */
  balance: string;
}

export interface LedgerStatement {
  ledger: StatementLedger;
  period: Period;
  /** Signed. */
  opening: string;
  lines: StatementLine[];
  periodDebit: string;
  periodCredit: string;
  /** Signed. */
  closing: string;
  lineCount: number;
  truncated: boolean;
  /** The running balances are consistent with the opening balance and the totals (a self-check on the database's sums). */
  consistent: boolean;
}

export function buildStatement(
  ledger: StatementLedger,
  period: Period,
  rows: readonly StatementRow[],
  summary: StatementSummary,
  limit: number,
): LedgerStatement {
  const opening = Money.parse(summary.opening);
  const periodDebit = Money.parse(summary.debit);
  const periodCredit = Money.parse(summary.credit);
  const closing = opening.add(periodDebit).sub(periodCredit);
  const truncated = summary.lineCount > limit;

  // Every shown balance must be the previous one plus this line; when all lines are shown the last must be the closing.
  let consistent = true;
  let previous = opening;
  for (const row of rows) {
    const expected = previous.add(Money.parse(row.debit)).sub(Money.parse(row.credit));
    if (!expected.eq(Money.parse(row.balance))) consistent = false;
    previous = expected;
  }
  if (!truncated && (rows.length !== summary.lineCount || !previous.eq(closing))) consistent = false;

  return {
    ledger,
    period,
    opening: opening.toString(),
    lines: rows.map((r) => ({
      date: r.voucherDate,
      voucherId: r.voucherId,
      voucherType: r.voucherType,
      voucherNumber: r.number,
      narration: r.voucherNarration,
      lineNarration: r.lineNarration,
      debit: r.debit,
      credit: r.credit,
      balance: r.balance,
    })),
    periodDebit: periodDebit.toString(),
    periodCredit: periodCredit.toString(),
    closing: closing.toString(),
    lineCount: summary.lineCount,
    truncated,
    consistent,
  };
}
