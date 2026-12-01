"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, useTransition, type FormEvent, type KeyboardEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FormMessages } from "../../_components/form-ui";
import { discardVoucherAction, saveVoucherAction } from "./actions";
import {
  computeTotals,
  emptyLine,
  INITIAL_VOUCHER_STATE,
  isBlankLine,
  MAX_ROWS,
  MIN_ROWS,
  padRows,
  prepareLines,
  yearHint,
  type LedgerChoice,
  type LineProblem,
  type LineState,
  type VoucherActionState,
  type YearChoice,
} from "./entry-model";
import { LinesGrid } from "./lines-grid";
import { TotalsBar } from "./totals-bar";

/**
 * The voucher entry form: date, narration, the lines grid, live totals and the buttons. It creates a draft or edits an
 * existing one; a POSTED voucher never reaches this component (it has no edit control: it can only be reversed).
 *
 * Keyboard: Tab goes along the row; Enter moves on (ledger -> amount -> next row, a new row from the last one);
 * Ctrl+Enter (Cmd+Enter) saves the draft. Enter never submits the form by accident.
 *
 * The company is bound by the page (a selection hint re-verified by the database, TIR-003); `voucherId` is the
 * TARGET draft being edited (TIR-004). A repeated submission cannot create two drafts: each form instance sends the
 * same idempotency key, which the database de-duplicates.
 */
export interface VoucherFormProps {
  companyId: string;
  /** The draft being edited, or null for a new voucher. */
  voucherId: string | null;
  type: string;
  typeLabel: string;
  guidance: { summary: string; points: readonly string[]; note: string };
  initial: { date: string; narration: string; lines: LineState[] };
  ledgers: LedgerChoice[];
  years: YearChoice[];
  canPost: boolean;
}

type Cell = "ledger" | "debit" | "credit" | "note";

