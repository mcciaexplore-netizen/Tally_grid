import { describe, expect, it } from "vitest";
import { Money } from "@/lib/money";
import { buildTrialBalance, type TbGroup, type TbLedgerSums } from "./trial-balance";

const period = { from: "2026-04-01", to: "2027-03-31" };

const groups: TbGroup[] = [
  { id: "g-exp", parentId: null, name: "Indirect Expenses", nature: "expense" },
  { id: "g-ca", parentId: null, name: "Current Assets", nature: "asset" },
  { id: "g-bank", parentId: "g-ca", name: "Bank Accounts", nature: "asset" },
  { id: "g-cash", parentId: "g-ca", name: "Cash-in-hand", nature: "asset" },
  { id: "g-debt", parentId: "g-ca", name: "Sundry Debtors", nature: "asset" },
  { id: "g-cap", parentId: null, name: "Capital Account", nature: "liability" },
  { id: "g-sales", parentId: null, name: "Sales Accounts", nature: "income" },
  { id: "g-purch", parentId: null, name: "Purchase Accounts", nature: "expense" },
  { id: "g-empty", parentId: null, name: "Fixed Assets", nature: "asset" },
];

const sums = (
  ledgerId: string,
  name: string,
  groupId: string,
  debit: string,
  credit: string,
  opts: Partial<TbLedgerSums> = {},
): TbLedgerSums => ({
  ledgerId,
  name,
  code: null,
  groupId,
  isActive: true,
  opening: "0.00",
  debit,
  credit,
  lineCount: 1,
  ...opts,
});

/** The demo books of Sharma Traders (scripts/db/seed-books.mjs), worked out by hand. */
const demo: TbLedgerSums[] = [
  sums("l-bank", "HDFC Current A/c", "g-bank", "577000.00", "25000.00"),
  sums("l-cash", "Cash", "g-cash", "49700.00", "87720.50"),
  sums("l-mehta", "Mehta & Sons", "g-debt", "20000.00", "0.00"),
  sums("l-sales", "Sales", "g-sales", "0.00", "100500.00"),
  sums("l-purch", "Purchases", "g-purch", "38400.50", "0.00"),
  sums("l-rent", "Shop Rent", "g-exp", "25000.00", "0.00"),
  // The wrong 31,200 entry, its reversal and the corrected 3,120 are all posted: 34,320 Dr, 31,200 Cr, 3,120 net.
  sums("l-power", "Electricity", "g-exp", "34320.00", "31200.00"),
  sums("l-cap", "Owner's Capital", "g-cap", "0.00", "500000.00"),
];

describe("buildTrialBalance on the demo books", () => {
  const tb = buildTrialBalance(period, groups, demo);

  it("totals the Debit and Credit columns and they agree (744,420.50 each)", () => {
    expect(tb.totals.debit).toBe("744420.50");
    expect(tb.totals.credit).toBe("744420.50");
    expect(tb.agree).toBe(true);
  });

  it("closing balances: debit side and credit side agree (638,520.50 each)", () => {
    expect(tb.totals.closingDebit).toBe("638520.50");
    expect(tb.totals.closingCredit).toBe("638520.50");
    expect(tb.totals.openingDebit).toBe("0.00");
    expect(tb.totals.openingCredit).toBe("0.00");
  });

  it("closing balance per ledger is debit minus credit, signed (negative = credit)", () => {
    const closing = (id: string) => tb.rows.find((r) => r.kind === "ledger" && r.id === id)?.closing;
    expect(closing("l-bank")).toBe("552000.00");
    expect(closing("l-cash")).toBe("-38020.50");
    expect(closing("l-sales")).toBe("-100500.00");
    expect(closing("l-cap")).toBe("-500000.00");
    expect(closing("l-power")).toBe("3120.00"); // the reversed 31,200 nets to zero, only the corrected 3,120 is left
    expect(closing("l-mehta")).toBe("20000.00");
  });

  it("nests ledgers under groups in class order (assets, liabilities, income, expenses), with subtotals", () => {
    expect(tb.rows.map((r) => `${r.depth}:${r.kind}:${r.name}`)).toEqual([
      "0:group:Current Assets",
      "1:group:Bank Accounts",
      "2:ledger:HDFC Current A/c",
      "1:group:Cash-in-hand",
      "2:ledger:Cash",
      "1:group:Sundry Debtors",
      "2:ledger:Mehta & Sons",
      "0:group:Capital Account",
      "1:ledger:Owner's Capital",
      "0:group:Sales Accounts",
      "1:ledger:Sales",
      "0:group:Indirect Expenses",
      "1:ledger:Electricity",
      "1:ledger:Shop Rent",
      "0:group:Purchase Accounts",
      "1:ledger:Purchases",
    ]);
    const group = (name: string) => tb.rows.find((r) => r.kind === "group" && r.name === name)!;
    // Current Assets = Bank + Cash + Debtors
    expect(group("Current Assets").debit).toBe("646700.00");
    expect(group("Current Assets").credit).toBe("112720.50");
    expect(group("Current Assets").closing).toBe("533979.50");
    expect(group("Indirect Expenses").debit).toBe("59320.00");
    expect(group("Indirect Expenses").credit).toBe("31200.00");
    expect(group("Indirect Expenses").closing).toBe("28120.00");
    expect(group("Capital Account").closing).toBe("-500000.00");
  });

  it("leaves out a group with no ledger shown (Fixed Assets) and marks only top-level groups with their class", () => {
    expect(tb.rows.some((r) => r.name === "Fixed Assets")).toBe(false);
    expect(tb.rows.filter((r) => r.nature !== null).map((r) => `${r.name}=${r.nature}`)).toEqual([
      "Current Assets=asset",
      "Capital Account=liability",
      "Sales Accounts=income",
      "Indirect Expenses=expense",
      "Purchase Accounts=expense",
    ]);
  });

  it("carries the group path on ledger rows (for the CSV)", () => {
    const row = tb.rows.find((r) => r.kind === "ledger" && r.id === "l-bank")!;
    expect(row.groupPath).toBe("Current Assets / Bank Accounts");
    expect(tb.ledgerCount).toBe(8);
  });

  it("top-level group subtotals add up to the grand totals", () => {
    const top = tb.rows.filter((r) => r.kind === "group" && r.depth === 0);
    expect(Money.sum(top.map((r) => Money.parse(r.debit))).toString()).toBe(tb.totals.debit);
    expect(Money.sum(top.map((r) => Money.parse(r.credit))).toString()).toBe(tb.totals.credit);
  });
});

