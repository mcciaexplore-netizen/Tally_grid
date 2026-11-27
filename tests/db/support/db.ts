/**
 * Helpers for the database tests. Roles used (all on the LOCAL stack only):
 *   runtime  app_runtime       - what the application connects as; the subject of most tests
 *   owner    app_owner         - the migration role (FORCE'd RLS applies to it too)
 *   admin    supabase_admin    - local superuser, used ONLY to arrange fixtures and inspect the catalog
 */
import { randomUUID } from "node:crypto";
import pg from "pg";
import { localConnection } from "../../../scripts/db/lib.mjs";

export type TestRole = "runtime" | "owner" | "admin";
const ROLE_NAME: Record<TestRole, "app_runtime" | "app_owner" | "supabase_admin"> = {
  runtime: "app_runtime",
  owner: "app_owner",
  admin: "supabase_admin",
};

export async function connect(role: TestRole): Promise<pg.Client> {
  const client = new pg.Client(localConnection(ROLE_NAME[role]));
  await client.connect();
  return client;
}

/** Run `fn` on a fresh connection and always close it. */
export async function withClient<T>(role: TestRole, fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const client = await connect(role);
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

export interface Context {
  userId?: string;
  companyId?: string;
}

/**
 * Run `fn` inside ONE transaction as `role` with transaction-local context (what withUser()/withTenant()
 * will do in Q5). The transaction is ALWAYS rolled back, so nothing a test does here persists.
 */
export async function inRolledBackTx<T>(role: TestRole, ctx: Context, fn: (c: pg.Client) => Promise<T>): Promise<T> {
  return withClient(role, async (c) => {
    await c.query("BEGIN");
    try {
      if (ctx.userId !== undefined) await c.query("SELECT set_config('app.user_id', $1, true)", [ctx.userId]);
      if (ctx.companyId !== undefined) await c.query("SELECT set_config('app.company_id', $1, true)", [ctx.companyId]);
      return await fn(c);
    } finally {
      await c.query("ROLLBACK").catch(() => undefined);
    }
  });
}

/** Resolve with the error's SQLSTATE code if `fn` fails, or "OK" if it succeeds. */
export async function sqlState(fn: () => Promise<unknown>): Promise<string> {
  try {
    await fn();
    return "OK";
  } catch (error) {
    return (error as { code?: string }).code ?? `NO_CODE:${(error as Error).message}`;
  }
}

/** Run a statement inside a SAVEPOINT so a failure does not abort the surrounding transaction. */
export async function tryStatement(c: pg.Client, sql: string, params: unknown[] = []): Promise<string> {
  await c.query("SAVEPOINT t");
  try {
    await c.query(sql, params);
    await c.query("RELEASE SAVEPOINT t");
    return "OK";
  } catch (error) {
    await c.query("ROLLBACK TO SAVEPOINT t");
    return (error as { code?: string }).code ?? "NO_CODE";
  }
}

export const uuid = (): string => randomUUID();

export interface Fixture {
  userA: string;
  userB: string;
  userC: string;
  companyX: string; // A: active member; B: invited only
  companyY: string; // B: active member
  companyZ: string; // nobody
  companyS: string; // C: suspended member
  systemRole: string;
  roleX: string;
  roleY: string;
  cleanup: () => Promise<void>;
}

/**
 * Arrange a small multi-tenant data set as the superuser, with unique ids and names so repeated runs never
 * collide, and return a cleanup that deletes exactly these rows. Nothing is ever truncated, so a developer's
 * own local data is never touched.
 */
export async function createFixture(): Promise<Fixture> {
  const tag = randomUUID().slice(0, 8);
  const f = {
    userA: uuid(),
    userB: uuid(),
    userC: uuid(),
    companyX: uuid(),
    companyY: uuid(),
    companyZ: uuid(),
    companyS: uuid(),
    systemRole: uuid(),
    roleX: uuid(),
    roleY: uuid(),
  };
  const admin = await connect("admin");
  try {
    await admin.query("BEGIN");
    for (const [id, who] of [
      [f.userA, "a"],
      [f.userB, "b"],
      [f.userC, "c"],
    ] as const) {
      await admin.query("INSERT INTO app.users (id, email, full_name) VALUES ($1, $2, $3)", [
        id,
        `${who}-${tag}@example.test`,
        `User ${who.toUpperCase()}`,
      ]);
    }
    for (const [id, name] of [
      [f.companyX, "X"],
      [f.companyY, "Y"],
      [f.companyZ, "Z"],
      [f.companyS, "S"],
    ] as const) {
      await admin.query("INSERT INTO app.companies (id, name) VALUES ($1, $2)", [id, `Company ${name} ${tag}`]);
    }
    await admin.query("INSERT INTO app.roles (id, company_id, name, is_system) VALUES ($1, NULL, $2, true)", [
      f.systemRole,
      `Owner ${tag}`,
    ]);
    await admin.query("INSERT INTO app.roles (id, company_id, name) VALUES ($1, $2, $3), ($4, $5, $6)", [
      f.roleX,
      f.companyX,
      `Clerk X ${tag}`,
      f.roleY,
      f.companyY,
      `Clerk Y ${tag}`,
    ]);
    const m = (company: string, user: string, role: string, status: string) =>
      admin.query("INSERT INTO app.memberships (company_id, user_id, role_id, status) VALUES ($1,$2,$3,$4)", [
        company,
        user,
        role,
        status,
      ]);
    await m(f.companyX, f.userA, f.systemRole, "active");
    await m(f.companyX, f.userB, f.roleX, "invited");
    await m(f.companyY, f.userB, f.roleY, "active");
    await m(f.companyS, f.userC, f.systemRole, "suspended");
    await admin.query("COMMIT");
  } catch (error) {
    await admin.query("ROLLBACK").catch(() => undefined);
    await admin.end();
    throw error;
  }
  await admin.end();

  const cleanup = async () => {
    await withClient("admin", async (c) => {
      const companies = [f.companyX, f.companyY, f.companyZ, f.companyS];
      const users = [f.userA, f.userB, f.userC];
      await c.query("DELETE FROM app.memberships WHERE company_id = ANY($1::uuid[]) OR user_id = ANY($2::uuid[])", [
        companies,
        users,
      ]);
      await c.query("DELETE FROM app.roles WHERE id = ANY($1::uuid[])", [[f.systemRole, f.roleX, f.roleY]]);
      await c.query("DELETE FROM app.companies WHERE id = ANY($1::uuid[])", [companies]);
      await c.query("DELETE FROM app.users WHERE id = ANY($1::uuid[])", [users]);
    });
  };
  return { ...f, cleanup };
}
