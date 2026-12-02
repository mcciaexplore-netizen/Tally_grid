import "server-only";
import type { VerifiedUser } from "@/lib/auth/verified-user.server";
import type { Permission } from "@/lib/permissions";
import { readInCompany, type CompanyContext } from "@/lib/tenant.server";
import { buildBalanceSheet, type BalanceSheet } from "./balance-sheet";
import { buildDayBook, type DayBook, type DayBookRow, type DayBookSummary } from "./day-book";
import { buildStatement, type LedgerStatement, type StatementLedger, type StatementRow } from "./ledger-statement";
import {
  defaultPeriod,
  ledgerIdSchema,
  MIN_REPORT_DATE,
  parsePeriod,
  todayInIndia,
  type Period,
  type ReportYear,
} from "./period";
import { buildProfitLoss, type LedgerPostings, type ProfitLoss } from "./profit-loss";
import { buildTrialBalance, type TbGroup, type TbLedgerSums, type TrialBalance } from "./trial-balance";

export { balanceSheetCsv, dayBookCsv, ledgerStatementCsv, profitLossCsv, trialBalanceCsv } from "./csv-rows";
export {
  AS_ON_MESSAGE,
  PROFIT_LOSS_LINE_LABEL,
  readAsOnParam,
  type AsOnParam,
  type BalanceSheet,
} from "./balance-sheet";
export {
  contraSide,
  isDebitNatural,
  type LedgerPostings,
  type ProfitLoss,
  type SectionRow,
  type StatementClass,
  type StatementSection,
} from "./profit-loss";
export type { DayBook, DayBookLine, DayBookVoucher } from "./day-book";
export {
  balanceParts,
  formatAmount,
  formatBalance,
  voucherTypeLabel,
  VOUCHER_TYPE_LABELS,
  type BalanceSide,
} from "./format";
export type { LedgerStatement, StatementLedger, StatementLine } from "./ledger-statement";
export {
  defaultPeriod,
  isReportDate,
  matchingYearId,
  MAX_REPORT_DATE,
  MIN_REPORT_DATE,
  parsePeriod,
  PERIOD_MESSAGES,
  readableDate,
  readLedgerParam,
  readPeriodParams,
  todayInIndia,
  type LedgerParam,
  type Period,
  type PeriodParams,
  type ReportYear,
} from "./period";
export type { TbNature, TrialBalance, TrialBalanceRow, TrialBalanceTotals } from "./trial-balance";

/**
 * Reports (Phase 2 start): Day Book, Ledger statement and Trial Balance, then the Profit and Loss and the Balance
 * Sheet (management views by account-group class, D-058). READ-ONLY, and every query reads POSTED
 * vouchers only (`status = 'posted'`): drafts and discarded vouchers never reach a report (INV-02, INV-09). A voucher
 * that was reversed and its reversal are both posted and net to zero, so reports simply include both.
 *
 * Every function enters the company through `readInCompany` (INV-06: membership is verified in the database, then
 * `vouchers.view`; `accounts.view` is also required because the reports show ledger and group names). `null` means
 * "not found or not allowed" and the caller turns it into the same 404 (SD-12). The `companyIdHint` is only a selection
 * hint (TIR-002); the report filters (`ledgerId`, `from`, `to`) are TARGET / FILTER inputs (TIR-004): they are
 * validated here and still resolved inside the verified company.
 *
 * All sums and the Ledger statement's running balance are computed in PostgreSQL on `numeric` and read back as text
 * (`::numeric(18,2)::text`); any further arithmetic uses `Money` only (INV-07: no floating point anywhere).
 */

/** The most vouchers (Day Book) or lines (Ledger statement) a page shows; the export allows far more. Totals always
 *  cover the whole period, whatever is shown. */
export const PAGE_LIMITS = { dayBookVouchers: 1_000, statementLines: 2_000 } as const;
export const EXPORT_LIMITS = { dayBookVouchers: 50_000, statementLines: 100_000 } as const;

export interface ReportLedgerOption {
  id: string;
  name: string;
  code: string | null;
  isActive: boolean;
  groupName: string;
}

