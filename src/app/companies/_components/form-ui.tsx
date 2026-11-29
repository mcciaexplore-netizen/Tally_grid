import type { ReactNode } from "react";

/** Shared, accessible form pieces (labels bound to inputs; errors announced with role="alert"). */
export const INPUT =
  "border-input bg-background focus-visible:ring-ring block w-full rounded-md border px-3 py-2 text-sm outline-none focus-visible:ring-2";

export interface FormState {
  error: string | null;
  message?: string | null;
  /** A one-time secret link shown to the person who requested it (never stored or logged). */
  link?: string | null;
}
export const INITIAL_FORM: FormState = { error: null };

export function Field({
  id,
  label,
  hint,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="text-muted-foreground text-xs">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function FormMessages({ state }: { state: FormState }) {
  return (
    <>
      {state.error ? (
        <p role="alert" className="text-destructive text-sm">
          {state.error}
        </p>
      ) : null}
      {state.message ? (
        <p role="status" className="text-sm text-green-700 dark:text-green-400">
          {state.message}
        </p>
      ) : null}
    </>
  );
}
