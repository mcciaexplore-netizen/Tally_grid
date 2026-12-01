"use client";

import { useId, useState, type KeyboardEvent } from "react";
import { controlClass } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { searchLedgers, type LedgerChoice } from "./entry-model";

/**
 * A ledger picker with typeahead (the ARIA 1.2 combobox pattern with a list of options).
 *
 *  - Type to filter by name, code or group path; each option shows the ledger and its group path.
 *  - ArrowDown / ArrowUp move through the list, Enter (or Tab) picks the highlighted ledger, Escape closes the list.
 *  - The list opens when you type, press ArrowDown or click; it never opens just because you tabbed past.
 *  - The choice is the ledger's id; what is typed is only a search. Typing again clears the choice, so a name that
 *    does not match a ledger can never be saved by accident.
 */
export function LedgerPicker({
  id,
  options,
  value,
  fallbackLabel,
  invalid,
  describedBy,
  dataLine,
  onSelect,
  onPicked,
}: {
  id: string;
  options: readonly LedgerChoice[];
  /** The chosen ledger's id, or "". */
  value: string;
  /** Name to show when `value` is not among `options` (an inactive ledger on a saved draft). */
  fallbackLabel: string;
  invalid: boolean;
  describedBy?: string;
  /** Marks the input for focus management by the grid. */
  dataLine: string;
  onSelect: (ledgerId: string) => void;
  /** Called after a ledger was picked from the list, so the grid can move on to the next cell. */
  onPicked: () => void;
}) {
  const listId = useId();
  const selected = options.find((o) => o.id === value);
  const labelOf = (o: LedgerChoice | undefined) => (o ? o.name : value ? fallbackLabel : "");
  const [text, setText] = useState(labelOf(selected));
  const [open, setOpen] = useState(false);
  // -1: nothing is highlighted yet (the list was opened without typing); typing highlights the first match.
  const [active, setActive] = useState(-1);

  // Showing the whole list when the field holds a chosen ledger's own name makes it easy to pick a different one.
  const query = selected && text === selected.name ? "" : text;
  const results = searchLedgers(options, query);
  const current = active >= 0 ? results[Math.min(active, results.length - 1)] : undefined;
  const optionId = (ledgerId: string) => `${listId}-${ledgerId}`;
  const notInList = value !== "" && !selected;

  function openList() {
    // With a ledger already chosen, start on it so Enter keeps it and the arrows move from it.
    setActive(query === "" ? results.findIndex((o) => o.id === value) : 0);
    setOpen(true);
  }

  function choose(option: LedgerChoice) {
    setText(option.name);
    setOpen(false);
    onSelect(option.id);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) openList();
      else setActive((i) => Math.min(i + 1, Math.max(results.length - 1, 0)));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (open) setActive((i) => Math.max(i - 1, 0));
    } else if (event.key === "Escape") {
      if (open) {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
      }
    } else if (event.key === "Enter" && open && current) {
      event.preventDefault();
      choose(current);
      onPicked();
    } else if (event.key === "Tab" && open && current && value !== current.id && query.trim() !== "") {
      // Tab accepts the highlighted match of what was typed and moves on, as Enter does.
      choose(current);
    }
  }

  return (
    <div className="relative">
      <input
        id={id}
        data-line={dataLine}
        data-cell="ledger"
        role="combobox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={open && current ? optionId(current.id) : undefined}
        aria-invalid={invalid || notInList || (value === "" && text.trim() !== "") ? true : undefined}
        aria-describedby={describedBy}
        autoComplete="off"
        spellCheck={false}
        value={text}
        placeholder="Type to find a ledger"
        className={cn(controlClass, "h-10")}
        onChange={(event) => {
          setText(event.target.value);
          setOpen(true);
          setActive(0);
          if (value !== "") onSelect("");
        }}
        onClick={() => {
          if (!open) openList();
        }}
        onFocus={(event) => event.currentTarget.select()}
        onBlur={() => {
          setOpen(false);
          // A chosen ledger always shows its own name again; text that matches nothing stays visible and flagged.
          if (selected) setText(selected.name);
        }}
        onKeyDown={onKeyDown}
      />
      {notInList ? (
        <p className="text-destructive mt-1 text-xs">This ledger is no longer active. Choose another.</p>
      ) : null}
      {open ? (
        <ul
          id={listId}
          role="listbox"
          aria-label="Matching ledgers"
          className="bg-card absolute top-full right-0 left-0 z-30 mt-1 max-h-64 min-w-64 overflow-y-auto rounded-lg border p-1 shadow-lg"
        >
          {results.length === 0 ? (
            <li role="presentation" className="text-muted-foreground px-3 py-2 text-sm">
              No ledger matches &ldquo;{text.trim()}&rdquo;. New ledgers are added in Accounts.
            </li>
          ) : (
            results.map((option) => {
              const isActive = option.id === current?.id;
              return (
                <li
                  key={option.id}
                  id={optionId(option.id)}
                  role="option"
                  aria-selected={isActive}
                  // Keep the focus in the input: choosing with the mouse must not blur it first.
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    choose(option);
                    onPicked();
                  }}
                  className={cn(
                    "cursor-pointer rounded-md border-l-2 border-transparent px-3 py-1.5 text-sm",
                    isActive && "border-primary bg-muted",
                  )}
                >
                  <span className="font-medium">{option.name}</span>
                  {option.code ? <span className="text-muted-foreground"> ({option.code})</span> : null}
                  <span className="text-muted-foreground block text-xs">{option.path}</span>
                </li>
              );
            })
          )}
        </ul>
      ) : null}
    </div>
  );
}
