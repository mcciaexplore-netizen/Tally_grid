"use client";

import { Button } from "@/components/ui/button";
import { controlClass, Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { amountProblem, isBlankLine, parseAmountInput, type LedgerChoice, type LineState } from "./entry-model";
import { LedgerPicker } from "./ledger-picker";

/** Column layout from the medium breakpoint up; below it every row is a small card with labelled fields. */
const ROW_COLUMNS = "md:grid-cols-[minmax(0,2.4fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.6fr)_5.5rem]";

/**
 * The lines of a voucher. Each row is a labelled group ("Line 1") of a ledger picker, a debit, a credit and an
 * optional line narration, plus a visible Remove button. Every field has a real <label> that includes the line number
 * ("Debit line 2"): on a wide screen the labels are hidden visually and a header row names the columns instead.
 * The keyboard behaviour (Enter along the row, a new row from the last cell) is handled by the form that owns this grid.
 */
export function LinesGrid({
  idPrefix,
  lines,
  ledgers,
  showErrors,
  canRemove,
  onChange,
  onRemove,
  onAdd,
  onPicked,
}: {
  idPrefix: string;
  lines: readonly LineState[];
  ledgers: readonly LedgerChoice[];
  /** After a failed save, rows with a problem are marked as invalid. */
  showErrors: boolean;
  canRemove: boolean;
  onChange: (key: string, patch: Partial<LineState>) => void;
  onRemove: (key: string) => void;
  onAdd: () => void;
  onPicked: (key: string) => void;
}) {
  return (
    <div className="space-y-3">
      <div
        aria-hidden="true"
        className={cn("text-muted-foreground hidden gap-3 text-xs font-medium md:grid", ROW_COLUMNS)}
      >
        <span>Ledger</span>
        <span className="text-right">Debit</span>
        <span className="text-right">Credit</span>
        <span>Narration (optional)</span>
        <span />
      </div>
      <ol className="space-y-3">
        {lines.map((line, index) => {
          const n = index + 1;
          const base = `${idPrefix}-${line.key}`;
          const debit = parseAmountInput(line.debit);
          const credit = parseAmountInput(line.credit);
          const filled = !isBlankLine(line);
          const ledgerBad = showErrors && filled && line.ledgerId === "";
          const noAmount = showErrors && filled && debit.kind === "empty" && credit.kind === "empty";
          return (
            <li
              key={line.key}
              role="group"
              aria-label={`Line ${n}`}
              className={cn(
                "bg-card grid grid-cols-2 gap-x-3 gap-y-2 rounded-lg border p-3 md:items-start md:gap-y-0 md:border-0 md:bg-transparent md:p-0 md:shadow-none",
                ROW_COLUMNS,
              )}
            >
              <div className="col-span-2 md:col-span-1">
                <label htmlFor={`${base}-ledger`} className="mb-1 block text-xs font-medium md:sr-only">
                  Ledger<span className="sr-only"> for line {n}</span>
                </label>
                <LedgerPicker
                  id={`${base}-ledger`}
                  options={ledgers}
                  value={line.ledgerId}
                  fallbackLabel={line.ledgerLabel}
                  invalid={ledgerBad}
                  dataLine={line.key}
                  onSelect={(ledgerId) => onChange(line.key, { ledgerId })}
                  onPicked={() => onPicked(line.key)}
                />
              </div>

              <AmountCell
                id={`${base}-debit`}
                label="Debit"
                line={n}
                cell="debit"
                lineKey={line.key}
                value={line.debit}
                invalid={debit.kind === "invalid" || noAmount}
                problem={debit.kind === "invalid" ? amountProblem(debit.reason) : null}
                onChange={(value) =>
                  onChange(line.key, { debit: value, ...(value.trim() !== "" ? { credit: "" } : {}) })
                }
                onNormalise={(value) => onChange(line.key, { debit: value })}
              />
              <AmountCell
                id={`${base}-credit`}
                label="Credit"
                line={n}
                cell="credit"
                lineKey={line.key}
                value={line.credit}
                invalid={credit.kind === "invalid" || noAmount}
                problem={credit.kind === "invalid" ? amountProblem(credit.reason) : null}
                onChange={(value) =>
                  onChange(line.key, { credit: value, ...(value.trim() !== "" ? { debit: "" } : {}) })
                }
                onNormalise={(value) => onChange(line.key, { credit: value })}
              />

              <div className="col-span-2 md:col-span-1">
                <label htmlFor={`${base}-note`} className="mb-1 block text-xs font-medium md:sr-only">
                  Narration<span className="sr-only"> for line {n}</span>
                  <span className="text-muted-foreground font-normal md:hidden"> (optional)</span>
                </label>
                <Input
                  id={`${base}-note`}
                  data-line={line.key}
                  data-cell="note"
                  value={line.narration}
                  maxLength={200}
                  autoComplete="off"
                  onChange={(event) => onChange(line.key, { narration: event.target.value })}
                />
              </div>

              <div className="col-span-2 flex justify-end md:col-span-1 md:justify-start md:pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={!canRemove}
                  aria-label={`Remove line ${n}`}
                  onClick={() => onRemove(line.key)}
                >
                  Remove
                </Button>
              </div>
            </li>
          );
        })}
      </ol>
      <Button type="button" variant="outline" size="sm" onClick={onAdd}>
        Add line
      </Button>
    </div>
  );
}

function AmountCell({
  id,
  label,
  line,
  cell,
  lineKey,
  value,
  invalid,
  problem,
  onChange,
  onNormalise,
}: {
  id: string;
  label: string;
  line: number;
  cell: "debit" | "credit";
  lineKey: string;
  value: string;
  invalid: boolean;
  problem: string | null;
  onChange: (value: string) => void;
  /** Called on leaving the cell with the amount in its canonical form ("1,500.5" becomes "1500.50"). */
  onNormalise: (value: string) => void;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-medium md:sr-only">
        {label}
        <span className="sr-only"> for line {line}</span>
      </label>
      <input
        id={id}
        data-line={lineKey}
        data-cell={cell}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        value={value}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={problem ? `${id}-problem` : undefined}
        className={cn(controlClass, "h-10 text-right tabular-nums")}
        onChange={(event) => onChange(event.target.value)}
        onBlur={(event) => {
          const parsed = parseAmountInput(event.target.value);
          if (parsed.kind === "ok" && parsed.text !== event.target.value) onNormalise(parsed.text);
        }}
      />
      {problem ? (
        <p id={`${id}-problem`} className="text-destructive mt-1 text-xs">
          {problem}
        </p>
      ) : null}
    </div>
  );
}
