"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormMessages, INITIAL_FORM, INPUT } from "../_components/form-ui";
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
    <form action={action} className="max-w-lg space-y-4" noValidate>
      <Field id="name" label="Company name">
        <input id="name" name="name" required maxLength={200} autoComplete="organization" className={INPUT} />
      </Field>
      <Field id="legalName" label="Legal name (optional)">
        <input id="legalName" name="legalName" maxLength={200} className={INPUT} />
      </Field>
      <Field
        id="fyStartMonth"
        label="Financial year starts in"
        hint="April is the usual choice in India. You confirm the exact dates when you create the first financial year."
      >
        <select
          id="fyStartMonth"
          name="fyStartMonth"
          defaultValue="4"
          aria-describedby="fyStartMonth-hint"
          className={INPUT}
        >
          {MONTHS.map((m, i) => (
            <option key={m} value={i + 1}>
              {m}
            </option>
          ))}
        </select>
      </Field>
      <Field
        id="booksBeginDate"
        label="Books begin on (optional)"
        hint="The date from which you keep books in Khata Grid."
      >
        <input
          id="booksBeginDate"
          name="booksBeginDate"
          type="date"
          aria-describedby="booksBeginDate-hint"
          className={INPUT}
        />
      </Field>
      <FormMessages state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Creating…" : "Create company"}
      </Button>
    </form>
  );
}
