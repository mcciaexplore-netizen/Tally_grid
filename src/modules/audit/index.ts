import "server-only";
import type { VerifiedUser } from "@/lib/auth/verified-user.server";
import { withUser } from "@/lib/db";
import { readInCompany } from "@/lib/tenant.server";

/**
 * Audit viewer stub (D-041). Read-only, current company only, needs `audit.view`; capped at the latest 200 events;
 * no export and no retention control (D-038: nothing is deleted automatically).
 */
export interface AuditEvent {
  id: string;
  at: string;
  actorUserId: string | null;
  source: "trigger" | "app";
  action: string;
  entityType: string;
  entityId: string | null;
  /** Names of the columns whose value changed (updates only) - never the values, which may be personal data. */
  changed: string[];
}

export const AUDIT_PAGE_SIZE = 200;
const ENTITY = /^[a-z][a-z0-9_.]{0,63}$/;

export function changedKeys(before: unknown, after: unknown): string[] {
  if (!before || !after || typeof before !== "object" || typeof after !== "object") return [];
  const b = before as Record<string, unknown>;
  const a = after as Record<string, unknown>;
  return Object.keys(a)
    .filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]))
    .sort();
}

export async function getAuditEvents(
  user: VerifiedUser,
  companyIdHint: string,
  entityType?: string,
): Promise<AuditEvent[] | null> {
  const entity = entityType && ENTITY.test(entityType) ? entityType : null;
  return readInCompany(user, companyIdHint, "audit.view", async ({ tx }) => {
    const rows = await tx.$queryRaw<
      {
        id: string;
        at: string;
        actor_user_id: string | null;
        source: "trigger" | "app";
        action: string;
        entity_type: string;
        entity_id: string | null;
        before: unknown;
        after: unknown;
      }[]
    >`
      SELECT id::text AS id, to_char(occurred_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS "UTC"') AS at,
             actor_user_id::text AS actor_user_id, source, action, entity_type, entity_id, before, after
        FROM app.audit_log
       WHERE (${entity}::text IS NULL OR entity_type = ${entity})
       ORDER BY id DESC LIMIT ${AUDIT_PAGE_SIZE}`;
    return rows.map((r) => ({
      id: r.id,
      at: r.at,
      actorUserId: r.actor_user_id,
      source: r.source,
      action: r.action,
      entityType: r.entity_type,
      entityId: r.entity_id,
      changed: r.action === "update" ? changedKeys(r.before, r.after) : [],
    }));
  });
}

/** Application events recorded for the signed-in user (no company): sign-in, sign-out. Best effort by design: a failure
 *  to write an audit event must never block signing in or out, but it IS logged by the caller. */
export async function recordUserEvent(user: VerifiedUser, action: "auth.sign_in" | "auth.sign_out"): Promise<void> {
  await withUser(user, async (tx) => {
    await tx.$executeRaw`SELECT app.record_audit_event(${action}, 'session', NULL, NULL)`;
  });
}
