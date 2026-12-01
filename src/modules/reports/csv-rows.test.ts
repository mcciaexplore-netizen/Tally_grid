import { describe, expect, it } from "vitest";
import { CSV_BOM, toCsv } from "@/lib/csv";
import { dayBookCsv, ledgerStatementCsv, trialBalanceCsv } from "./csv-rows";
import { buildDayBook, type DayBookRow } from "./day-book";
import { buildStatement } from "./ledger-statement";
import { buildTrialBalance } from "./trial-balance";

const period = { from: "2026-04-01", to: "2027-03-31" };
const body = (csv: string): string[] => csv.slice(CSV_BOM.length).split("\r\n").slice(0, -1);

const rows: DayBookRow[] = [
  {
    voucherId: "v1",
    voucherDate: "2026-04-12",
    voucherType: "payment",
    number: "=1+1",
    voucherNarration: '=HYPERLINK("http://x","y")',
    lineNo: 1,
    ledgerId: "l1",
    ledgerName: "-Electricity, main",
    debit: "3120.00",
    credit: "0.00",
    lineNarration: null,
  },
  {
    voucherId: "v1",
    voucherDate: "2026-04-12",
    voucherType: "payment",
    number: "=1+1",
    voucherNarration: '=HYPERLINK("http://x","y")',
    lineNo: 2,
    ledgerId: "l2",
    ledgerName: "@Cash",
    debit: "0.00",
    credit: "3120.00",
    lineNarration: "+1",
  },
];

describe("dayBookCsv", () => {
  const csv = toCsv(
    dayBookCsv(buildDayBook(period, rows, { voucherCount: 1, debit: "3120.00", credit: "3120.00" }, 1000)),
  );

  it("has a header, one row per line (with the voucher repeated) and a total row", () => {
    const lines = body(csv);
    expect(lines[0]).toBe("Date,Voucher type,Voucher number,Voucher narration,Ledger,Debit,Credit,Line narration");
    expect(lines).toHaveLength(4);
    expect(lines[3]).toBe("Total,,,,,3120.00,3120.00,");
  });

  it("guards every typed field against formulas but writes amounts as plain numbers", () => {
    const lines = body(csv);
    expect(lines[1]).toBe(`2026-04-12,Payment,'=1+1,"'=HYPERLINK(""http://x"",""y"")","'-Electricity, main",3120.00,,`);
    expect(lines[2]).toBe(`2026-04-12,Payment,'=1+1,"'=HYPERLINK(""http://x"",""y"")",'@Cash,,3120.00,'+1`);
  });
});

describe("ledgerStatementCsv", () => {
  const statement = buildStatement(
    { id: "l1", name: "Electricity", code: null, isActive: true, groupName: "Indirect Expenses" },
    period,
    [
      {
        voucherId: "v1",
        voucherDate: "2026-04-12",
        voucherType: "payment",
        number: "3",
        voucherNarration: "Bill",
        lineNarration: "April",
        debit: "31200.00",
        credit: "0.00",
        balance: "-100.00",
      },
    ],
    { opening: "-31300.00", debit: "31200.00", credit: "0.00", lineCount: 1 },
    2000,
  );
  const lines = body(toCsv(ledgerStatementCsv(statement)));

  it("starts with the opening row labelled as coming from earlier postings", () => {
    expect(lines[0]).toBe("Date,Voucher type,Voucher number,Narration,Debit,Credit,Balance,Dr/Cr");
    expect(lines[1]).toBe(
      `2026-04-01,,,Opening (from earlier postings; opening balances are not available yet),,,31300.00,Cr`,
    );
  });

  it("writes lines with the absolute running balance and its side, then period totals and the closing balance", () => {
    expect(lines[2]).toBe("2026-04-12,Payment,3,Bill | April,31200.00,,100.00,Cr");
    expect(lines[3]).toBe(",,,Period total,31200.00,0.00,,");
    expect(lines[4]).toBe("2027-03-31,,,Closing balance,,,100.00,Cr");
  });
});

describe("trialBalanceCsv", () => {
  const tb = buildTrialBalance(
    period,
    [
      { id: "g1", parentId: null, name: "Current Assets", nature: "asset" },
      { id: "g2", parentId: "g1", name: "Bank, main", nature: "asset" },
      { id: "g3", parentId: null, name: "Capital Account", nature: "liability" },
    ],
    [
      {
        ledgerId: "l1",
        name: "HDFC",
        code: null,
        groupId: "g2",
        isActive: true,
        opening: "0.00",
        debit: "500.00",
        credit: "0.00",
        lineCount: 1,
      },
      {
        ledgerId: "l2",
        name: "=Owner",
        code: null,
        groupId: "g3",
        isActive: true,
        opening: "0.00",
        debit: "0.00",
        credit: "500.00",
        lineCount: 1,
      },
    ],
  );
  const lines = body(toCsv(trialBalanceCsv(tb)));

  it("lists ledger rows only (no group subtotals) with the group path", () => {
    expect(lines[0]).toBe("Group,Ledger,Opening,Opening Dr/Cr,Debit,Credit,Closing,Closing Dr/Cr");
    expect(lines[1]).toBe(`"Current Assets / Bank, main",HDFC,0.00,,500.00,0.00,500.00,Dr`);
    expect(lines[2]).toBe(`Capital Account,'=Owner,0.00,,0.00,500.00,500.00,Cr`);
  });

  it("ends with the agreeing totals", () => {
    expect(lines[3]).toBe("Total,,,,500.00,500.00,,");
    expect(lines[4]).toBe("Debit-side balances,,0.00,Dr,,,500.00,Dr");
    expect(lines[5]).toBe("Credit-side balances,,0.00,Cr,,,500.00,Cr");
  });
});
