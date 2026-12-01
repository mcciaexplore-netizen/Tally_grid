import { describe, expect, it } from "vitest";
import {
  computeTotals,
  emptyLine,
  exampleNumber,
  lineFromSaved,
  padRows,
  parseAmountInput,
  prepareLines,
  searchLedgers,
  yearHint,
  type LedgerChoice,
  type LineState,
  type YearChoice,
} from "./entry-model";

const A = "3f2b8a52-0c5e-4c8a-9d3e-6a1f4b7c9e10";
const B = "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d";

function line(over: Partial<LineState> = {}): LineState {
  return { ...emptyLine("line-0"), ...over };
}

describe("parseAmountInput", () => {
  it("understands plain, grouped and loosely typed amounts and returns the canonical string", () => {
    const cases: [string, string][] = [
      ["1500", "1500.00"],
      ["1500.5", "1500.50"],
      [" 1500.50 ", "1500.50"],
      ["1,500", "1500.00"],
      ["1,50,000.5", "150000.50"],
      ["12,34,567.89", "1234567.89"],
      ["1,234,567", "1234567.00"],
      ["007", "7.00"],
      ["0.5", "0.50"],
      [".5", "0.50"],
      ["5.", "5.00"],
      ["0.01", "0.01"],
      ["9999999999999999.99", "9999999999999999.99"],
    ];
    for (const [typed, canonical] of cases) {
      const parsed = parseAmountInput(typed);
      expect(parsed.kind === "ok" ? parsed.text : parsed).toBe(canonical);
    }
  });

  it("treats blank text as empty", () => {
    for (const typed of ["", "   "]) expect(parseAmountInput(typed)).toEqual({ kind: "empty" });
  });

  it("never rounds: more than two decimals is refused", () => {
    for (const typed of ["1.005", "10.999", "0.001", "1.500"]) {
      expect(parseAmountInput(typed)).toEqual({ kind: "invalid", reason: "decimals" });
    }
  });

  it("refuses zero, negative numbers, exponents, symbols and mis-grouped commas", () => {
    expect(parseAmountInput("0")).toEqual({ kind: "invalid", reason: "zero" });
    expect(parseAmountInput("0.00")).toEqual({ kind: "invalid", reason: "zero" });
    for (const typed of [
      "-5",
      "+5",
      "1e3",
      "₹100",
      "abc",
      "1,5",
      "12,34",
      "1,,500",
      ",500",
      "1 500",
      ".",
      "1.2.3",
      "0x10",
      "१२३",
    ]) {
      expect(parseAmountInput(typed)).toMatchObject({ kind: "invalid", reason: "format" });
    }
    expect(parseAmountInput("99999999999999999")).toEqual({ kind: "invalid", reason: "range" });
  });
});

describe("computeTotals", () => {
  it("sums each side exactly and reports balance (0.1 + 0.2 is exactly 0.30)", () => {
    const totals = computeTotals([line({ debit: "0.1" }), line({ debit: "0.2" }), line({ credit: "0.30" })]);
    expect(totals.debit.toString()).toBe("0.30");
    expect(totals.credit.toString()).toBe("0.30");
    expect(totals.difference.toString()).toBe("0.00");
    expect(totals.higher).toBe("none");
    expect(totals.balanced).toBe(true);
    expect(totals.filledLines).toBe(3);
  });

  it("stays exact for amounts a floating point number cannot hold", () => {
    const totals = computeTotals([line({ debit: "9007199254740993.01" }), line({ credit: "9007199254740993.01" })]);
    expect(totals.balanced).toBe(true);
    expect(totals.debit.toString()).toBe("9007199254740993.01");
  });

  it("says which side is higher and by how much", () => {
    const more = computeTotals([line({ debit: "1500" }), line({ credit: "1000" })]);
    expect(more.balanced).toBe(false);
    expect(more.higher).toBe("debit");
    expect(more.difference.toString()).toBe("500.00");
    const less = computeTotals([line({ debit: "100" }), line({ credit: "100.01" })]);
    expect(less.higher).toBe("credit");
    expect(less.difference.toString()).toBe("0.01");
  });

  it("needs two lines with amounts and no unreadable amount before it is balanced", () => {
    expect(computeTotals([]).balanced).toBe(false);
    expect(computeTotals([line(), line()]).balanced).toBe(false);
    expect(computeTotals([line({ debit: "5" }), line({ credit: "5" }), line({ debit: "abc" })])).toMatchObject({
      balanced: false,
      invalidRows: [3],
    });
    expect(computeTotals([line({ debit: "5", credit: "5" }), line({ credit: "5" })])).toMatchObject({
      balanced: false,
      invalidRows: [1],
    });
  });

  it("is not fooled by a single line or by zero", () => {
    expect(computeTotals([line({ debit: "5" }), line({ credit: "0" })]).balanced).toBe(false);
    expect(computeTotals([line({ debit: "5" })]).balanced).toBe(false);
  });
});

