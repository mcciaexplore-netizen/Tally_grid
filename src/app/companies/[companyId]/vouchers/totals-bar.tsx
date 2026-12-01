"use client";

import { Badge } from "@/components/ui/badge";
import { formatInr } from "@/lib/money";
import type { Totals } from "./entry-model";

/**
 * The live totals under the grid: Debit total, Credit total and Difference, exact (Money, never a JavaScript number),
 * with a Balanced / Not balanced indicator that is words and a symbol, not colour alone. The indicator is a polite
 * live region: its words change only when the state flips (they never contain the amounts, which change with every
 * keystroke), so it does not chatter while someone types.
 */
export function TotalsBar({ totals }: { totals: Totals }) {
  const empty = totals.filledLines === 0 && totals.invalidRows.length === 0;
  const state = totals.balanced ? "balanced" : empty ? "empty" : "unbalanced";
  const explanation =
    totals.invalidRows.length > 0
      ? `Fix the amount${totals.invalidRows.length === 1 ? "" : "s"} on line${totals.invalidRows.length === 1 ? "" : "s"} ${totals.invalidRows.join(", ")}.`
      : totals.higher === "debit"
        ? "Debits are higher than credits."
        : totals.higher === "credit"
          ? "Credits are higher than debits."
          : totals.filledLines < 2
            ? "A voucher needs at least two lines."
            : "";
  return (
    <div role="group" aria-label="Voucher totals" className="bg-muted/40 space-y-3 rounded-lg border p-4">
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <dt className="text-muted-foreground text-xs font-medium">Debit total</dt>
          <dd className="text-base font-semibold tabular-nums" data-testid="debit-total">
            {formatInr(totals.debit, { symbol: true })}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs font-medium">Credit total</dt>
          <dd className="text-base font-semibold tabular-nums" data-testid="credit-total">
            {formatInr(totals.credit, { symbol: true })}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs font-medium">Difference</dt>
          <dd className="text-base font-semibold tabular-nums" data-testid="difference">
            {formatInr(totals.difference, { symbol: true })}
          </dd>
        </div>
      </dl>
      <p role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        {state === "balanced" ? (
          <Badge variant="success">
            <CheckIcon /> Balanced
          </Badge>
        ) : state === "empty" ? (
          <Badge variant="neutral">Nothing entered yet</Badge>
        ) : (
          <Badge variant="warning">
            <WarnIcon /> Not balanced
          </Badge>
        )}
        {explanation ? <span className="text-muted-foreground">{explanation}</span> : null}
      </p>
    </div>
  );
}

/** Small marks beside the words (the words carry the meaning; the marks are decoration and are hidden from readers). */
function CheckIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="size-3" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="m3 8.5 3.2 3L13 4.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function WarnIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="size-3" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M8 3v6.5M8 12.6v.1" strokeLinecap="round" />
    </svg>
  );
}
