/**
 * Trial Balance: for a period, every ledger that has activity (or a balance carried in from earlier postings), nested
 * under the account-group tree with a subtotal per group, and grand totals that MUST agree. Pure: it takes the per-ledger
 * sums PostgreSQL computed (`numeric(18,2)::text`) and does ALL arithmetic with `Money` (INV-07).
 *
 * Without opening balances and without stock (Q-017, not decided yet): the "Opening" column is only the net of earlier
 * POSTED vouchers, never an entered balance. The group tree is the provisional chart (CA-05).
 *
 * Sign convention for the Opening and Closing columns: positive = debit (Dr), negative = credit (Cr).
 */
import { Money } from "@/lib/money";
import type { Period } from "./period";

export type TbNature = "asset" | "liability" | "income" | "expense";
const NATURE_ORDER: readonly string[] = ["asset", "liability", "income", "expense"];

export interface TbGroup {
  id: string;
  parentId: string | null;
  name: string;
  nature: string;
}

/** One ledger's sums, as selected. `opening` is signed; `debit` and `credit` are the period's totals. */
export interface TbLedgerSums {
  ledgerId: string;
  name: string;
  code: string | null;
  groupId: string;
  isActive: boolean;
  opening: string;
  debit: string;
  credit: string;
  /** Posted lines of this ledger inside the period. */
  lineCount: number;
}

export interface TrialBalanceRow {
  kind: "group" | "ledger";
  id: string;
  /** Indentation level, 0 = top. */
  depth: number;
  name: string;
  code: string | null;
  /** The class of a top-level group (shown as a hint); `null` for every other row. */
  nature: string | null;
  isActive: boolean;
  /** For a ledger: the path of its group ("Current Assets / Bank Accounts"); for a group: its own path. */
  groupPath: string;
  /** Signed. */
  opening: string;
  debit: string;
  credit: string;
  /** Signed. */
  closing: string;
}

export interface TrialBalanceTotals {
  debit: string;
  credit: string;
  openingDebit: string;
  openingCredit: string;
  closingDebit: string;
  closingCredit: string;
}

export interface TrialBalance {
  period: Period;
  rows: TrialBalanceRow[];
  ledgerCount: number;
  totals: TrialBalanceTotals;
  /** Debit total = credit total, and the debit and credit sides of the opening and closing balances agree. */
  agree: boolean;
}

const byName = (a: { name: string }, b: { name: string }): number =>
  a.name.localeCompare(b.name, "en", { sensitivity: "base", numeric: true });

interface Sums {
  opening: Money;
  debit: Money;
  credit: Money;
}

const closingOf = (s: Sums): Money => s.opening.add(s.debit).sub(s.credit);

interface Node {
  group: TbGroup;
  children: Node[];
  ledgers: TbLedgerSums[];
  /** Subtotal of everything below, including sub-groups. Set by `summarise`. */
  sums: Sums;
  hasLedgers: boolean;
}

function sumsOf(ledger: TbLedgerSums): Sums {
  return { opening: Money.parse(ledger.opening), debit: Money.parse(ledger.debit), credit: Money.parse(ledger.credit) };
}

function addSums(list: readonly Sums[]): Sums {
  return {
    opening: Money.sum(list.map((s) => s.opening)),
    debit: Money.sum(list.map((s) => s.debit)),
    credit: Money.sum(list.map((s) => s.credit)),
  };
}

/** "Current Assets / Bank Accounts" for every group id; a depth cap keeps a corrupt cycle from looping forever. */
function pathsOf(groups: readonly TbGroup[]): Map<string, string> {
  const byId = new Map(groups.map((g) => [g.id, g]));
  const paths = new Map<string, string>();
  for (const group of groups) {
    const names: string[] = [];
    const seen = new Set<string>();
    let cursor: TbGroup | undefined = group;
    while (cursor && !seen.has(cursor.id) && names.length < 12) {
      seen.add(cursor.id);
      names.unshift(cursor.name);
      cursor = cursor.parentId ? byId.get(cursor.parentId) : undefined;
    }
    paths.set(group.id, names.join(" / "));
  }
  return paths;
}

/** Posted lines in the period, or a balance from earlier postings, make a ledger part of the Trial Balance. */
function isShown(ledger: TbLedgerSums): boolean {
  return ledger.lineCount > 0 || !Money.parse(ledger.opening).isZero();
}

