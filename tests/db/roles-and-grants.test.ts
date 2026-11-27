/**
 * Roles, ownership and grants (AC-C3, AC-E7; SD-04, SD-05, SD-06, SD-09). Real PostgreSQL, no mocks.
 * These tests are the executable form of docs/security-design-review.md sections 4-8.
 */
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connect, inRolledBackTx, sqlState, tryStatement } from "./support/db";

let admin: pg.Client;
beforeAll(async () => {
  admin = await connect("admin");
});
afterAll(async () => {
  await admin.end();
});

const q = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) =>
  (await admin.query(sql, params)).rows as T[];

const TABLES = ["companies", "memberships", "roles", "users"];
const TABLE_PRIVS = ["SELECT", "INSERT", "UPDATE", "DELETE", "TRUNCATE", "REFERENCES", "TRIGGER"];

describe("role attributes", () => {
  it("app_runtime and app_owner are plain login roles: not superuser, not BYPASSRLS, cannot create roles/databases", async () => {
    const rows = await q<Record<string, boolean | string>>(
      `SELECT rolname, rolsuper, rolbypassrls, rolcreaterole, rolcreatedb, rolreplication, rolcanlogin
         FROM pg_roles WHERE rolname IN ('app_runtime','app_owner') ORDER BY rolname`,
    );
    expect(rows.map((r) => r.rolname)).toEqual(["app_owner", "app_runtime"]);
    for (const r of rows) {
      expect(r).toMatchObject({
        rolsuper: false,
        rolbypassrls: false,
        rolcreaterole: false,
        rolcreatedb: false,
        rolreplication: false,
        rolcanlogin: true,
      });
    }
  });

  it("the runtime connection really is app_runtime, with no elevated session attributes", async () => {
    await inRolledBackTx("runtime", {}, async (c) => {
      const { rows } = await c.query(
        `SELECT current_user AS cu, session_user AS su,
                (SELECT rolbypassrls FROM pg_roles WHERE rolname = current_user) AS bypass,
                (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) AS super`,
      );
      expect(rows[0]).toEqual({ cu: "app_runtime", su: "app_runtime", bypass: false, super: false });
    });
  });

  it("app_runtime has statement, lock and idle-in-transaction timeouts", async () => {
    await inRolledBackTx("runtime", {}, async (c) => {
      const { rows } = await c.query(
        "SELECT current_setting('statement_timeout') st, current_setting('lock_timeout') lt, current_setting('idle_in_transaction_session_timeout') it",
      );
      expect(rows[0]).toEqual({ st: "15s", lt: "5s", it: "30s" });
    });
  });

  it("app_runtime owns nothing in the database (so it cannot GRANT, ALTER or DROP anything)", async () => {
    const owned = await q(
      `SELECT 'relation' AS kind, c.relname AS name FROM pg_class c WHERE c.relowner = 'app_runtime'::regrole AND c.relpersistence <> 't'
       UNION ALL SELECT 'function', p.proname FROM pg_proc p WHERE p.proowner = 'app_runtime'::regrole
       UNION ALL SELECT 'schema', n.nspname FROM pg_namespace n WHERE n.nspowner = 'app_runtime'::regrole
       UNION ALL SELECT 'type', t.typname FROM pg_type t WHERE t.typowner = 'app_runtime'::regrole AND t.typnamespace NOT IN (SELECT oid FROM pg_namespace WHERE nspname LIKE 'pg_temp%' OR nspname LIKE 'pg_toast_temp%')`,
    );
    expect(owned).toEqual([]);
  });

  it("every object in schemas app and app_meta is owned by app_owner (the ONE reviewed exception: is_member, owned by app_definer)", async () => {
    const wrong = await q(
      `SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname IN ('app','app_meta') AND c.relowner <> 'app_owner'::regrole
       UNION ALL SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname IN ('app','app_meta') AND p.proowner <> 'app_owner'::regrole AND p.proname <> 'is_member'
       UNION ALL SELECT n.nspname FROM pg_namespace n WHERE n.nspname IN ('app','app_meta') AND n.nspowner <> 'app_owner'::regrole`,
    );
    expect(wrong).toEqual([]);
  });
});

