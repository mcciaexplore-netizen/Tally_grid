/**
 * Balance Sheet as at a date: a MANAGEMENT view by account-group class (D-051 classes, accepted as written in D-058),
 * never a statutory format. "Assets" (debits minus credits) and "Liabilities and capital" (credits minus debits) as
 * the same nested group tree the Trial Balance uses, from every posted voucher up to and including the date (opening
 * balances are ordinary posted journals, and every financial year counts).
 *
 * Year-end closing is NOT built (Q-005 is not decided), so income and expenses are never transferred to capital. The
 * result so far is shown as ONE explicit line under Liabilities and capital: cumulative income minus expenses from the
 * first posting up to the date. With that line Assets = Liabilities and capital always (double entry); when they do
 * not agree, `agree` is false and `difference` says by how much. Stock is not included (inventory is not built).
 * Pure: all arithmetic is `Money` (INV-07).
 */
import { Money } from "@/lib/money";
import { MIN_REPORT_DATE, isReportDate } from "./period";
import { buildSection, resultOf, type LedgerPostings, type NetResult, type StatementSection } from "./profit-loss";
import type { TbGroup } from "./trial-balance";

/** The label of the line that stands in for the year-end closing, exactly as the person reads it. */
export const PROFIT_LOSS_LINE_LABEL =
  "Profit and loss account (not yet transferred to capital: year-end closing is not built)";

export interface BalanceSheet {
  asOn: string;
  assets: StatementSection;
  liabilities: StatementSection;
  /**
   * Cumulative income minus expenses from the first posting up to `asOn`, signed: positive = profit (it adds to
   * Liabilities and capital), negative = loss (shown as a contra, Dr).
   */
  profitAndLoss: string;
  profitAndLossResult: NetResult;
  /** The date of the first posted voucher up to `asOn` (where the profit and loss line starts), else `null`. */
  firstPostingDate: string | null;
  assetsTotal: string;
  /** The liabilities section total plus the profit and loss line. */
  liabilitiesAndCapitalTotal: string;
  /** Assets total minus liabilities and capital total: always "0.00" for sound books. */
  difference: string;
  agree: boolean;
  ledgerCount: number;
}

/** `ledgers` are the ledgers with posted lines dated up to and including `asOn`. */
export function buildBalanceSheet(
  asOn: string,
  groups: readonly TbGroup[],
  ledgers: readonly LedgerPostings[],
  firstPostingDate: string | null = null,
): BalanceSheet {
  const span = { from: MIN_REPORT_DATE, to: asOn };
  const assets = buildSection("asset", span, groups, ledgers);
  const liabilities = buildSection("liability", span, groups, ledgers);
  const income = buildSection("income", span, groups, ledgers);
  const expenses = buildSection("expense", span, groups, ledgers);

  const profitAndLoss = Money.parse(income.total).sub(Money.parse(expenses.total));
  const liabilitiesAndCapital = Money.parse(liabilities.total).add(profitAndLoss);
  const difference = Money.parse(assets.total).sub(liabilitiesAndCapital);
  return {
    asOn,
    assets,
    liabilities,
    profitAndLoss: profitAndLoss.toString(),
    profitAndLossResult: resultOf(profitAndLoss.toString()),
    firstPostingDate,
    assetsTotal: assets.total,
    liabilitiesAndCapitalTotal: liabilitiesAndCapital.toString(),
    difference: difference.toString(),
    agree: difference.isZero(),
    ledgerCount: assets.ledgerCount + liabilities.ledgerCount + income.ledgerCount + expenses.ledgerCount,
  };
}

/** What the person asked for as the "as at" date in the query string. */
export type AsOnParam = { kind: "none" } | { kind: "ok"; asOn: string } | { kind: "invalid"; message: string };

export const AS_ON_MESSAGE = "Enter a real date between 2000 and 2100.";

/** Reads `asOn` from a Next.js `searchParams` object. A repeated value or anything that is not a real date is invalid. */
export function readAsOnParam(raw: Readonly<Record<string, string | string[] | undefined>>): AsOnParam {
  const { asOn } = raw;
  if (asOn === undefined || asOn === "") return { kind: "none" };
  return isReportDate(asOn) ? { kind: "ok", asOn } : { kind: "invalid", message: AS_ON_MESSAGE };
}
