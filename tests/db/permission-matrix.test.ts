/**
 * Role x permission matrix (AC-3) and catalogue consistency (D-040). Generated from the code catalogue: for EVERY
 * system role and EVERY write function, the database must allow the call exactly when the role holds the required
 * permission. Reads are covered the same way. Real PostgreSQL; each case is one rolled-back scenario.
 */
import { describe, expect, it } from "vitest";
import {
  PERMISSIONS,
  PERMISSION_LABELS,
  SYSTEM_ROLES,
  SYSTEM_ROLE_NAMES,
  type Permission,
  type SystemRoleName,
} from "../../src/modules/identity/permissions";
import { newToken, scenario, withClient, type Scenario } from "./support/db";

describe("the code catalogue mirrors the database (a drift fails here)", () => {
  it("app.permission_catalogue() equals PERMISSIONS and every permission has a label", async () => {
    await withClient("admin", async (c) => {
      const { rows } = await c.query<{ p: string[] }>("SELECT app.permission_catalogue() AS p");
      expect([...rows[0]!.p].sort()).toEqual([...PERMISSIONS].sort());
    });
    expect(Object.keys(PERMISSION_LABELS).sort()).toEqual([...PERMISSIONS].sort());
  });

  it("the six system roles in the database hold exactly the permissions the code says", async () => {
    await withClient("admin", async (c) => {
      const { rows } = await c.query<{ name: string; permissions: string[]; is_system: boolean }>(
        "SELECT name, permissions, is_system FROM app.roles WHERE company_id IS NULL AND name = ANY($1) ORDER BY name",
        [[...SYSTEM_ROLE_NAMES]],
      );
      expect(rows.map((r) => r.name).sort()).toEqual([...SYSTEM_ROLE_NAMES].sort());
      for (const r of rows) {
        expect(r.is_system).toBe(true);
        expect([...r.permissions].sort(), r.name).toEqual([...SYSTEM_ROLES[r.name as SystemRoleName]].sort());
      }
    });
  });

  it("Owner holds every permission; Admin lacks only fy.unlock (so only an Owner can mint an Owner)", () => {
    expect([...SYSTEM_ROLES.Owner].sort()).toEqual([...PERMISSIONS].sort());
    expect(PERMISSIONS.filter((p) => !SYSTEM_ROLES.Admin.includes(p))).toEqual(["fy.unlock"]);
  });
});

interface Subject {
  s: Scenario;
  co: string;
  target: string;
  customRole: string;
  fy: string;
  lockedFy: string;
  invitation: string;
}

/** Every write function with the permission it requires and a call that can only fail for lack of that permission. */
const WRITES: { fn: string; permission: Permission; call: (x: Subject) => Promise<[string, unknown[]]> }[] = [
  {
    fn: "update_company_profile",
    permission: "company.update",
    call: async () => ["SELECT app.update_company_profile('N', NULL)", []],
  },
  {
    fn: "change_member_role",
    permission: "members.manage",
    call: async (x) => ["SELECT app.change_member_role($1,$2)", [x.target, await x.s.roleId("Data Entry")]],
  },
  {
    fn: "set_member_status",
    permission: "members.manage",
    call: async (x) => ["SELECT app.set_member_status($1,'suspended')", [x.target]],
  },
  {
    fn: "create_custom_role",
    permission: "roles.manage",
    call: async () => ["SELECT app.create_custom_role('Matrix', $1)", [["company.view"]]],
  },
  {
    fn: "update_custom_role",
    permission: "roles.manage",
    call: async (x) => ["SELECT app.update_custom_role($1,'Renamed',$2)", [x.customRole, ["company.view"]]],
  },
  {
    fn: "create_financial_year",
    permission: "fy.manage",
    call: async () => ["SELECT app.create_financial_year('2030-31','2030-04-01','2031-03-31')", []],
  },
  {
    fn: "set_financial_year_status(lock)",
    permission: "fy.manage",
    call: async (x) => ["SELECT app.set_financial_year_status($1,'locked',NULL)", [x.fy]],
  },
  {
    fn: "set_financial_year_status(unlock)",
    permission: "fy.unlock",
    call: async (x) => ["SELECT app.set_financial_year_status($1,'open','a sufficient reason')", [x.lockedFy]],
  },
  {
    fn: "create_invitation",
    permission: "members.invite",
    call: async (x) => [
      "SELECT app.create_invitation('matrix@example.test',$1,$2,24)",
      [await x.s.roleId("Data Entry"), newToken().hash],
    ],
  },
  {
    fn: "revoke_invitation",
    permission: "members.invite",
    call: async (x) => ["SELECT app.revoke_invitation($1)", [x.invitation]],
  },
];