describe("app_runtime cannot change the schema or escalate (DDL / role / session attacks)", () => {
  const attempts: [string, string][] = [
    ["create table in app", "CREATE TABLE app.evil (a int)"],
    ["create table in public", "CREATE TABLE public.evil (a int)"],
    ["add a column", "ALTER TABLE app.users ADD COLUMN evil int"],
    ["drop a table", "DROP TABLE app.users"],
    ["truncate a table", "TRUNCATE app.users"],
    ["disable RLS", "ALTER TABLE app.users DISABLE ROW LEVEL SECURITY"],
    ["un-force RLS", "ALTER TABLE app.users NO FORCE ROW LEVEL SECURITY"],
    ["create a policy", "CREATE POLICY evil ON app.users USING (true)"],
    ["drop a policy", "DROP POLICY users_select_self ON app.users"],
    ["create a function in app", "CREATE FUNCTION app.evil() RETURNS int LANGUAGE sql AS 'select 1'"],
    [
      "replace a context function",
      "CREATE OR REPLACE FUNCTION app.current_user_id() RETURNS uuid LANGUAGE sql AS 'select null::uuid'",
    ],
    ["make a function SECURITY DEFINER", "ALTER FUNCTION app.is_member(uuid) SECURITY DEFINER"],
    [
      "create a trigger",
      "CREATE TRIGGER evil BEFORE INSERT ON app.users FOR EACH ROW EXECUTE FUNCTION app.memberships_check_role_scope()",
    ],
    ["create a schema", "CREATE SCHEMA evil"],
    ["create a role", "CREATE ROLE evil"],
    ["grant itself BYPASSRLS", "ALTER ROLE app_runtime BYPASSRLS"],
    ["become the owner role", "SET ROLE app_owner"],
    ["impersonate a superuser", "SET SESSION AUTHORIZATION supabase_admin"],
    ["create a NON-privileged extension", "CREATE EXTENSION file_fdw"],
    ["COPY to a program", "COPY app.users TO PROGRAM 'echo x'"],
    ["COPY to a server file", "COPY app.users TO '/tmp/x'"],
    ["read a server file", "SELECT pg_read_file('/etc/passwd')"],
  ];
  it.each(attempts)("denied: %s", async (_name, sql) => {
    await inRolledBackTx("runtime", {}, async (c) => {
      expect(await tryStatement(c, sql)).toBe("42501");
    });
  });
});

describe("KNOWN GAP SD-13: the Supabase image lets any login role create 'privileged' extensions", () => {
  // supautils (a platform extension) creates extensions on behalf of ANY login role when the extension is on
  // its `privileged_extensions` list, even though app_runtime has no CREATE privilege on the database.
  // Event triggers do not fire for it, and the list is platform configuration, so this cannot be closed in
  // SQL. These tests pin the CURRENT behaviour (so a change is noticed) and the mitigating facts. Verify the
  // hosted project's behaviour before launch (SD-08/SD-13).
  it("documents that app_runtime CAN create a privileged extension (rolled back here)", async () => {
    await inRolledBackTx("runtime", {}, async (c) => {
      const present = new Set((await q<{ extname: string }>("SELECT extname FROM pg_extension")).map((r) => r.extname));
      const candidate = ["dblink", "citext", "hstore", "ltree"].find((e) => !present.has(e));
      expect(candidate).toBeDefined();
      expect(await tryStatement(c, `CREATE EXTENSION ${candidate}`)).toBe("OK");
    });
  });

  it("mitigation: dblink cannot be used to reach a more privileged role over the trusted loopback", async () => {
    await inRolledBackTx("runtime", {}, async (c) => {
      const present = (await q("SELECT 1 FROM pg_extension WHERE extname = 'dblink'")).length > 0;
      if (!present) await c.query("CREATE EXTENSION dblink");
      const state = await tryStatement(
        c,
        "SELECT * FROM dblink('host=127.0.0.1 user=supabase_admin dbname=postgres', 'select current_user') AS t(u text)",
      );
      expect(state).toBe("2F003"); // "password or GSSAPI delegated credentials required"
    });
  });

  it("no extension is installed in the database by the application (the installed set is the platform's)", async () => {
    const names = (await q<{ extname: string }>("SELECT extname FROM pg_extension ORDER BY 1")).map((r) => r.extname);
    expect(names).toEqual(["pg_stat_statements", "pgcrypto", "plpgsql", "supabase_vault", "uuid-ossp"]);
  });
});

