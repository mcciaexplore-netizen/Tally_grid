"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormMessages, INITIAL_FORM, INPUT } from "../_components/form-ui";
import { updateProfileAction } from "./actions";

export function ProfileForm({ companyId, name, legalName }: { companyId: string; name: string; legalName: string }) {
  const [state, action, pending] = useActionState(updateProfileAction.bind(null, companyId), INITIAL_FORM);
  return (
    <form action={action} className="max-w-lg space-y-4" noValidate>
      <Field id="profile-name" label="Company name">
        <input id="profile-name" name="name" defaultValue={name} required maxLength={200} className={INPUT} />
      </Field>
      <Field id="profile-legal" label="Legal name">
        <input id="profile-legal" name="legalName" defaultValue={legalName} maxLength={200} className={INPUT} />
      </Field>
      <FormMessages state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save profile"}
      </Button>
    </form>
  );
}