export interface ReportFormData {
  years: ReportYear[];
  ledgers: ReportLedgerOption[];
  /** The financial year containing today, else the latest; `null` when the company has no financial year yet. */
  defaultPeriod: Period | null;
  permissions: readonly Permission[];
}

/** Needs `vouchers.view` and `accounts.view`; otherwise `null` (same as not found). */
async function inReports<T>(
  user: VerifiedUser,
  companyIdHint: string,
  fn: (ctx: CompanyContext) => Promise<T | null>,
): Promise<T | null> {
  return readInCompany(user, companyIdHint, "vouchers.view", async (ctx) =>
    ctx.permissions.has("accounts.view") ? fn(ctx) : null,
  );
}

/** What the period picker and the ledger picker need. */
export async function getReportFormData(
  user: VerifiedUser,
  companyIdHint: string,
  now: Date = new Date(),
): Promise<ReportFormData | null> {
  return inReports(user, companyIdHint, async ({ tx, permissions }) => {
    const years = await tx.$queryRaw<ReportYear[]>`
      SELECT id::text AS id, label, start_date::text AS "startDate", end_date::text AS "endDate", status
        FROM app.financial_years WHERE company_id = app.current_company_id()
       ORDER BY start_date DESC, id`;
    const ledgers = await tx.$queryRaw<ReportLedgerOption[]>`
      SELECT l.id::text AS id, l.name, l.code, l.is_active AS "isActive", g.name AS "groupName"
        FROM app.ledgers l
        JOIN app.account_groups g ON g.company_id = l.company_id AND g.id = l.group_id
       WHERE l.company_id = app.current_company_id()
       ORDER BY lower(l.name), l.id`;
    return {
      years,
      ledgers,
      defaultPeriod: defaultPeriod(years, todayInIndia(now)),
      permissions: [...permissions].sort(),
    };
  });
}

export interface ReportOptions {
  /** A CSV export may carry far more rows than a page shows. */
  forExport?: boolean;
}

/**
 * Day Book: posted vouchers dated inside `period`, oldest first (date, then voucher type, then number), each with its
 * lines. `input` is untrusted (`{ from, to }`); anything invalid is `null`.
 */
export async function getDayBook(
  user: VerifiedUser,
  companyIdHint: string,
  input: unknown,
  options: ReportOptions = {},
): Promise<DayBook | null> {
  const period = parsePeriod(input);
  if (!period) return null;
  const limit = options.forExport ? EXPORT_LIMITS.dayBookVouchers : PAGE_LIMITS.dayBookVouchers;
  return inReports(user, companyIdHint, async ({ tx }) => {
    const [summary] = await tx.$queryRaw<DayBookSummary[]>`
      SELECT count(DISTINCT v.id)::int AS "voucherCount",
             coalesce(sum(l.debit::numeric), 0)::numeric(18,2)::text AS debit,
             coalesce(sum(l.credit::numeric), 0)::numeric(18,2)::text AS credit
        FROM app.vouchers v
        JOIN app.voucher_lines l ON l.company_id = v.company_id AND l.voucher_id = v.id
       WHERE v.company_id = app.current_company_id() AND v.status = 'posted'
         AND v.voucher_date BETWEEN ${period.from}::date AND ${period.to}::date`;
    const rows = await tx.$queryRaw<DayBookRow[]>`
      WITH picked AS (
        SELECT v.id, v.voucher_date, v.voucher_type, v.number, v.narration
          FROM app.vouchers v
         WHERE v.company_id = app.current_company_id() AND v.status = 'posted'
           AND v.voucher_date BETWEEN ${period.from}::date AND ${period.to}::date
         ORDER BY v.voucher_date, v.voucher_type, length(v.number), v.number, v.id
         LIMIT ${limit}::int
      )
      SELECT p.id::text AS "voucherId", p.voucher_date::text AS "voucherDate", p.voucher_type AS "voucherType",
             p.number, p.narration AS "voucherNarration", l.line_no::int AS "lineNo",
             l.ledger_id::text AS "ledgerId", g.name AS "ledgerName",
             l.debit::numeric(18,2)::text AS debit, l.credit::numeric(18,2)::text AS credit,
             l.narration AS "lineNarration"
        FROM picked p
        JOIN app.voucher_lines l ON l.company_id = app.current_company_id() AND l.voucher_id = p.id
        JOIN app.ledgers g ON g.company_id = l.company_id AND g.id = l.ledger_id
       ORDER BY p.voucher_date, p.voucher_type, length(p.number), p.number, p.id, l.line_no`;
    return buildDayBook(period, rows, summary ?? { voucherCount: 0, debit: "0.00", credit: "0.00" }, limit);
  });
}