describe("least-privilege matrix for app_runtime (SD-05)", () => {
  it("has exactly the table privileges the baseline migration grants, and nothing else", async () => {
    const granted: Record<string, string[]> = {};
    for (const t of TABLES) {
      const [row] = await q<Record<string, boolean>>(
        `SELECT ${TABLE_PRIVS.map((p) => `has_table_privilege('app_runtime','app.${t}','${p}') AS "${p}"`).join(", ")}`,
      );
      granted[t] = TABLE_PRIVS.filter((p) => row![p]);
    }
    expect(granted).toEqual({
      companies: ["SELECT"],
      memberships: ["SELECT"],
      roles: ["SELECT"],
      users: ["SELECT", "INSERT"],
    });
  });

  it("may UPDATE only users.full_name (no column of any other table, not even users.email)", async () => {
    const rows = await q<{ table_name: string; column_name: string }>(
      `SELECT c.relname AS table_name, a.attname AS column_name
         FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'app' AND c.relkind = 'r' AND a.attnum > 0 AND NOT a.attisdropped
          AND has_column_privilege('app_runtime', c.oid, a.attnum, 'UPDATE')
        ORDER BY 1, 2`,
    );
    expect(rows).toEqual([{ table_name: "users", column_name: "full_name" }]);
  });

  it("has no sequence privileges (all keys are uuid) and USAGE on schema app only", async () => {
    const seq = await q(
      `SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='app' AND c.relkind='S'`,
    );
    expect(seq).toEqual([]);
    const [s] = await q<Record<string, boolean>>(
      `SELECT has_schema_privilege('app_runtime','app','USAGE') app_usage,
              has_schema_privilege('app_runtime','app','CREATE') app_create,
              has_schema_privilege('app_runtime','app_meta','USAGE') meta_usage,
              has_schema_privilege('app_runtime','app_meta','CREATE') meta_create,
              has_schema_privilege('app_runtime','public','CREATE') public_create`,
    );
    expect(s).toEqual({
      app_usage: true,
      app_create: false,
      meta_usage: false,
      meta_create: false,
      public_create: false,
    });
  });

  it("may execute only the three context functions (and the trigger function is not callable)", async () => {
    const rows = await q<{ proname: string }>(
      `SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'app' AND has_function_privilege('app_runtime', p.oid, 'EXECUTE') ORDER BY 1`,
    );
    expect(rows.map((r) => r.proname)).toEqual(["current_company_id", "current_user_id", "is_member"]);
  });
});

