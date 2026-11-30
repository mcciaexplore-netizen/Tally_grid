"use client";

import { useActionState, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, INPUT } from "../../companies/_components/form-ui";
import { startEnrollmentAction, verifyMfaAction, type VerifyState } from "./actions";

const INITIAL: VerifyState = { error: null };

function CodeForm({ factorId, next, label }: { factorId: string; next: string; label: string }) {
  const [state, action, pending] = useActionState(verifyMfaAction.bind(null, factorId, next), INITIAL);
  return (
    <form action={action} className="max-w-sm space-y-3" noValidate>
      <Field id="mfa-code" label={label} hint="Six digits from your authenticator app.">
        <input
          id="mfa-code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9 ]*"
          maxLength={10}
          required
          aria-describedby="mfa-code-hint"
          className={INPUT}
        />
      </Field>
      {state.error ? (
        <p role="alert" className="text-destructive text-sm">
          {state.error}
        </p>
      ) : null}
      <Button type="submit" disabled={pending}>
        {pending ? "Checking…" : "Verify"}
      </Button>
    </form>
  );
}

/** Group the Base32 seed in fours so it is easy to type into an authenticator app. */
const grouped = (secret: string) =>
  secret
    .replace(/=+$/, "")
    .replace(/(.{4})/g, "$1 ")
    .trim();

export function MfaPanel({ verifiedFactorId, next }: { verifiedFactorId: string | null; next: string }) {
  const [enrol, setEnrol] = useState<{ factorId: string; secret: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (verifiedFactorId) {
    return <CodeForm factorId={verifiedFactorId} next={next} label="Authentication code" />;
  }
  if (enrol) {
    return (
      <div className="max-w-md space-y-4">
        <ol className="list-decimal space-y-2 pl-5 text-sm">
          <li>
            In an authenticator app (any TOTP app), add an account and choose <strong>enter a setup key</strong>.
          </li>
          <li>
            Type this key (account name: Khata Grid; type: time based):{" "}
            <code data-testid="mfa-secret" className="bg-muted rounded px-1.5 py-0.5 font-mono break-all">
              {grouped(enrol.secret)}
            </code>
          </li>
          <li>Enter the six-digit code the app shows below.</li>
        </ol>
        <p className="text-muted-foreground text-xs">
          Keep the key private. It is shown only now. If you lose your authenticator device an administrator of the
          platform must reset your two-step verification: there are no recovery codes yet.
        </p>
        <CodeForm factorId={enrol.factorId} next={next} label="Code from the app" />
      </div>
    );
  }
  return (
    <div className="max-w-md space-y-3">
      <p className="text-sm">
        Two-step verification is required for Owner and Admin roles. It adds a six-digit code from an authenticator app
        to your password.
      </p>
      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
      <Button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const r = await startEnrollmentAction();
            if (r.error || !r.factorId || !r.secret) setError(r.error);
            else setEnrol({ factorId: r.factorId, secret: r.secret });
          })
        }
      >
        {pending ? "Starting…" : "Set up two-step verification"}
      </Button>
    </div>
  );
}
