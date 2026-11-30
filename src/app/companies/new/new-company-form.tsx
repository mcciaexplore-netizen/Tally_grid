"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Field, FormMessages, INITIAL_FORM } from "../_components/form-ui";
import { createCompanyAction } from "./actions";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function NewCompanyForm() {
  const [state, action, pending] = useActionState(createCompanyAction, INITIAL_FORM);
  return (
    <form action={action} className="space-y-5" noValidate>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="name" label="Company name">
          <Input id="name" name="name" required maxLength={200} autoComplete="organization" />
        </Field>
        <Field id="legalName" label="Legal name (optional)">
          <Input id="legalName" name="legalName" maxLength={200} />
        </Field>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          id="fyStartMonth"
          label="Financial year starts in"
          hint="April is the usual choice in India. You confirm the exact dates when you create the first financial year."
        >
          <Select id="fyStartMonth" name="fyStartMonth" defaultValue="4" aria-describedby="fyStartMonth-hint">
            {MONTHS.map((m, i) => (
              <option key={m} value={i + 1}>
                {m}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          id="booksBeginDate"
          label="Books begin on (optional)"
          hint="The date from which you keep books in Khata Grid."
        >
          <Input id="booksBeginDate" name="booksBeginDate" type="date" aria-describedby="booksBeginDate-hint" />
        </Field>
      </div>
      <FormMessages state={state} />
      <div className="flex flex-wrap items-center gap-3 border-t pt-5">
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Creating…" : "Create company"}
        </Button>
      </div>
    </form>
  );
}