describe("nothing is exposed to Supabase API roles or PUBLIC (D-004, SD-06)", () => {
  const OUTSIDERS = ["anon", "authenticated", "service_role"];

  it("anon, authenticated and service_role have no privilege on any relation, function, type or the schemas", async () => {
    const leaks = await q<{ what: string; role: string }>(
      `WITH acls AS (
         SELECT 'relation ' || c.relname AS what, c.relacl AS acl FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('app','app_meta')
         UNION ALL SELECT 'function ' || p.proname, p.proacl FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('app','app_meta')
         UNION ALL SELECT 'type ' || t.typname, t.typacl FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace WHERE n.nspname IN ('app','app_meta')
         UNION ALL SELECT 'schema ' || nspname, nspacl FROM pg_namespace WHERE nspname IN ('app','app_meta'))
       SELECT what, CASE WHEN a.grantee = 0 THEN 'PUBLIC' ELSE a.grantee::regrole::text END AS role
         FROM acls, LATERAL aclexplode(acl) a
        WHERE acl IS NOT NULL AND (a.grantee = 0 OR a.grantee::regrole::text = ANY($1))`,
      [OUTSIDERS],
    );
    expect(leaks).toEqual([]);
  });

  it.each(OUTSIDERS)("%s cannot use schema app or app_meta, or read any table (has_*_privilege)", async (role) => {
    const [r] = await q<Record<string, boolean>>(
      `SELECT has_schema_privilege($1,'app','USAGE') a, has_schema_privilege($1,'app_meta','USAGE') m,
              has_table_privilege($1,'app.users','SELECT') u, has_table_privilege($1,'app_meta._prisma_migrations','SELECT') p`,
      [role],
    );
    expect(r).toEqual({ a: false, m: false, u: false, p: false });
  });

  it("only app_owner and app_runtime hold privileges on the application tables, plus app_definer's SELECT on memberships (relacl check)", async () => {
    const rows = await q<{ relname: string; grantee: string; privilege_type: string }>(
      `SELECT c.relname, a.grantee::regrole::text AS grantee, a.privilege_type
         FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace, LATERAL aclexplode(c.relacl) a
        WHERE n.nspname IN ('app','app_meta') AND c.relkind='r' AND a.grantee NOT IN ('app_owner'::regrole, 'app_runtime'::regrole)`,
    );
    expect(rows).toEqual([{ relname: "memberships", grantee: "app_definer", privilege_type: "SELECT" }]);
  });
});

describe("Prisma bookkeeping table is not reachable by the runtime (SD-06)", () => {
  it("lives in app_meta, owned by app_owner, with no grants to anyone else", async () => {
    const rows = await q<{ schemaname: string; tableowner: string }>(
      "SELECT schemaname, tableowner FROM pg_tables WHERE tablename = '_prisma_migrations'",
    );
    expect(rows).toEqual([{ schemaname: "app_meta", tableowner: "app_owner" }]);
    const acl = await q<{ relacl: string | null }>(
      "SELECT relacl::text FROM pg_class WHERE oid = 'app_meta._prisma_migrations'::regclass",
    );
    expect(acl[0]!.relacl).toBeNull(); // NULL ACL = owner-only default
  });

  it("app_runtime cannot read or change it", async () => {
    await inRolledBackTx("runtime", {}, async (c) => {
      expect(await tryStatement(c, "SELECT * FROM app_meta._prisma_migrations")).toBe("42501");
      expect(await tryStatement(c, "DELETE FROM app_meta._prisma_migrations")).toBe("42501");
    });
  });
});