/**
 * Statement of one ledger. `null` when the company, the permission or the ledger is not available (a ledger id of
 * another company is simply "not found": the id is a TARGET resolved inside the verified company, TIR-004).
 */
export async function getLedgerStatement(
  user: VerifiedUser,
  companyIdHint: string,
  input: { ledgerId: unknown; from: unknown; to: unknown },
  options: ReportOptions = {},
): Promise<LedgerStatement | null> {
  const period = parsePeriod({ from: input.from, to: input.to });
  const ledgerId = ledgerIdSchema.safeParse(input.ledgerId);
  if (!period || !ledgerId.success) return null;
  const id = ledgerId.data;
  const limit = options.forExport ? EXPORT_LIMITS.statementLines : PAGE_LIMITS.statementLines;
  return inReports(user, companyIdHint, async ({ tx }) => {
    const [ledger] = await tx.$queryRaw<StatementLedger[]>`
      SELECT l.id::text AS id, l.name, l.code, l.is_active AS "isActive", g.name AS "groupName"
        FROM app.ledgers l
        JOIN app.account_groups g ON g.company_id = l.company_id AND g.id = l.group_id
       WHERE l.company_id = app.current_company_id() AND l.id = ${id}::uuid`;
    if (!ledger) return null;
    const [summary] = await tx.$queryRaw<{ opening: string; debit: string; credit: string; lineCount: number }[]>`
      SELECT coalesce(sum(CASE WHEN v.voucher_date < ${period.from}::date THEN l.debit::numeric - l.credit::numeric END), 0)::numeric(18,2)::text AS opening,
             coalesce(sum(CASE WHEN v.voucher_date >= ${period.from}::date THEN l.debit::numeric END), 0)::numeric(18,2)::text AS debit,
             coalesce(sum(CASE WHEN v.voucher_date >= ${period.from}::date THEN l.credit::numeric END), 0)::numeric(18,2)::text AS credit,
             (count(*) FILTER (WHERE v.voucher_date >= ${period.from}::date))::int AS "lineCount"
        FROM app.voucher_lines l
        JOIN app.vouchers v ON v.company_id = l.company_id AND v.id = l.voucher_id
       WHERE l.company_id = app.current_company_id() AND l.ledger_id = ${id}::uuid
         AND v.status = 'posted' AND v.voucher_date <= ${period.to}::date`;
    const rows = await tx.$queryRaw<StatementRow[]>`
      WITH opening AS (
        SELECT coalesce(sum(l.debit::numeric - l.credit::numeric), 0) AS net
          FROM app.voucher_lines l
          JOIN app.vouchers v ON v.company_id = l.company_id AND v.id = l.voucher_id
         WHERE l.company_id = app.current_company_id() AND l.ledger_id = ${id}::uuid
           AND v.status = 'posted' AND v.voucher_date < ${period.from}::date
      ), lines AS (
        SELECT v.id AS voucher_id, v.voucher_date, v.voucher_type, v.number, v.narration AS voucher_narration,
               l.line_no, l.narration AS line_narration, l.debit::numeric AS debit, l.credit::numeric AS credit
          FROM app.voucher_lines l
          JOIN app.vouchers v ON v.company_id = l.company_id AND v.id = l.voucher_id
         WHERE l.company_id = app.current_company_id() AND l.ledger_id = ${id}::uuid
           AND v.status = 'posted' AND v.voucher_date BETWEEN ${period.from}::date AND ${period.to}::date
      )
      SELECT x.voucher_id::text AS "voucherId", x.voucher_date::text AS "voucherDate", x.voucher_type AS "voucherType",
             x.number, x.voucher_narration AS "voucherNarration", x.line_narration AS "lineNarration",
             x.debit::numeric(18,2)::text AS debit, x.credit::numeric(18,2)::text AS credit,
             (o.net + sum(x.debit - x.credit) OVER (
                ORDER BY x.voucher_date, x.voucher_type, length(x.number), x.number, x.voucher_id, x.line_no
                ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW))::numeric(18,2)::text AS balance
        FROM lines x CROSS JOIN opening o
       ORDER BY x.voucher_date, x.voucher_type, length(x.number), x.number, x.voucher_id, x.line_no
       LIMIT ${limit}::int`;
    return buildStatement(
      ledger,
      period,
      rows,
      summary ?? { opening: "0.00", debit: "0.00", credit: "0.00", lineCount: 0 },
      limit,
    );
  });
}

