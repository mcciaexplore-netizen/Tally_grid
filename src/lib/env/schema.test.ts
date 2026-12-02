import { describe, expect, it } from "vitest";
import { EnvValidationError, checkPublicEnvNames, isAuthApiUrl, isRuntimeDatabaseUrl, parseServerEnv } from "./schema";

const SENTINEL = "s3cr3t-SENTINEL-value-9f2c";
const DB_URL = "postgresql://app_runtime:pw-not-real@127.0.0.1:54322/postgres";
const AUTH_URL = "http://127.0.0.1:54321";
const BASE = { DATABASE_URL: DB_URL, AUTH_API_URL: AUTH_URL };

function problems(source: Record<string, string | undefined>) {
  try {
    parseServerEnv(source);
  } catch (error) {
    expect(error).toBeInstanceOf(EnvValidationError);
    return (error as EnvValidationError).issues;
  }
  throw new Error("expected EnvValidationError");
}

describe("parseServerEnv", () => {
  it("accepts a minimal valid environment and freezes the result", () => {
    const env = parseServerEnv({ ...BASE, NODE_ENV: "production" });
    expect(env).toEqual({
      NODE_ENV: "production",
      LOG_LEVEL: "info",
      DATABASE_URL: DB_URL,
      AUTH_API_URL: AUTH_URL,
      SUPABASE_PUBLISHABLE_KEY: undefined,
      INVITATION_DELIVERY: "disabled", // safe default: nothing is sent (D-039)
      APP_ORIGIN: undefined,
      LOG_RETENTION_DAYS: 800,
    });
    expect(Object.isFrozen(env)).toBe(true);
  });

  it.each([
    ["production", "info"],
    ["development", "debug"],
    ["test", "silent"],
  ] as const)("defaults LOG_LEVEL for %s to %s", (nodeEnv, level) => {
    expect(parseServerEnv({ ...BASE, NODE_ENV: nodeEnv }).LOG_LEVEL).toBe(level);
  });

  it("an explicit LOG_LEVEL wins over the default", () => {
    expect(parseServerEnv({ ...BASE, NODE_ENV: "production", LOG_LEVEL: "error" }).LOG_LEVEL).toBe("error");
  });

  it("passes the optional publishable key through", () => {
    expect(
      parseServerEnv({ ...BASE, NODE_ENV: "test", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x" })
        .SUPABASE_PUBLISHABLE_KEY,
    ).toBe("sb_publishable_x");
  });

  it("NODE_ENV, DATABASE_URL and AUTH_API_URL are required: production never guesses", () => {
    expect(
      problems({})
        .map((i) => `${i.name}:${i.problem}`)
        .sort(),
    ).toEqual(["AUTH_API_URL:missing", "DATABASE_URL:missing", "NODE_ENV:missing"]);
  });

  it("empty and whitespace-only values count as unset", () => {
    expect(problems({ ...BASE, NODE_ENV: "" })).toEqual([{ name: "NODE_ENV", problem: "missing" }]);
    expect(problems({ ...BASE, NODE_ENV: "   " })).toEqual([{ name: "NODE_ENV", problem: "missing" }]);
    expect(problems({ NODE_ENV: "test", DATABASE_URL: " ", AUTH_API_URL: AUTH_URL })).toEqual([
      { name: "DATABASE_URL", problem: "missing" },
    ]);
    expect(parseServerEnv({ ...BASE, NODE_ENV: "production", LOG_LEVEL: "  " }).LOG_LEVEL).toBe("info");
  });

  it("rejects invalid enum values by name, and is case-sensitive", () => {
    expect(problems({ ...BASE, NODE_ENV: "staging" })).toEqual([{ name: "NODE_ENV", problem: "invalid" }]);
    expect(problems({ ...BASE, NODE_ENV: "Production" })).toEqual([{ name: "NODE_ENV", problem: "invalid" }]);
    expect(problems({ ...BASE, NODE_ENV: "production", LOG_LEVEL: "verbose" })).toEqual([
      { name: "LOG_LEVEL", problem: "invalid" },
    ]);
  });

  it("reports every problem at once", () => {
    const issues = problems({
      NODE_ENV: "x",
      LOG_LEVEL: "y",
      NEXT_PUBLIC_FOO: "1",
      DATABASE_URL: "nope",
      AUTH_API_URL: "ftp://x",
    });
    expect(issues.map((i) => i.name).sort()).toEqual([
      "AUTH_API_URL",
      "DATABASE_URL",
      "LOG_LEVEL",
      "NEXT_PUBLIC_FOO",
      "NODE_ENV",
    ]);
  });

  it("NEVER echoes a value in the error message (a secret pasted in the wrong variable)", () => {
    const sources = [
      { ...BASE, NODE_ENV: SENTINEL },
      { ...BASE, NODE_ENV: "production", LOG_LEVEL: SENTINEL },
      { ...BASE, NODE_ENV: "production", NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY: SENTINEL },
      { ...BASE, NODE_ENV: "production", NEXT_PUBLIC_ANYTHING: SENTINEL },
      // an OWNER/admin connection string must be rejected without printing its password
      { ...BASE, NODE_ENV: "production", DATABASE_URL: `postgresql://postgres:${SENTINEL}@127.0.0.1:5432/postgres` },
      { ...BASE, NODE_ENV: "production", DATABASE_URL: `not a url ${SENTINEL}` },
      { ...BASE, NODE_ENV: "production", AUTH_API_URL: `http://user:${SENTINEL}@127.0.0.1:9999` },
    ];
    for (const source of sources) {
      try {
        parseServerEnv(source);
        throw new Error("expected failure");
      } catch (error) {
        const e = error as EnvValidationError;
        expect(e).toBeInstanceOf(EnvValidationError);
        expect(e.message).not.toContain(SENTINEL);
        expect(JSON.stringify(e.issues)).not.toContain(SENTINEL);
        expect(String(e.stack)).not.toContain(SENTINEL);
      }
    }
  });

  it("ignores unrelated variables (PATH etc.)", () => {
    expect(parseServerEnv({ ...BASE, NODE_ENV: "test", PATH: "/usr/bin", HOME: "/root" }).NODE_ENV).toBe("test");
  });
});

describe("DATABASE_URL must be the restricted runtime role (AC-E7, D-031)", () => {
  it.each([
    "postgresql://app_runtime:pw@127.0.0.1:5432/postgres",
    "postgres://app_runtime:pw@db.example.com:6543/postgres?sslmode=require",
    "postgresql://app_runtime.abcdefghijklmnop:pw@aws-0-ap-south-1.pooler.supabase.com:6543/postgres", // hosted pooler user
    "postgresql://app_runtime:p%40ss%2Fword@127.0.0.1:5432/postgres", // percent-encoded password
  ])("accepts %s", (url) => {
    expect(isRuntimeDatabaseUrl(url)).toBe(true);
  });

  it.each([
    ["owner role", "postgresql://app_owner:pw@127.0.0.1:5432/postgres"],
    ["platform admin", "postgresql://postgres:pw@127.0.0.1:5432/postgres"],
    ["superuser", "postgresql://supabase_admin:pw@127.0.0.1:5432/postgres"],
    ["no user", "postgresql://127.0.0.1:5432/postgres"],
    ["look-alike user", "postgresql://app_runtime_admin:pw@127.0.0.1:5432/postgres"],
    ["prefix trick", "postgresql://xapp_runtime:pw@127.0.0.1:5432/postgres"],
    ["no database", "postgresql://app_runtime:pw@127.0.0.1:5432"],
    ["wrong scheme", "mysql://app_runtime:pw@127.0.0.1:3306/db"],
    ["not a url", "app_runtime"],
    ["malformed escape", "postgresql://app_runtime%ZZ:pw@127.0.0.1:5432/postgres"],
    ["empty", ""],
  ])("rejects %s", (_name, url) => {
    expect(isRuntimeDatabaseUrl(url)).toBe(false);
  });

  it("an owner connection string makes boot fail with the variable name only", () => {
    expect(
      problems({ ...BASE, NODE_ENV: "production", DATABASE_URL: "postgresql://app_owner:pw@127.0.0.1:5432/postgres" }),
    ).toEqual([{ name: "DATABASE_URL", problem: "invalid" }]);
  });
});

describe("AUTH_API_URL", () => {
  it.each(["http://127.0.0.1:54321", "https://abcdefgh.supabase.co/auth/v1", "https://auth.example.com"])(
    "accepts %s",
    (u) => {
      expect(isAuthApiUrl(u)).toBe(true);
    },
  );
  it.each(["", "127.0.0.1:54321", "ftp://x.example.com", "javascript:alert(1)", "http://user:pw@127.0.0.1:9999"])(
    "rejects %j",
    (u) => {
      expect(isAuthApiUrl(u)).toBe(false);
    },
  );
});

describe("browser-exposure guard (INV-10)", () => {
  it.each([
    "NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY",
    "NEXT_PUBLIC_DATABASE_URL",
    "NEXT_PUBLIC_JWT_SECRET",
    "NEXT_PUBLIC_API_KEY",
    "NEXT_PUBLIC_APIKEY",
    "NEXT_PUBLIC_DB_PASSWORD",
    "next_public_private_thing".toUpperCase(),
  ])("%s is forbidden_public", (name) => {
    expect(checkPublicEnvNames({ [name]: "x" })).toEqual([{ name, problem: "forbidden_public" }]);
  });

  it("any NEXT_PUBLIC_ variable that is not declared is rejected until reviewed", () => {
    expect(checkPublicEnvNames({ NEXT_PUBLIC_APP_NAME: "x" })).toEqual([
      { name: "NEXT_PUBLIC_APP_NAME", problem: "undeclared_public" },
    ]);
  });

  it("non-public names are not this guard's business", () => {
    expect(checkPublicEnvNames({ DATABASE_URL: "x", SERVICE_ROLE_KEY: "y", LOG_LEVEL: "info" })).toEqual([]);
  });

  it("a forbidden public name makes boot fail even when everything else is valid", () => {
    expect(problems({ ...BASE, NODE_ENV: "production", NEXT_PUBLIC_SECRET: "x" })).toEqual([
      { name: "NEXT_PUBLIC_SECRET", problem: "forbidden_public" },
    ]);
  });
});
