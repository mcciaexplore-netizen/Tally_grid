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
export interface VerifiedUser {
  readonly id: string;
  readonly email: string | null;
  readonly emailConfirmed: boolean;
}

const issued = new WeakSet<object>();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function issueVerifiedUser(fields: { id: string; email: string | null; emailConfirmed: boolean }): VerifiedUser {
  const id = fields.id.toLowerCase();
  if (!UUID.test(id)) throw new TypeError("A verified user id must be a UUID.");
  const user: VerifiedUser = Object.freeze({ id, email: fields.email, emailConfirmed: fields.emailConfirmed });
  issued.add(user);
  return user;
}

export function isVerifiedUser(value: unknown): value is VerifiedUser {
  return typeof value === "object" && value !== null && issued.has(value);
}

export function assertVerifiedUser(value: unknown): asserts value is VerifiedUser {
  if (!isVerifiedUser(value)) throw new TypeError("A VerifiedUser issued by getVerifiedUser() is required.");
}
