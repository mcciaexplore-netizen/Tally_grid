/**
 * Catalog tests (AC-C4): every table in `app` has row-level security enabled AND forced, and has policies.
 * A new table that forgets this fails here, in CI, before it can reach a database.
 */
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connect, inRolledBackTx } from "./support/db";

let admin: pg.Client;
beforeAll(async () => {
  admin = await connect("admin");
});
afterAll(async () => {
  await admin.end();
});

/** Tables in the application schema that are NOT protected as required. Used by the test and by its self-test. */
async function unprotectedTables(c: pg.Client): Promise<string[]> {
  const { rows } = await c.query<{ relname: string }>(
    `SELECT c.relname
       FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'app' AND c.relkind IN ('r', 'p')
        AND (NOT c.relrowsecurity OR NOT c.relforcerowsecurity
             OR NOT EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = c.oid))
      ORDER BY 1`,
  );
  return rows.map((r) => r.relname);
}

describe("row-level security is enabled and forced on every application table", () => {
  it("lists the expected Phase 0B tables (a new table must be reviewed and added here)", async () => {
    const { rows } = await admin.query<{ relname: string }>(
      `SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'app' AND c.relkind IN ('r','p','v','m','f') ORDER BY 1`,
    );
    expect(rows.map((r) => r.relname)).toEqual(["companies", "memberships", "roles", "users"]);
  });

  it("every table has ENABLE + FORCE row level security and at least one policy", async () => {
    expect(await unprotectedTables(admin)).toEqual([]);
  });

  it("SELF-TEST: the check really catches a table without RLS, without FORCE, and without policies", async () => {
    await inRolledBackTx("owner", {}, async (c) => {
      await c.query("CREATE TABLE app.zz_plain (id int)");
      expect(await unprotectedTables(c)).toEqual(["zz_plain"]);
      await c.query("ALTER TABLE app.zz_plain ENABLE ROW LEVEL SECURITY");
      expect(await unprotectedTables(c)).toEqual(["zz_plain"]); // enabled, not forced, no policy
      await c.query("ALTER TABLE app.zz_plain FORCE ROW LEVEL SECURITY");
      expect(await unprotectedTables(c)).toEqual(["zz_plain"]); // forced but no policy
      await c.query("CREATE POLICY p ON app.zz_plain USING (false)");
      expect(await unprotectedTables(c)).toEqual([]);
    });
  });

  it("every policy is TO app_runtime, except the one narrow policy for the definer role (so the owner and everyone else get no access)", async () => {
    const { rows } = await admin.query<{ tablename: string; policyname: string; roles: string[] }>(
      "SELECT tablename, policyname, roles::text[] AS roles FROM pg_policies WHERE schemaname = 'app' ORDER BY 1, 2",
    );
    expect(rows.length).toBe(9);
    for (const r of rows) {
      const expected = r.policyname === "memberships_definer_read" ? ["app_definer"] : ["app_runtime"];
      expect(r.roles, `${r.tablename}.${r.policyname}`).toEqual(expected);
    }
  });

  it("policies are SELECT-only for companies, memberships and roles (writes only via reviewed functions later)", async () => {
    const { rows } = await admin.query<{ tablename: string; cmd: string }>(
      `SELECT tablename, cmd FROM pg_policies WHERE schemaname = 'app' AND tablename IN ('companies','memberships','roles') ORDER BY 1`,
    );
    expect(rows.every((r) => r.cmd === "SELECT")).toBe(true);
  });

  it("the policy set is exactly the reviewed one (a changed or added policy fails until reviewed)", async () => {
    const { rows } = await admin.query<{ p: string }>(
      "SELECT tablename || '.' || policyname || ':' || cmd AS p FROM pg_policies WHERE schemaname = 'app' ORDER BY 1",
    );
    expect(rows.map((r) => r.p)).toEqual([
      "companies.companies_select_member:SELECT",
      "memberships.memberships_definer_read:SELECT",
      "memberships.memberships_select_company:SELECT",
      "memberships.memberships_select_own:SELECT",
      "roles.roles_select_scoped:SELECT",
      "users.users_insert_self:INSERT",
      "users.users_select_company_members:SELECT",
      "users.users_select_self:SELECT",
      "users.users_update_self:UPDATE",
    ]);
  });
});
