import "server-only";
import { TenantAccessError } from "@/lib/auth/errors";
import type { VerifiedUser } from "@/lib/auth/verified-user.server";
import { withTenant, type Tx } from "@/lib/db";
import { refused, kgTokenOf, type ActionResult } from "./kg-errors";
import { isPermission, type Permission } from "./permissions";

/**
 * The one way module code enters a company (D-040). `companyIdHint` comes from the URL or a bound Server Action
 * argument and is only a SELECTION HINT: `withTenant` verifies an active membership in the database before anything
 * runs. The permission list loaded here is for friendly early refusals and for the UI; every write function
 * re-checks its permission inside the database (defence in depth), so a mistake here cannot grant anything.
 */
export interface CompanyContext {
  tx: Tx;
  user: VerifiedUser;
  companyId: string;
  permissions: ReadonlySet<Permission>;
}

async function loadPermissions(tx: Tx): Promise<ReadonlySet<Permission>> {
  const rows = await tx.$queryRaw<{ permissions: string[] }[]>`
    SELECT r.permissions
      FROM app.memberships m JOIN app.roles r ON r.id = m.role_id
     WHERE m.user_id = app.current_user_id() AND m.company_id = app.current_company_id() AND m.status = 'active'`;
  return new Set((rows[0]?.permissions ?? []).filter(isPermission));
}

/**
 * Read inside a company. Returns `null` when the user is not an active member of it, or lacks `needs` (when given):
 * the caller turns both into the same `notFound()` (SD-12: a missing company, a forbidden one and a missing
 * permission are indistinguishable).
 */
export async function readInCompany<T>(
  user: VerifiedUser,
  companyIdHint: string,
  needs: Permission | null,
  fn: (ctx: CompanyContext) => Promise<T>,
): Promise<T | null> {
  try {
    return await withTenant(user, companyIdHint, async (tx, ctx) => {
      const permissions = await loadPermissions(tx);
      if (needs !== null && !permissions.has(needs)) return null;
      return fn({ tx, user, companyId: ctx.companyId, permissions });
    });
  } catch (error) {
    if (error instanceof TenantAccessError) return null;
    throw error;
  }
}

/**
 * Write inside a company. A refusal (not a member, missing permission, or any `kg_*` token raised by the database)
 * becomes an `ActionResult` with a fixed message; anything else is unexpected and propagates.
 */
export async function writeInCompany<T>(
  user: VerifiedUser,
  companyIdHint: string,
  needs: Permission | null,
  fn: (ctx: CompanyContext) => Promise<T>,
): Promise<ActionResult<T>> {
  try {
    const value = await withTenant(user, companyIdHint, async (tx, ctx) => {
      const permissions = await loadPermissions(tx);
      if (needs !== null && !permissions.has(needs)) throw new RefusedError("kg_forbidden");
      return fn({ tx, user, companyId: ctx.companyId, permissions });
    });
    return { ok: true, value };
  } catch (error) {
    if (error instanceof TenantAccessError) return refused("kg_not_found");
    if (error instanceof RefusedError) return refused(error.token);
    const token = kgTokenOf(error);
    if (token) return refused(token);
    throw error;
  }
}

class RefusedError extends Error {
  constructor(readonly token: Parameters<typeof refused>[0]) {
    super(token);
  }
}
