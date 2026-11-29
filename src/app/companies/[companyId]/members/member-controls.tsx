"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { FormMessages, INITIAL_FORM, INPUT, Field } from "../../_components/form-ui";
import { changeRoleAction, inviteAction, revokeInvitationAction, setStatusAction } from "./actions";

export interface RoleOption {
  id: string;
  name: string;
}

export function RoleSelect({
  companyId,
  memberUserId,
  currentRoleId,
  roles,
  memberLabel,
}: {
  companyId: string;
  memberUserId: string;
  currentRoleId: string | null;
  roles: RoleOption[];
  memberLabel: string;
}) {
  const [state, action, pending] = useActionState(changeRoleAction.bind(null, companyId), INITIAL_FORM);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="memberUserId" value={memberUserId} />
      <label htmlFor={`role-${memberUserId}`} className="sr-only">
        Role of {memberLabel}
      </label>
      <select
        id={`role-${memberUserId}`}
        name="roleId"
        defaultValue={currentRoleId ?? ""}
        className={`${INPUT} w-auto`}
      >
        {roles.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
          </option>
        ))}
      </select>
      <Button type="submit" size="sm" variant="outline" disabled={pending} aria-label={`Change role of ${memberLabel}`}>
        Change
      </Button>
      <FormMessages state={state} />
    </form>
  );
}

export function StatusButton({
  companyId,
  memberUserId,
  to,
  memberLabel,
}: {
  companyId: string;
  memberUserId: string;
  to: "active" | "suspended";
  memberLabel: string;
}) {
  const [state, action, pending] = useActionState(setStatusAction.bind(null, companyId), INITIAL_FORM);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="memberUserId" value={memberUserId} />
      <input type="hidden" name="status" value={to} />
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        {to === "suspended" ? `Suspend ${memberLabel}` : `Reactivate ${memberLabel}`}
      </Button>
      <FormMessages state={state} />
    </form>
  );
}

export function InviteForm({ companyId, roles }: { companyId: string; roles: RoleOption[] }) {
  const [state, action, pending] = useActionState(inviteAction.bind(null, companyId), INITIAL_FORM);
  return (
    <form action={action} className="max-w-lg space-y-4" noValidate>
      <Field id="invite-email" label="E-mail address">
        <input id="invite-email" name="email" type="email" required autoComplete="off" className={INPUT} />
      </Field>
      <Field id="invite-role" label="Role">
        <select id="invite-role" name="roleId" className={INPUT}>
          {roles.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </Field>
      <FormMessages state={state} />
      {state.link ? (
        <div className="space-y-1 rounded-md border p-3" data-testid="invitation-link-box">
          <label htmlFor="invite-link" className="text-sm font-medium">
            One-time invitation link
          </label>
          <input
            id="invite-link"
            readOnly
            value={state.link}
            className={INPUT}
            onFocus={(e) => e.currentTarget.select()}
          />
          <p className="text-muted-foreground text-xs">
            Shown once and never stored: if you lose it, revoke the invitation and create a new one. Send it only to the
            invited person; it works only when they sign in with this e-mail address.
          </p>
        </div>
      ) : null}
      <Button type="submit" disabled={pending}>
        {pending ? "Creating…" : "Create invitation"}
      </Button>
    </form>
  );
}

export function RevokeButton({
  companyId,
  invitationId,
  email,
}: {
  companyId: string;
  invitationId: string;
  email: string;
}) {
  const [state, action, pending] = useActionState(revokeInvitationAction.bind(null, companyId), INITIAL_FORM);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="invitationId" value={invitationId} />
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        Revoke invitation for {email}
      </Button>
      <FormMessages state={state} />
    </form>
  );
}