async function build(s: Scenario, roleName: SystemRoleName): Promise<Subject & { subject: string }> {
  const [owner, subject, target] = [await s.user("owner"), await s.user("subject"), await s.user("target")];
  const co = await s.company("matrix");
  await s.member(co, owner.id, "Owner");
  await s.member(co, subject.id, roleName);
  await s.member(co, target.id, "Viewer");
  const customRole = await s.customRole(co, "Pre-existing", ["company.view"]);
  await s.admin();
  const fy = (
    await s.c.query(
      "INSERT INTO app.financial_years (company_id, label, start_date, end_date) VALUES ($1,'open-fy','2026-04-01','2027-03-31') RETURNING id",
      [co],
    )
  ).rows[0].id as string;
  const lockedFy = (
    await s.c.query(
      "INSERT INTO app.financial_years (company_id, label, start_date, end_date, status) VALUES ($1,'locked-fy','2027-04-01','2028-03-31','locked') RETURNING id",
      [co],
    )
  ).rows[0].id as string;
  const invitation = (
    await s.c.query(
      "INSERT INTO app.invitations (company_id, email, role_id, token_hash, expires_at, invited_by) VALUES ($1,'pending@example.test',$2,$3, now() + interval '1 day', $4) RETURNING id",
      [co, await s.roleId("Viewer"), newToken().hash, owner.id],
    )
  ).rows[0].id as string;
  await s.c.query(
    "INSERT INTO app.audit_log (company_id, source, action, entity_type, details) VALUES ($1,'app','matrix.seed','t','{}')",
    [co],
  );
  await s.as(subject.id, co);
  return { s, co, target: target.id, customRole, fy, lockedFy, invitation, subject: subject.id };
}

describe("every system role x every write function: allowed exactly when the role holds the permission", () => {
  const cases = SYSTEM_ROLE_NAMES.flatMap((role) => WRITES.map((w) => ({ role, w })));
  it.each(cases)("$role -> $w.fn ($w.permission)", async ({ role, w }) => {
    await scenario(async (s) => {
      const x = await build(s, role);
      const [sql, params] = await w.call(x);
      const expected = SYSTEM_ROLES[role].includes(w.permission) ? "OK" : "kg_forbidden";
      expect(await s.kg(sql, params)).toBe(expected);
    });
  });

  it("every catalogue permission that gates a WRITE is exercised above (a new write permission needs a case)", () => {
    const covered = new Set(WRITES.map((w) => w.permission));
    const readOnly = new Set<Permission>(["audit.view", "company.view", "fy.view", "members.view", "roles.view"]);
    expect(PERMISSIONS.filter((p) => !covered.has(p) && !readOnly.has(p))).toEqual([]);
  });
});

describe("every system role x every protected read: visible exactly when the role holds the permission (AC-3)", () => {
  const READS: { what: string; permission: Permission; sql: string }[] = [
    { what: "audit log", permission: "audit.view", sql: "SELECT count(*)::int AS n FROM app.audit_log" },
    { what: "financial years", permission: "fy.view", sql: "SELECT count(*)::int AS n FROM app.financial_years" },
    {
      what: "other members' rows",
      permission: "members.view",
      sql: "SELECT count(*)::int AS n FROM app.memberships WHERE user_id <> app.current_user_id()",
    },
    {
      what: "other members' user rows",
      permission: "members.view",
      sql: "SELECT count(*)::int AS n FROM app.users WHERE id <> app.current_user_id()",
    },
    {
      what: "pending invitations",
      permission: "members.invite",
      sql: "SELECT count(*)::int AS n FROM app.invitations",
    },
  ];
  const cases = SYSTEM_ROLE_NAMES.flatMap((role) => READS.map((r) => ({ role, r })));
  it.each(cases)("$role reads the $r.what", async ({ role, r }) => {
    await scenario(async (s) => {
      await build(s, role);
      const [{ n }] = await s.q<{ n: number }>(r.sql);
      if (SYSTEM_ROLES[role].includes(r.permission)) expect(n).toBeGreaterThan(0);
      else expect(n).toBe(0);
    });
  });
});
