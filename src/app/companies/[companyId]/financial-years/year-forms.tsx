"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormMessages, INITIAL_FORM, INPUT } from "../../_components/form-ui";
import { createYearAction, setStatusAction } from "./actions";

export function CreateYearForm({
  companyId,
  suggestion,
}: {
  companyId: string;
  suggestion: { label: string; startDate: string; endDate: string };
}) {
  const [state, action, pending] = useActionState(createYearAction.bind(null, companyId), INITIAL_FORM);
  return (
    <form action={action} className="max-w-lg space-y-4" noValidate>
      <Field id="fy-label" label="Label">
        <input id="fy-label" name="label" defaultValue={suggestion.label} required maxLength={30} className={INPUT} />
      </Field>
      <Field id="fy-start" label="First day">
        <input
          id="fy-start"
          name="startDate"
          type="date"
          defaultValue={suggestion.startDate}
          required
          className={INPUT}
        />
      </Field>
      <Field
        id="fy-end"
        label="Last day (inclusive)"
        hint="Suggested from the company's start month. You may choose different dates, for example for a first year that is shorter or longer. Dates cannot be changed afterwards and years of one company cannot overlap."
      >
        <input
          id="fy-end"
          name="endDate"
          type="date"
          defaultValue={suggestion.endDate}
          required
          aria-describedby="fy-end-hint"
          className={INPUT}
        />
      </Field>
      <FormMessages state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Creating…" : "Create financial year"}
      </Button>
    </form>
  );
}

export function LockButton({ companyId, yearId, label }: { companyId: string; yearId: string; label: string }) {
  const [state, action, pending] = useActionState(setStatusAction.bind(null, companyId), INITIAL_FORM);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="yearId" value={yearId} />
      <input type="hidden" name="status" value="locked" />
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        Lock {label}
      </Button>
      <FormMessages state={state} />
    </form>
  );
}

export function ReopenForm({ companyId, yearId, label }: { companyId: string; yearId: string; label: string }) {
  const [state, action, pending] = useActionState(setStatusAction.bind(null, companyId), INITIAL_FORM);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="yearId" value={yearId} />
      <input type="hidden" name="status" value="open" />
      <Field id={`reason-${yearId}`} label={`Reason for re-opening ${label} (required)`}>
        <input id={`reason-${yearId}`} name="reason" required minLength={5} maxLength={500} className={INPUT} />
      </Field>
      <FormMessages state={state} />
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        Re-open {label}
      </Button>
    </form>
  );
}