/** `{ from, to }` for a period, or `{ asOn }` for everything up to and including a date (no opening column then). */
export type TrialBalanceInput = { from: unknown; to: unknown } | { asOn: unknown };

/**
 * Trial Balance for a period: per ledger with activity (or a balance from earlier postings) the opening net, the
 * period's debit and credit totals and the closing balance, nested under the group tree with subtotals, and totals
 * that must agree. Without opening balances and without stock; groups are provisional (CA-05).
 */
export async function getTrialBalance(
  user: VerifiedUser,
  companyIdHint: string,
  input: TrialBalanceInput,
): Promise<TrialBalance | null> {
  const period = parsePeriod("asOn" in input ? { from: MIN_REPORT_DATE, to: input.asOn } : input);
  if (!period) return null;
  return inReports(user, companyIdHint, async ({ tx }) => {
    const groups = await tx.$queryRaw<TbGroup[]>`
      SELECT id::text AS id, parent_id::text AS "parentId", name, nature
        FROM app.account_groups WHERE company_id = app.current_company_id()
       ORDER BY lower(name), id`;
    const ledgers = await tx.$queryRaw<TbLedgerSums[]>`
      SELECT lg.id::text AS "ledgerId", lg.name, lg.code, lg.group_id::text AS "groupId", lg.is_active AS "isActive",
             coalesce(sum(CASE WHEN v.voucher_date < ${period.from}::date THEN l.debit::numeric - l.credit::numeric END), 0)::numeric(18,2)::text AS opening,
             coalesce(sum(CASE WHEN v.voucher_date >= ${period.from}::date THEN l.debit::numeric END), 0)::numeric(18,2)::text AS debit,
             coalesce(sum(CASE WHEN v.voucher_date >= ${period.from}::date THEN l.credit::numeric END), 0)::numeric(18,2)::text AS credit,
             (count(*) FILTER (WHERE v.voucher_date >= ${period.from}::date))::int AS "lineCount"
        FROM app.voucher_lines l
        JOIN app.vouchers v ON v.company_id = l.company_id AND v.id = l.voucher_id
        JOIN app.ledgers lg ON lg.company_id = l.company_id AND lg.id = l.ledger_id
       WHERE l.company_id = app.current_company_id() AND v.status = 'posted' AND v.voucher_date <= ${period.to}::date
       GROUP BY lg.id, lg.name, lg.code, lg.group_id, lg.is_active`;
    return buildTrialBalance(period, groups, ledgers);
  });
}

/**
 * Profit and Loss for a period: income and expense ledgers with POSTED lines dated inside the period, nested under the
 * group tree, with the net profit or loss. A management view by class, not a statutory format; no stock; no year-end
 * closing (Q-005). Same permissions as the Trial Balance; `null` = not found or not allowed (SD-12).
 */
