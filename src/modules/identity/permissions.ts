/**
 * The permission catalogue and the system role templates (D-040). Plain data, usable on the server, in tests and
 * (read-only) by UI code. It MIRRORS `app.permission_catalogue()` and the six system roles inserted by the
 * migration `20261129000000_audit_and_permissions`: `tests/db/permissions-catalogue.test.ts` fails when they differ.
 *
 * PROVISIONAL (owner to review): these are authorisation choices, not accounting rules. Phase 1B/1C add
 * permissions (ledgers, vouchers, posting) by extending BOTH this file and a migration.
 *
 * The database re-checks every permission inside the write functions; this file is for presentation and for
 * early, friendly refusals in the service layer. It is never the only guard.
 */
export const PERMISSIONS = [
  "audit.view",
  "company.update",
  "company.view",
  "fy.manage",
  "fy.unlock",
  "fy.view",
  "members.invite",
  "members.manage",
  "members.view",
  "roles.manage",
  "roles.view",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const PERMISSION_LABELS: Readonly<Record<Permission, string>> = {
  "audit.view": "View the audit log",
  "company.update": "Edit the company profile",
  "company.view": "View the company profile",
  "fy.manage": "Create and lock financial years",
  "fy.unlock": "Re-open a locked financial year",
  "fy.view": "View financial years",
  "members.invite": "Invite people and revoke invitations",
  "members.manage": "Change members' roles; suspend and reactivate members",
  "members.view": "View the member list",
  "roles.manage": "Create and edit custom roles",
  "roles.view": "View roles and their permissions",
};

export const SYSTEM_ROLE_NAMES = ["Owner", "Admin", "Accountant", "Data Entry", "Viewer", "Auditor"] as const;
export type SystemRoleName = (typeof SYSTEM_ROLE_NAMES)[number];

export const SYSTEM_ROLES: Readonly<Record<SystemRoleName, readonly Permission[]>> = {
  Owner: PERMISSIONS,
  Admin: PERMISSIONS.filter((p) => p !== "fy.unlock"),
  Accountant: ["company.view", "fy.view", "members.view", "roles.view"],
  "Data Entry": ["company.view", "fy.view"],
  Viewer: ["company.view", "fy.view", "members.view"],
  Auditor: ["audit.view", "company.view", "fy.view", "members.view", "roles.view"],
};

export function isPermission(value: unknown): value is Permission {
  return typeof value === "string" && (PERMISSIONS as readonly string[]).includes(value);
}

/** True when `held` contains every permission in `wanted` (the non-escalation rule, mirrored from the database). */
export function covers(held: readonly string[], wanted: readonly string[]): boolean {
  return wanted.every((p) => held.includes(p));
}
