import "server-only";

/**
 * A user whose identity was ESTABLISHED by asking the Auth server (`getUser`, D-034) in this request.
 * The database layer (`withUser` / `withTenant`) accepts nothing else, so a user id taken from a request
 * body, a cookie, a query string or a client claim cannot become a database identity.
 *
 * The brand is enforced at RUNTIME as well as in types: only objects issued here are in the registry, so a
 * hand-built `{ id }` (or an `as VerifiedUser` cast) is rejected by `isVerifiedUser`.
 *
 * `issueVerifiedUser` may be called ONLY by `session.server.ts` (a structural test fails otherwise).
 */
export type AssuranceLevel = "aal1" | "aal2";

export interface VerifiedUser {
  readonly id: string;
  readonly email: string | null;
  readonly emailConfirmed: boolean;
  /**
   * The authentication assurance level of THIS session's access token: `aal2` after two-step verification (TOTP),
   * `aal1` after a password only, `null` when unknown. Read from a token the Auth server has just verified (getUser),
   * used for friendly decisions in the application; the database independently reads the same claim from the
   * token it verifies itself (D-047) and enforces it (D-048).
   */
  readonly aal: AssuranceLevel | null;
}

const issued = new WeakSet<object>();
/** The access token behind each VerifiedUser. Kept OUT of the object so it cannot be logged or serialised by accident. */
const tokens = new WeakMap<object, string>();

function decodeAal(token: string | null | undefined): AssuranceLevel | null {
  if (!token) return null;
  try {
    const payload = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8")) as {
      aal?: unknown;
    };
    return payload.aal === "aal1" || payload.aal === "aal2" ? payload.aal : null;
  } catch {
    return null;
  }
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function issueVerifiedUser(fields: {
  id: string;
  email: string | null;
  emailConfirmed: boolean;
  accessToken?: string | null;
}): VerifiedUser {
  const id = fields.id.toLowerCase();
  if (!UUID.test(id)) throw new TypeError("A verified user id must be a UUID.");
  const user: VerifiedUser = Object.freeze({
    id,
    email: fields.email,
    emailConfirmed: fields.emailConfirmed,
    aal: decodeAal(fields.accessToken),
  });
  issued.add(user);
  if (fields.accessToken) tokens.set(user, fields.accessToken);
  return user;
}

/** The access token to hand to the DATABASE for its own verification (D-047). Only src/lib/db may use it. */
export function accessTokenOf(user: VerifiedUser): string | null {
  assertVerifiedUser(user);
  return tokens.get(user) ?? null;
}

export function isVerifiedUser(value: unknown): value is VerifiedUser {
  return typeof value === "object" && value !== null && issued.has(value);
}

export function assertVerifiedUser(value: unknown): asserts value is VerifiedUser {
  if (!isVerifiedUser(value)) throw new TypeError("A VerifiedUser issued by getVerifiedUser() is required.");
}