export async function getProfitAndLoss(
  user: VerifiedUser,
  companyIdHint: string,
  input: { from: unknown; to: unknown },
): Promise<ProfitLoss | null> {
  const period = parsePeriod(input);
  if (!period) return null;
  return inReports(user, companyIdHint, async ({ tx }) => {
    const groups = await tx.$queryRaw<TbGroup[]>`
      SELECT id::text AS id, parent_id::text AS "parentId", name, nature
        FROM app.account_groups
       WHERE company_id = app.current_company_id() AND nature IN ('income', 'expense')
       ORDER BY lower(name), id`;
    const ledgers = await tx.$queryRaw<LedgerPostings[]>`
      SELECT lg.id::text AS "ledgerId", lg.name, lg.code, lg.group_id::text AS "groupId", lg.is_active AS "isActive",
             coalesce(sum(l.debit::numeric), 0)::numeric(18,2)::text AS debit,
             coalesce(sum(l.credit::numeric), 0)::numeric(18,2)::text AS credit,
             count(*)::int AS "lineCount"
        FROM app.voucher_lines l
        JOIN app.vouchers v ON v.company_id = l.company_id AND v.id = l.voucher_id
        JOIN app.ledgers lg ON lg.company_id = l.company_id AND lg.id = l.ledger_id
        JOIN app.account_groups g ON g.company_id = lg.company_id AND g.id = lg.group_id
       WHERE l.company_id = app.current_company_id() AND v.status = 'posted'
         AND v.voucher_date BETWEEN ${period.from}::date AND ${period.to}::date
         AND g.nature IN ('income', 'expense')
       GROUP BY lg.id, lg.name, lg.code, lg.group_id, lg.is_active`;
    return buildProfitLoss(period, groups, ledgers);
  });
}

/**
 * Balance Sheet as at a date: every POSTED voucher dated up to and including `asOn` (all financial years; opening
 * balances are ordinary posted journals). Assets, liabilities and capital as the group tree plus ONE line for the
 * cumulative profit or loss, because year-end closing is not built (Q-005); Assets = Liabilities and capital is
 * checked. A management view by class, not a statutory format; no stock. `asOn` is untrusted: anything that is not a
 * real date between 2000 and 2100 gives `null`.
 */
export async function getBalanceSheet(
  user: VerifiedUser,
  companyIdHint: string,
  input: { asOn: unknown },
): Promise<BalanceSheet | null> {
  const parsed = parsePeriod({ from: MIN_REPORT_DATE, to: input.asOn });
  if (!parsed) return null;
  const asOn = parsed.to;
  return inReports(user, companyIdHint, async ({ tx }) => {
    const groups = await tx.$queryRaw<TbGroup[]>`
      SELECT id::text AS id, parent_id::text AS "parentId", name, nature
        FROM app.account_groups WHERE company_id = app.current_company_id()
       ORDER BY lower(name), id`;
    const ledgers = await tx.$queryRaw<LedgerPostings[]>`
      SELECT lg.id::text AS "ledgerId", lg.name, lg.code, lg.group_id::text AS "groupId", lg.is_active AS "isActive",
             coalesce(sum(l.debit::numeric), 0)::numeric(18,2)::text AS debit,
             coalesce(sum(l.credit::numeric), 0)::numeric(18,2)::text AS credit,
             count(*)::int AS "lineCount"
        FROM app.voucher_lines l
        JOIN app.vouchers v ON v.company_id = l.company_id AND v.id = l.voucher_id
        JOIN app.ledgers lg ON lg.company_id = l.company_id AND lg.id = l.ledger_id
       WHERE l.company_id = app.current_company_id() AND v.status = 'posted' AND v.voucher_date <= ${asOn}::date
       GROUP BY lg.id, lg.name, lg.code, lg.group_id, lg.is_active`;
    const [first] = await tx.$queryRaw<{ firstPostingDate: string | null }[]>`
      SELECT min(v.voucher_date)::text AS "firstPostingDate"
        FROM app.vouchers v
       WHERE v.company_id = app.current_company_id() AND v.status = 'posted' AND v.voucher_date <= ${asOn}::date`;
    return buildBalanceSheet(asOn, groups, ledgers, first?.firstPostingDate ?? null);
  });
}
