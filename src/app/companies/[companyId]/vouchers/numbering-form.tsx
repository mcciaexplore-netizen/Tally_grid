"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormMessages } from "../../_components/form-ui";
import { setNumberFormatAction } from "./actions";
import { exampleNumber, INITIAL_VOUCHER_STATE, type VoucherActionState } from "./entry-model";

/**
 * The numbering of ONE voucher type: a prefix and a minimum number of digits. PROVISIONAL (CA-07): the page says so.
 * Bound to the page's company (a selection hint, re-verified by the database, TIR-003); the database function needs
 * `company.update`. A change applies to numbers given from now on; numbers already given never change.
 */
export function NumberingRow({
  companyId,
  type,
  label,
  prefix,
  minDigits,
}: {
  companyId: string;
  type: string;
  label: string;
  prefix: string;
  minDigits: number;
}) {
  const uid = useId();
  const [prefixText, setPrefixText] = useState(prefix);
  const [digitsText, setDigitsText] = useState(String(minDigits));
  const [state, setState] = useState<VoucherActionState>(INITIAL_VOUCHER_STATE);
  const [pending, startTransition] = useTransition();
  const example = exampleNumber(prefixText, digitsText);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (example === null) {
      setState({
        error: "A prefix is up to 10 letters, digits, slashes, dashes or underscores; digits is 1 to 10.",
      });
      return;
    }
    setState(INITIAL_VOUCHER_STATE);
    startTransition(async () => {
      setState(await setNumberFormatAction(companyId, { type, prefix: prefixText, minDigits: digitsText }));
    });
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      aria-label={`${label} numbering`}
      className="space-y-2 py-4 first:pt-0 last:pb-0"
    >
      <p className="text-sm font-medium">{label}</p>
      <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[8rem_8rem_auto_auto] sm:justify-start sm:gap-x-5">
        <div className="space-y-1.5">
          <label htmlFor={`${uid}-prefix`} className="block text-xs font-medium">
            Prefix<span className="sr-only"> for {label.toLowerCase()}</span>
          </label>
          <Input
            id={`${uid}-prefix`}
            value={prefixText}
            maxLength={10}
            autoComplete="off"
            spellCheck={false}
            placeholder="none"
            onChange={(event) => {
              setPrefixText(event.target.value);
              setState(INITIAL_VOUCHER_STATE);
            }}
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`${uid}-digits`} className="block text-xs font-medium">
            Minimum digits<span className="sr-only"> for {label.toLowerCase()}</span>
          </label>
          <Input
            id={`${uid}-digits`}
            value={digitsText}
            inputMode="numeric"
            maxLength={2}
            autoComplete="off"
            onChange={(event) => {
              setDigitsText(event.target.value);
              setState(INITIAL_VOUCHER_STATE);
            }}
          />
        </div>
        <p className="text-muted-foreground col-span-2 text-xs sm:col-span-1 sm:pb-2.5">
          First number: <span className="text-foreground font-medium tabular-nums">{example ?? "not valid"}</span>
        </p>
        <Button
          type="submit"
          size="sm"
          variant="outline"
          disabled={pending}
          aria-label={`Save ${label.toLowerCase()} numbering`}
        >
          {pending ? "Saving…" : "Save"}
        </Button>
      </div>
      <FormMessages state={state} />
    </form>
  );
}