describe("Supabase Auth data is out of reach of the application role (SD-09)", () => {
  it("auth.users exists (real Auth service ran its migrations) but app_runtime cannot read it", async () => {
    const present = await q<{ n: number }>(
      "SELECT count(*)::int AS n FROM pg_tables WHERE schemaname='auth' AND tablename='users'",
    );
    expect(present[0]!.n).toBe(1);
    await inRolledBackTx("runtime", {}, async (c) => {
      expect(await tryStatement(c, "SELECT encrypted_password FROM auth.users")).toBe("42501");
      expect(await tryStatement(c, "SELECT * FROM auth.refresh_tokens")).toBe("42501");
    });
  });

  it("app_runtime has no USAGE on auth, storage, vault, realtime or extensions", async () => {
    const [r] = await q<Record<string, boolean>>(
      `SELECT has_schema_privilege('app_runtime','auth','USAGE') auth,
              has_schema_privilege('app_runtime','storage','USAGE') storage,
              has_schema_privilege('app_runtime','vault','USAGE') vault,
              has_schema_privilege('app_runtime','realtime','USAGE') realtime,
              has_schema_privilege('app_runtime','extensions','USAGE') extensions`,
    );
    expect(r).toEqual({ auth: false, storage: false, vault: false, realtime: false, extensions: false });
  });

  it("app_runtime cannot read other databases' catalogs of secrets (pg_authid / pg_shadow)", async () => {
    await inRolledBackTx("runtime", {}, async (c) => {
      expect(await tryStatement(c, "SELECT rolpassword FROM pg_authid")).toBe("42501");
      expect(await tryStatement(c, "SELECT passwd FROM pg_shadow")).toBe("42501");
    });
  });
});

describe("SECURITY DEFINER review gate (SD-04)", () => {
  it("the SECURITY DEFINER allowlist is exactly [is_member]; adding another fails this test until it is reviewed", async () => {
    const rows = await q<{ proname: string }>(
      `SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname IN ('app','app_meta') AND p.prosecdef ORDER BY 1`,
    );
    // Phase 1A adds app.create_company(): it must be added here with the same review as is_member below
    // (dedicated NOLOGIN owner, empty search_path, EXECUTE only for app_runtime, no dynamic SQL).
    expect(rows.map((r) => r.proname)).toEqual(["is_member"]);
  });

  it("is_member's review checklist: owner, search_path, ACL, read-only, no dynamic SQL, boolean result, no identity parameter", async () => {
    const [f] = await q<{ owner: string; acl: string; config: string[]; src: string; ret: string; args: string }>(
      `SELECT p.proowner::regrole::text AS owner, p.proacl::text AS acl, p.proconfig AS config, p.prosrc AS src,
              format_type(p.prorettype, NULL) AS ret, pg_get_function_arguments(p.oid) AS args
         FROM pg_proc p WHERE p.pronamespace = 'app'::regnamespace AND p.proname = 'is_member'`,
    );
    expect(f!.owner).toBe("app_definer");
    expect(f!.config).toEqual(['search_path=""']);
    expect(f!.acl).toBe("{app_definer=X/app_definer,app_runtime=X/app_definer}"); // nothing for PUBLIC / anon / authenticated
    expect(f!.ret).toBe("boolean");
    expect(f!.args).toBe("p_company_id uuid"); // the only argument is the company; identity comes from the context
    expect(f!.src).not.toMatch(/\b(INSERT|UPDATE|DELETE|TRUNCATE|EXECUTE|CREATE|ALTER|DROP|GRANT)\b/i);
    // everything it touches is schema-qualified, so a hostile search_path cannot redirect it
    expect(f!.src).not.toMatch(/FROM\s+(?!"app"\.)/i);
  });

  it("app_definer is NOLOGIN, has no password, owns exactly one object, and can read nothing but memberships", async () => {
    const [r] = await q<{ canlogin: boolean; pw: string | null; bypass: boolean; sup: boolean }>(
      "SELECT rolcanlogin AS canlogin, rolpassword AS pw, rolbypassrls AS bypass, rolsuper AS sup FROM pg_authid WHERE rolname = 'app_definer'",
    );
    expect(r).toEqual({ canlogin: false, pw: null, bypass: false, sup: false });
    const owned = await q<{ name: string }>(
      `SELECT proname AS name FROM pg_proc WHERE proowner = 'app_definer'::regrole UNION ALL
       SELECT relname FROM pg_class WHERE relowner = 'app_definer'::regrole UNION ALL
       SELECT nspname FROM pg_namespace WHERE nspowner = 'app_definer'::regrole`,
    );
    expect(owned).toEqual([{ name: "is_member" }]);
    const [t] = await q<Record<string, boolean>>(
      `SELECT has_table_privilege('app_definer','app.memberships','SELECT') AS memberships,
              has_table_privilege('app_definer','app.users','SELECT') AS users,
              has_table_privilege('app_definer','app.companies','SELECT') AS companies,
              has_table_privilege('app_definer','app.roles','SELECT') AS roles,
              has_table_privilege('app_definer','app.memberships','INSERT,UPDATE,DELETE,TRUNCATE') AS writes,
              has_schema_privilege('app_definer','app','CREATE') AS can_create,
              has_schema_privilege('app_definer','auth','USAGE') AS auth`,
    );
    expect(t).toEqual({
      memberships: true,
      users: false,
      companies: false,
      roles: false,
      writes: false,
      can_create: false,
      auth: false,
    });
  });

  it("nobody can connect as app_definer (NOLOGIN, no password)", async () => {
    const { localConnection } = await import("../../scripts/db/lib.mjs");
    const base = localConnection("app_runtime");
    const client = new pg.Client({ ...base, user: "app_definer", password: "anything" });
    await expect(client.connect()).rejects.toThrow();
    await client.end().catch(() => undefined);
  });

  it("a function created by app_owner is NOT executable by PUBLIC (default privileges)", async () => {
    await inRolledBackTx("owner", {}, async (c) => {
      await c.query("CREATE FUNCTION app.zz_probe() RETURNS int LANGUAGE sql AS 'select 1'");
      const { rows } = await c.query(
        "SELECT (SELECT proacl::text FROM pg_proc WHERE proname='zz_probe' AND pronamespace='app'::regnamespace) AS acl",
      );
      expect(rows[0].acl).toBe("{app_owner=X/app_owner}");
      await c.query("CREATE DOMAIN app.zz_dom AS int");
      const t = await c.query("SELECT typacl::text AS acl FROM pg_type WHERE typname='zz_dom'");
      expect(t.rows[0].acl).toBe("{app_owner=U/app_owner}");
    });
  });

  it("every function in app pins nothing dangerous: plpgsql functions set search_path", async () => {
    const rows = await q<{ proname: string }>(
      `SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace JOIN pg_language l ON l.oid=p.prolang
        WHERE n.nspname='app' AND l.lanname='plpgsql' AND (p.proconfig IS NULL OR NOT EXISTS (SELECT 1 FROM unnest(p.proconfig) c WHERE c LIKE 'search_path=%'))`,
    );
    expect(rows).toEqual([]);
  });
});