describe("buildTrialBalance edge cases", () => {
  it("is empty and agrees when nothing was posted", () => {
    const tb = buildTrialBalance(period, groups, []);
    expect(tb.rows).toEqual([]);
    expect(tb.ledgerCount).toBe(0);
    expect(tb.totals.debit).toBe("0.00");
    expect(tb.agree).toBe(true);
  });

  it("shows a ledger that only carries a balance from earlier postings, and hides one that nets to zero with no activity", () => {
    const tb = buildTrialBalance(period, groups, [
      sums("l-bank", "Bank", "g-bank", "0.00", "0.00", { opening: "1000.00", lineCount: 0 }),
      sums("l-cap", "Capital", "g-cap", "0.00", "0.00", { opening: "-1000.00", lineCount: 0 }),
      sums("l-cash", "Cash", "g-cash", "0.00", "0.00", { opening: "0.00", lineCount: 0 }),
    ]);
    expect(tb.rows.filter((r) => r.kind === "ledger").map((r) => r.name)).toEqual(["Bank", "Capital"]);
    expect(tb.totals.openingDebit).toBe("1000.00");
    expect(tb.totals.openingCredit).toBe("1000.00");
    expect(tb.totals.closingDebit).toBe("1000.00");
    expect(tb.totals.closingCredit).toBe("1000.00");
    expect(tb.agree).toBe(true);
  });

  it("closing = opening + debit - credit when a ledger has both", () => {
    const tb = buildTrialBalance(period, groups, [
      sums("l-bank", "Bank", "g-bank", "500.00", "200.00", { opening: "1000.00" }),
      sums("l-cap", "Capital", "g-cap", "200.00", "500.00", { opening: "-1000.00" }),
    ]);
    expect(tb.rows.find((r) => r.id === "l-bank")?.closing).toBe("1300.00");
    expect(tb.rows.find((r) => r.id === "l-cap")?.closing).toBe("-1300.00");
    expect(tb.agree).toBe(true);
  });

  it("reports DISAGREEMENT when the totals do not match (a corrupt database)", () => {
    const tb = buildTrialBalance(period, groups, [
      sums("l-bank", "Bank", "g-bank", "100.00", "0.00"),
      sums("l-cap", "Capital", "g-cap", "0.00", "99.99"),
    ]);
    expect(tb.totals.debit).toBe("100.00");
    expect(tb.totals.credit).toBe("99.99");
    expect(tb.agree).toBe(false);
  });

  it("still lists and counts a ledger whose group is unknown", () => {
    const tb = buildTrialBalance(period, groups, [
      sums("l-x", "Stray", "g-missing", "10.00", "0.00"),
      sums("l-y", "Mate", "g-cap", "0.00", "10.00"),
    ]);
    expect(tb.rows.some((r) => r.name === "Stray" && r.depth === 0)).toBe(true);
    expect(tb.totals.debit).toBe("10.00");
    expect(tb.agree).toBe(true);
  });

  it("is exact where floating point is not (0.1 + 0.2)", () => {
    const tb = buildTrialBalance(period, groups, [
      sums("l-a", "A", "g-bank", "0.10", "0.00"),
      sums("l-b", "B", "g-cash", "0.20", "0.00"),
      sums("l-c", "C", "g-cap", "0.00", "0.30"),
    ]);
    expect(tb.totals.debit).toBe("0.30");
    expect(tb.totals.credit).toBe("0.30");
    expect(tb.agree).toBe(true);
  });

  it("keeps the inactive flag of a ledger", () => {
    const tb = buildTrialBalance(period, groups, [
      sums("l-old", "Old bank", "g-bank", "5.00", "5.00", { isActive: false }),
    ]);
    expect(tb.rows.find((r) => r.id === "l-old")?.isActive).toBe(false);
  });

  it("does not loop on a corrupt group cycle", () => {
    const cyclic: TbGroup[] = [
      { id: "a", parentId: "b", name: "A", nature: "asset" },
      { id: "b", parentId: "a", name: "B", nature: "asset" },
    ];
    const tb = buildTrialBalance(period, cyclic, [sums("l-1", "One", "a", "1.00", "1.00")]);
    expect(tb.ledgerCount).toBe(1);
    expect(tb.rows.some((r) => r.id === "l-1")).toBe(true);
  });

  it("sorts names the way a person expects (case-insensitive, numbers by value)", () => {
    const tb = buildTrialBalance(period, groups, [
      sums("l-3", "Bank 10", "g-bank", "1.00", "0.00"),
      sums("l-1", "bank 2", "g-bank", "1.00", "0.00"),
      sums("l-2", "Bank 1", "g-bank", "1.00", "0.00"),
      sums("l-4", "Offset", "g-cap", "0.00", "3.00"),
    ]);
    expect(
      tb.rows.filter((r) => r.kind === "ledger" && r.groupPath.endsWith("Bank Accounts")).map((r) => r.name),
    ).toEqual(["Bank 1", "bank 2", "Bank 10"]);
  });
});
