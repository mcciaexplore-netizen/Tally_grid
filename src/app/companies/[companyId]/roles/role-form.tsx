"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { PERMISSIONS, PERMISSION_LABELS, type Permission } from "@/lib/permissions";
import { Field, FormMessages, INITIAL_FORM, INPUT } from "../../_components/form-ui";
import { createRoleAction, updateRoleAction } from "./actions";

/** Create (roleId undefined) or edit a COMPANY role. Only permissions the viewer holds are offered; the database
 *  refuses the rest anyway (no escalation). */
export function RoleForm({
  companyId,
  roleId,
  name,
  selected,
  offered,
}: {
  companyId: string;
  roleId?: string;
  name: string;
  selected: readonly Permission[];
  offered: readonly Permission[];
}) {
  const action = roleId ? updateRoleAction : createRoleAction;
  const [state, formAction, pending] = useActionState(action.bind(null, companyId), INITIAL_FORM);
  const idp = roleId ?? "new";
  return (
    <form action={formAction} className="max-w-lg space-y-3" noValidate>
      {roleId ? <input type="hidden" name="roleId" value={roleId} /> : null}
      <Field id={`role-name-${idp}`} label="Role name">
        <input id={`role-name-${idp}`} name="name" defaultValue={name} required maxLength={60} className={INPUT} />
      </Field>
      <fieldset className="space-y-1">
        <legend className="text-sm font-medium">Permissions</legend>
        {PERMISSIONS.filter((p) => offered.includes(p)).map((p) => (
          <label key={p} className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="permissions" value={p} defaultChecked={selected.includes(p)} />
            {PERMISSION_LABELS[p]}
          </label>
        ))}
      </fieldset>
      <FormMessages state={state} />
      <Button type="submit" size="sm" disabled={pending}>
        {roleId ? "Save role" : "Create role"}
      </Button>
    </form>
  );
}
