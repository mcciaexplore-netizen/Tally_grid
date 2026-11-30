/**
 * Stable `kg_*` tokens raised by the database functions (migrations 20261129*) and their user-facing messages.
 * The database never shows its own error text to users: the application maps a token to one of these constants
 * (build standard §3). A token that is not in this table, or a failure without a token, is NOT mapped: it is an
 * unexpected error and propagates to the error boundary (generic message + digest, never the text).
 */
export const KG_MESSAGES = {
  kg_not_authenticated: "Please sign in again.",
  kg_forbidden: "You do not have permission to do that.",
  kg_not_found: "That item could not be found.",
  kg_conflict: "That conflicts with something that already exists.",
  kg_limit_reached: "A limit has been reached. Contact support if you need it raised.",
  kg_last_owner: "A company must keep at least one active Owner.",
  kg_self_change: "You cannot change your own membership.",
  kg_invalid_name: "Enter a name of 1 to 200 characters (roles: up to 60) without control characters.",
  kg_invalid_legal_name: "The legal name must be at most 200 characters without control characters.",
  kg_invalid_fy_start_month: "Choose a month from January to December.",
  kg_invalid_books_begin_date: "Enter a valid date between 1900 and 2100.",
  kg_invalid_status: "That status is not allowed here.",
  kg_invalid_permissions: "Choose permissions from the list, without duplicates.",
  kg_invalid_label: "Enter a label of 1 to 30 characters.",
  kg_invalid_dates: "Enter a start date before the end date, no more than 732 days apart, between 1900 and 2100.",
  kg_invalid_reason: "The reason must be at most 500 characters.",
  kg_reason_required: "Re-opening a locked financial year needs a written reason of at least 5 characters.",
  kg_invalid_email: "Enter a valid e-mail address.",
  kg_invalid_argument: "That request is not valid.",
  kg_fy_overlap: "That financial year overlaps an existing one of this company.",
  kg_mfa_required:
    "Two-step verification is required for your role. Open Account > Two-step verification, then try again.",
  kg_invitation_invalid: "This invitation is not valid for this account, has expired, or has already been used.",
} as const;

export type KgToken = keyof typeof KG_MESSAGES;
const TOKENS = Object.keys(KG_MESSAGES) as KgToken[];

/** Finds a known `kg_*` token anywhere in an error (Prisma wraps the database message several levels deep). */
export function kgTokenOf(error: unknown): KgToken | null {
  const seen = new Set<unknown>();
  const text: string[] = [];
  const walk = (value: unknown, depth: number): void => {
    if (value == null || depth > 4 || seen.has(value)) return;
    if (typeof value === "string") {
      text.push(value);
      return;
    }
    if (typeof value !== "object") return;
    seen.add(value);
    const e = value as { message?: unknown; meta?: unknown; cause?: unknown };
    walk(e.message, depth + 1);
    walk(e.meta, depth + 1);
    walk(e.cause, depth + 1);
    if (e.meta && typeof e.meta === "object") for (const v of Object.values(e.meta)) walk(v, depth + 1);
  };
  walk(error, 0);
  const haystack = text.join("\n");
  // longest first, so kg_invalid_name cannot be shadowed by a shorter prefix
  return [...TOKENS].sort((a, b) => b.length - a.length).find((t) => haystack.includes(t)) ?? null;
}

export type ActionResult<T = undefined> = { ok: true; value: T } | { ok: false; token: KgToken; error: string };

export function refused(token: KgToken): { ok: false; token: KgToken; error: string } {
  return { ok: false, token, error: KG_MESSAGES[token] };
}