export function buildTrialBalance(
  period: Period,
  groups: readonly TbGroup[],
  ledgerSums: readonly TbLedgerSums[],
): TrialBalance {
  const shown = ledgerSums.filter(isShown);
  const paths = pathsOf(groups);

  const nodes = new Map<string, Node>();
  for (const group of groups) {
    nodes.set(group.id, {
      group,
      children: [],
      ledgers: [],
      sums: { opening: Money.ZERO, debit: Money.ZERO, credit: Money.ZERO },
      hasLedgers: false,
    });
  }
  const roots: Node[] = [];
  for (const node of nodes.values()) {
    const parent = node.group.parentId ? nodes.get(node.group.parentId) : undefined;
    if (parent && parent !== node) parent.children.push(node);
    else roots.push(node);
  }
  for (const ledger of shown) nodes.get(ledger.groupId)?.ledgers.push(ledger);

  roots.sort(
    (a, b) => NATURE_ORDER.indexOf(a.group.nature) - NATURE_ORDER.indexOf(b.group.nature) || byName(a.group, b.group),
  );
  const sortDeep = (list: Node[]): void => {
    for (const node of list) {
      node.children.sort((a, b) => byName(a.group, b.group));
      node.ledgers.sort(byName);
      sortDeep(node.children);
    }
  };
  sortDeep(roots);

  // Subtotals bottom-up; a group with no shown ledger anywhere below it is left out.
  const visited = new Set<string>();
  const summarise = (node: Node): void => {
    visited.add(node.group.id);
    for (const child of node.children) if (!visited.has(child.group.id)) summarise(child);
    node.hasLedgers = node.ledgers.length > 0 || node.children.some((c) => c.hasLedgers);
    node.sums = addSums([...node.ledgers.map(sumsOf), ...node.children.filter((c) => c.hasLedgers).map((c) => c.sums)]);
  };
  for (const root of roots) summarise(root);

  const rows: TrialBalanceRow[] = [];
  const placed = new Set<string>();
  const ledgerRow = (ledger: TbLedgerSums, depth: number, groupPath: string): TrialBalanceRow => {
    const s = sumsOf(ledger);
    placed.add(ledger.ledgerId);
    return {
      kind: "ledger",
      id: ledger.ledgerId,
      depth,
      name: ledger.name,
      code: ledger.code,
      nature: null,
      isActive: ledger.isActive,
      groupPath,
      opening: s.opening.toString(),
      debit: s.debit.toString(),
      credit: s.credit.toString(),
      closing: closingOf(s).toString(),
    };
  };
  const emitted = new Set<string>();
  const emit = (node: Node, depth: number): void => {
    if (!node.hasLedgers || emitted.has(node.group.id)) return;
    emitted.add(node.group.id);
    const path = paths.get(node.group.id) ?? node.group.name;
    rows.push({
      kind: "group",
      id: node.group.id,
      depth,
      name: node.group.name,
      code: null,
      nature: depth === 0 ? node.group.nature : null,
      isActive: true,
      groupPath: path,
      opening: node.sums.opening.toString(),
      debit: node.sums.debit.toString(),
      credit: node.sums.credit.toString(),
      closing: closingOf(node.sums).toString(),
    });
    for (const ledger of node.ledgers) rows.push(ledgerRow(ledger, depth + 1, path));
    for (const child of node.children) emit(child, depth + 1);
  };
  for (const root of roots) emit(root, 0);

  // A ledger whose group could not be placed in the tree (cannot happen under the database's keys) is still listed
  // and still counted: the grand totals below come from the ledgers, never from the tree.
  for (const ledger of shown) if (!placed.has(ledger.ledgerId)) rows.push(ledgerRow(ledger, 0, ""));

  const all = shown.map(sumsOf);
  const closings = all.map(closingOf);
  const side = (values: readonly Money[], wantNegative: boolean): Money =>
    Money.sum(values.filter((v) => (wantNegative ? v.isNegative() : v.isPositive())).map((v) => v.abs()));
  const debit = Money.sum(all.map((s) => s.debit));
  const credit = Money.sum(all.map((s) => s.credit));
  const openings = all.map((s) => s.opening);
  const totals: TrialBalanceTotals = {
    debit: debit.toString(),
    credit: credit.toString(),
    openingDebit: side(openings, false).toString(),
    openingCredit: side(openings, true).toString(),
    closingDebit: side(closings, false).toString(),
    closingCredit: side(closings, true).toString(),
  };
  const agree =
    debit.eq(credit) &&
    Money.parse(totals.openingDebit).eq(Money.parse(totals.openingCredit)) &&
    Money.parse(totals.closingDebit).eq(Money.parse(totals.closingCredit));

  return { period, rows, ledgerCount: shown.length, totals, agree };
}