export function VoucherForm({
  companyId,
  voucherId,
  type,
  typeLabel,
  guidance,
  initial,
  ledgers,
  years,
  canPost,
}: VoucherFormProps) {
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const saveRef = useRef<HTMLButtonElement>(null);
  const [date, setDate] = useState(initial.date);
  const [narration, setNarration] = useState(initial.narration);
  const [lines, setLines] = useState<LineState[]>(() => padRows(initial.lines));
  const nextKey = useRef(Math.max(initial.lines.length, MIN_ROWS));
  const idempotencyKey = useRef<string | null>(null);
  const pendingFocus = useRef<{ key: string; cell: Cell } | null>(null);
  const [state, setState] = useState<VoucherActionState>(INITIAL_VOUCHER_STATE);
  const [problems, setProblems] = useState<LineProblem[]>([]);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const [pending, startTransition] = useTransition();

  const totals = computeTotals(lines);
  const hint = yearHint(date, years);

  // Move the focus once the row it belongs to has been rendered (a new row, or the row left after a removal).
  useEffect(() => {
    const target = pendingFocus.current;
    if (!target) return;
    pendingFocus.current = null;
    focusCell(target.key, target.cell);
  });

  function focusCell(key: string, cell: Cell) {
    formRef.current?.querySelector<HTMLElement>(`[data-line="${key}"][data-cell="${cell}"]`)?.focus();
  }

  /** Any edit makes the last result (a confirmation or a refusal about the previous attempt) out of date. */
  function touch() {
    if (state.message || state.error) setState(INITIAL_VOUCHER_STATE);
  }

  function updateLine(key: string, patch: Partial<LineState>) {
    touch();
    setLines((current) => current.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  }

  function addRow(): string | null {
    if (lines.length >= MAX_ROWS) return null;
    const key = `line-${nextKey.current}`;
    nextKey.current += 1;
    setLines((current) => [...current, emptyLine(key)]);
    return key;
  }

  function removeRow(key: string) {
    if (lines.length <= MIN_ROWS) return;
    touch();
    const at = lines.findIndex((l) => l.key === key);
    const neighbour = lines[at > 0 ? at - 1 : at + 1];
    if (neighbour) pendingFocus.current = { key: neighbour.key, cell: "ledger" };
    setLines((current) => current.filter((l) => l.key !== key));
  }

  /** Focus the ledger of the row after `key`; from the last row, add a row (unless the last row is still empty). */
  function goToNextRow(key: string) {
    const at = lines.findIndex((l) => l.key === key);
    const next = lines[at + 1];
    if (next) return focusCell(next.key, "ledger");
    const current = lines[at];
    if (current && isBlankLine(current)) return saveRef.current?.focus();
    const created = addRow();
    if (created) pendingFocus.current = { key: created, cell: "ledger" };
  }

  /** Enter inside a text field: go to the next sensible cell instead of submitting the form. */
  function advance(target: HTMLInputElement) {
    const cell = target.dataset.cell;
    const key = target.dataset.line;
    if (cell === "date") return formRef.current?.querySelector<HTMLElement>('[data-cell="narration"]')?.focus();
    if (cell === "narration") return focusCell(lines[0]?.key ?? "", "ledger");
    if (!key) return;
    if (cell === "ledger") return focusCell(key, "debit");
    // An amount ends the row: a debit with a value skips the credit cell (a line has only one side).
    if (cell === "debit" && target.value.trim() === "") return focusCell(key, "credit");
    return goToNextRow(key);
  }

  function onKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key !== "Enter" || event.defaultPrevented || event.nativeEvent.isComposing) return;
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault();
      if (!pending && saveRef.current) formRef.current?.requestSubmit(saveRef.current);
      return;
    }
    // Buttons keep their own Enter behaviour; only text fields are redirected.
    if (event.target instanceof HTMLInputElement) {
      event.preventDefault();
      advance(event.target);
    }
  }

  function send(intent: "save" | "post") {
    if (pending) return;
    const prepared = prepareLines(lines);
    if (prepared.problems.length > 0) {
      setProblems(prepared.problems);
      setState(INITIAL_VOUCHER_STATE);
      return;
    }
    setProblems([]);
    // One key per form instance: a double click (or a retry after a refusal) cannot create two drafts.
    idempotencyKey.current ??= globalThis.crypto.randomUUID();
    startTransition(async () => {
      const result = await saveVoucherAction(companyId, intent, {
        id: voucherId,
        type,
        date,
        narration,
        lines: prepared.lines,
        idempotencyKey: voucherId ? null : idempotencyKey.current,
      });
      setState(result);
    });
  }

  function discard() {
    if (pending || !voucherId) return;
    startTransition(async () => {
      setState(await discardVoucherAction(companyId, voucherId));
      setConfirmingDiscard(false);
    });
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    send(submitter?.value === "post" ? "post" : "save");
  }

  const dateId = `${uid}-date`;
  const narrationId = `${uid}-narration`;

  return (
    <form ref={formRef} onSubmit={onSubmit} onKeyDown={onKeyDown} noValidate className="space-y-6">
      <section aria-labelledby={`${uid}-help`} className="bg-muted/40 space-y-1.5 rounded-lg border p-4 text-sm">
        <h2 id={`${uid}-help`} className="font-semibold">
          How to fill in a {typeLabel.toLowerCase()} voucher
        </h2>
        <p>{guidance.summary}</p>
        <ul className="list-disc space-y-0.5 pl-5">
          {guidance.points.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
        <p className="text-muted-foreground text-xs">{guidance.note}</p>
      </section>

      <div className="grid gap-4 sm:grid-cols-[14rem_minmax(0,1fr)]">
        <Field id={dateId} label="Date">
          <Input
            id={dateId}
            data-cell="date"
            type="date"
            required
            value={date}
            min="1900-01-01"
            max="2100-12-31"
            aria-describedby={`${dateId}-year`}
            onChange={(event) => {
              touch();
              setDate(event.target.value);
            }}
          />
          <p id={`${dateId}-year`} className="text-muted-foreground text-xs">
            <YearNote hint={hint} companyId={companyId} />
          </p>
        </Field>
        <Field id={narrationId} label="Narration (optional)">
          <Input
            id={narrationId}
            data-cell="narration"
            value={narration}
            maxLength={500}
            autoComplete="off"
            onChange={(event) => {
              touch();
              setNarration(event.target.value);
            }}
          />
        </Field>
      </div>

      <section aria-labelledby={`${uid}-lines`} className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id={`${uid}-lines`} className="text-base font-semibold">
            Lines
          </h2>
          <p className="text-muted-foreground text-xs">
            A line has either a debit or a credit: typing in one clears the other. Enter moves along the row and adds a
            new row from the last one; Ctrl+Enter saves the draft.
          </p>
        </div>
        <LinesGrid
          idPrefix={uid}
          lines={lines}
          ledgers={ledgers}
          showErrors={problems.length > 0}
          canRemove={lines.length > MIN_ROWS && !pending}
          onChange={updateLine}
          onRemove={removeRow}
          onAdd={() => {
            touch();
            const created = addRow();
            if (created) pendingFocus.current = { key: created, cell: "ledger" };
          }}
          onPicked={(key) => focusCell(key, "debit")}
        />
        <TotalsBar totals={totals} />
      </section>

      {problems.length > 0 ? (
        <Alert variant="error" role="alert">
          <p className="font-medium">Fix these before saving:</p>
          <ul className="list-disc pl-5">
            {problems.map((p) => (
              <li key={p.message}>{p.message}</li>
            ))}
          </ul>
        </Alert>
      ) : null}
      <FormMessages state={state} />
      {state.token === "kg_no_financial_year" || state.token === "kg_fy_locked" ? (
        <p className="text-sm">
          <Link className="text-primary underline underline-offset-4" href={`/companies/${companyId}/financial-years`}>
            Open Financial years
          </Link>{" "}
          to create a year for this date or to re-open a locked one.
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <Button
          ref={saveRef}
          type="submit"
          name="intent"
          value="save"
          variant={canPost ? "outline" : "default"}
          disabled={pending}
        >
          {pending ? "Working…" : "Save draft"}
        </Button>
        {canPost ? (
          <Button type="submit" name="intent" value="post" disabled={pending}>
            Save and post
          </Button>
        ) : null}
        {voucherId ? (
          <Button
            type="button"
            variant="destructive"
            disabled={pending}
            aria-expanded={confirmingDiscard}
            onClick={() => setConfirmingDiscard((v) => !v)}
          >
            Discard draft
          </Button>
        ) : null}
      </div>
      {!canPost ? (
        <p className="text-muted-foreground text-xs">
          You can prepare and save drafts. Someone with permission to post vouchers reviews and posts them.
        </p>
      ) : null}

      {confirmingDiscard && voucherId ? (
        <div
          role="group"
          aria-label="Confirm discarding this draft"
          className="bg-muted/40 space-y-3 rounded-lg border p-4"
        >
          <p className="text-sm">
            Discard this draft? It never reaches your books and cannot be restored, but it stays in the audit history.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="destructive" disabled={pending} onClick={discard}>
              Confirm discard
            </Button>
            <Button type="button" variant="ghost" onClick={() => setConfirmingDiscard(false)}>
              Keep editing
            </Button>
          </div>
        </div>
      ) : null}
    </form>
  );
}

/** What the date means for posting. Words, not colour; a hint only (posting re-checks in the database). */
function YearNote({ hint, companyId }: { hint: ReturnType<typeof yearHint>; companyId: string }) {
  switch (hint.kind) {
    case "open":
      return <>Financial year {hint.label} (open).</>;
    case "locked":
      return <>Financial year {hint.label} is locked: this date cannot be posted until the year is re-opened.</>;
    case "missing":
      return (
        <>
          No financial year covers this date, so it cannot be posted yet.{" "}
          <Link className="text-primary underline underline-offset-4" href={`/companies/${companyId}/financial-years`}>
            Financial years
          </Link>
        </>
      );
    default:
      return <>Enter the voucher date.</>;
  }
}
