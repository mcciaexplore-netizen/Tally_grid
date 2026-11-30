"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { CardContent, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Field, FormMessages, INITIAL_FORM } from "../../_components/form-ui";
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
    <form action={action} noValidate>
      <CardContent className="space-y-4">
        <Field id="fy-label" label="Label">
          <Input id="fy-label" name="label" defaultValue={suggestion.label} required maxLength={30} />
        </Field>
        <Field id="fy-start" label="First day">
          <Input id="fy-start" name="startDate" type="date" defaultValue={suggestion.startDate} required />
        </Field>
        <Field id="fy-end" label="Last day (inclusive)">
          <Input
            id="fy-end"
            name="endDate"
            type="date"
            defaultValue={suggestion.endDate}
            required
            aria-describedby="fy-end-hint"
          />
        </Field>
        <p id="fy-end-hint" className="text-muted-foreground text-xs">
          Suggested from the company&apos;s start month. You may choose different dates, for example for a first year
          that is shorter or longer. Dates cannot be changed afterwards and years of one company cannot overlap.
        </p>
        <FormMessages state={state} />
      </CardContent>
      <CardFooter>
        <Button type="submit" disabled={pending}>
          {pending ? "Creating…" : "Create financial year"}
        </Button>
      </CardFooter>
    </form>
  );
}

export function LockButton({ companyId, yearId, label }: { companyId: string; yearId: string; label: string }) {
  const [state, action, pending] = useActionState(setStatusAction.bind(null, companyId), INITIAL_FORM);
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="yearId" value={yearId} />
      <input type="hidden" name="status" value="locked" />
      <Button type="submit" variant="outline" disabled={pending}>
        Lock {label}
      </Button>
      <FormMessages state={state} />
    </form>
  );
}

export function ReopenForm({ companyId, yearId, label }: { companyId: string; yearId: string; label: string }) {
  const [state, action, pending] = useActionState(setStatusAction.bind(null, companyId), INITIAL_FORM);
  return (
    <form action={action} className="bg-muted/40 space-y-3 rounded-lg border p-4">
      <input type="hidden" name="yearId" value={yearId} />
      <input type="hidden" name="status" value="open" />
      <Field id={`reason-${yearId}`} label={`Reason for re-opening ${label} (required)`}>
        <Input id={`reason-${yearId}`} name="reason" required minLength={5} maxLength={500} />
      </Field>
      <FormMessages state={state} />
      <Button type="submit" variant="outline" disabled={pending}>
        Re-open {label}
      </Button>
    </form>
  );
}