describe("prepareLines", () => {
  it("drops empty rows and turns the rest into one side and one canonical amount", () => {
    const { lines, problems } = prepareLines([
      line({ key: "a", ledgerId: A, debit: "1,500.5" }),
      line({ key: "b" }),
      line({ key: "c", ledgerId: B, credit: "1500.50", narration: "  cash  " }),
    ]);
    expect(problems).toEqual([]);
    expect(lines).toEqual([
      { ledgerId: A, side: "debit", amount: "1500.50", narration: "" },
      { ledgerId: B, side: "credit", amount: "1500.50", narration: "cash" },
    ]);
  });

  it("names every problem by the row the person sees", () => {
    const { lines, problems } = prepareLines([
      line({ key: "a", debit: "10" }), // no ledger
      line({ key: "b" }), // blank: ignored
      line({ key: "c", ledgerId: A }), // no amount
      line({ key: "d", ledgerId: A, debit: "1", credit: "1" }), // both
      line({ key: "e", ledgerId: A, debit: "1.234" }), // too many decimals
      line({ key: "f", ledgerId: B, credit: "x" }), // not a number
    ]);
    expect(lines).toEqual([]);
    expect(problems.map((p) => p.row)).toEqual([1, 3, 4, 5, 6]);
    expect(problems[0]?.message).toMatch(/^Line 1: choose a ledger/);
    expect(problems[1]?.message).toMatch(/^Line 3: enter a debit or a credit/);
    expect(problems[2]?.message).toMatch(/^Line 4: enter either a debit or a credit, not both/);
    expect(problems[3]?.message).toMatch(/^Line 5 debit: Use at most two decimals/);
    expect(problems[4]?.message).toMatch(/^Line 6 credit: Enter an amount such as/);
  });

  it("allows a row that only has a narration to be reported (it has no ledger or amount)", () => {
    const { problems } = prepareLines([line({ narration: "just a note" })]);
    expect(problems.map((p) => p.row)).toEqual([1, 1]);
  });
});

describe("padRows and lineFromSaved", () => {
  it("starts with at least two rows and keeps the keys unique", () => {
    expect(padRows([]).map((l) => l.key)).toEqual(["line-0", "line-1"]);
    expect(padRows([line({ key: "line-0" })]).map((l) => l.key)).toEqual(["line-0", "line-1"]);
    expect(padRows([line({ key: "x" }), line({ key: "y" }), line({ key: "z" })])).toHaveLength(3);
  });

  it("restores a saved line on the side it was saved on", () => {
    expect(
      lineFromSaved("line-0", {
        ledgerId: A,
        ledgerName: "Cash",
        side: "credit",
        debit: "0.00",
        credit: "10.00",
        narration: null,
      }),
    ).toEqual({ key: "line-0", ledgerId: A, ledgerLabel: "Cash", debit: "", credit: "10.00", narration: "" });
  });
});

describe("searchLedgers", () => {
  const ledgers: LedgerChoice[] = [
    { id: "1", name: "Cash", code: "CASH", path: "Current Assets / Cash-in-hand" },
    { id: "2", name: "HDFC Current A/c", code: "BANK-01", path: "Current Assets / Bank Accounts" },
    { id: "3", name: "Shop Rent", code: null, path: "Indirect Expenses" },
    { id: "4", name: "Bank Charges", code: null, path: "Indirect Expenses" },
  ];

  it("lists everything for an empty query, capped", () => {
    expect(searchLedgers(ledgers, "")).toHaveLength(4);
    expect(searchLedgers(ledgers, "  ")).toHaveLength(4);
    expect(searchLedgers(ledgers, "", 2)).toHaveLength(2);
  });

  it("matches words in the name, code or group path, in any case", () => {
    expect(searchLedgers(ledgers, "shop").map((l) => l.id)).toEqual(["3"]);
    expect(searchLedgers(ledgers, "rent").map((l) => l.id)).toEqual(["3", "2", "1"]); // "Shop Rent" first; "Current" contains it too
    expect(searchLedgers(ledgers, "BANK-01").map((l) => l.id)).toEqual(["2"]);
    expect(searchLedgers(ledgers, "indirect").map((l) => l.id)).toEqual(["3", "4"]);
    expect(searchLedgers(ledgers, "current bank").map((l) => l.id)).toEqual(["2"]);
    expect(searchLedgers(ledgers, "zzz")).toEqual([]);
  });

  it("puts names that start with the query first, then names with a word that starts with it, then the rest", () => {
    expect(searchLedgers(ledgers, "bank").map((l) => l.id)).toEqual(["4", "2"]);
    expect(searchLedgers(ledgers, "c").map((l) => l.id)).toEqual(["1", "2", "4", "3"]);
  });
});

describe("yearHint", () => {
  const years: YearChoice[] = [
    { id: "y1", label: "2026-27", startDate: "2026-04-01", endDate: "2027-03-31", status: "open" },
    { id: "y0", label: "2025-26", startDate: "2025-04-01", endDate: "2026-03-31", status: "locked" },
  ];

  it("finds the year a date falls in, including its first and last day", () => {
    expect(yearHint("2026-04-01", years)).toEqual({ kind: "open", label: "2026-27" });
    expect(yearHint("2027-03-31", years)).toEqual({ kind: "open", label: "2026-27" });
    expect(yearHint("2026-03-31", years)).toEqual({ kind: "locked", label: "2025-26" });
  });

  it("says when no year covers the date and ignores a half-typed one", () => {
    expect(yearHint("2024-01-01", years)).toEqual({ kind: "missing" });
    expect(yearHint("2027-04-01", years)).toEqual({ kind: "missing" });
    expect(yearHint("2026-0", years)).toEqual({ kind: "none" });
    expect(yearHint("", years)).toEqual({ kind: "none" });
  });
});

describe("exampleNumber", () => {
  it("shows the first number: the prefix, then the counter padded to the minimum digits", () => {
    expect(exampleNumber("", "1")).toBe("1");
    expect(exampleNumber("PAY/", "4")).toBe("PAY/0001");
    expect(exampleNumber(" RCT- ", "3")).toBe("RCT-001");
    expect(exampleNumber("J", "10")).toBe("J0000000001");
  });

  it("is null for settings the database would refuse", () => {
    for (const [prefix, digits] of [
      ["A B", "3"],
      ["ABCDEFGHIJK", "3"],
      ["PAY", "0"],
      ["PAY", "11"],
      ["PAY", ""],
      ["PAY", "x"],
      ["PAY", "2.5"],
    ] as const) {
      expect(exampleNumber(prefix, digits)).toBeNull();
    }
  });
});