describe("the migration role is also constrained", () => {
  it("app_owner cannot create roles or databases or read auth.users", async () => {
    await withOwner(async (c) => {
      expect(await tryStatement(c, "CREATE ROLE evil")).toBe("42501");
      expect(await tryStatement(c, "CREATE DATABASE evil")).toMatch(/^(42501|25001)$/);
      expect(await tryStatement(c, "SELECT * FROM auth.users")).toBe("42501");
    });
  });

  it("FORCE'd RLS applies to the owner: with no policy for app_owner it cannot even read the tables", async () => {
    await inRolledBackTx("owner", { userId: "00000000-0000-0000-0000-000000000000" }, async (c) => {
      for (const t of TABLES) {
        const { rows } = await c.query(`SELECT count(*)::int AS n FROM app.${t}`);
        expect(rows[0].n).toBe(0);
      }
    });
  });

  it("app_runtime cannot read the sqlstate-less error path either: unknown relation is 42P01, not a leak", async () => {
    await inRolledBackTx("runtime", {}, async (c) => {
      expect(await tryStatement(c, "SELECT * FROM app.does_not_exist")).toBe("42P01");
    });
    expect(await sqlState(async () => undefined)).toBe("OK");
  });
});

async function withOwner(fn: (c: pg.Client) => Promise<void>): Promise<void> {
  await inRolledBackTx("owner", {}, fn);
}
