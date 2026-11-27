import { describe, expect, it } from "vitest";
import { EnvValidationError, checkPublicEnvNames, parseServerEnv } from "./schema";

const SENTINEL = "s3cr3t-SENTINEL-value-9f2c";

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
    const env = parseServerEnv({ NODE_ENV: "production" });
    expect(env).toEqual({ NODE_ENV: "production", LOG_LEVEL: "info" });
    expect(Object.isFrozen(env)).toBe(true);
  });

  it.each([
    ["production", "info"],
    ["development", "debug"],
    ["test", "silent"],
  ] as const)("defaults LOG_LEVEL for %s to %s", (nodeEnv, level) => {
    expect(parseServerEnv({ NODE_ENV: nodeEnv }).LOG_LEVEL).toBe(level);
  });

  it("an explicit LOG_LEVEL wins over the default", () => {
    expect(parseServerEnv({ NODE_ENV: "production", LOG_LEVEL: "error" }).LOG_LEVEL).toBe("error");
  });

  it("NODE_ENV is required: production never guesses", () => {
    expect(problems({})).toEqual([{ name: "NODE_ENV", problem: "missing" }]);
  });

  it("empty and whitespace-only values count as unset", () => {
    expect(problems({ NODE_ENV: "" })).toEqual([{ name: "NODE_ENV", problem: "missing" }]);
    expect(problems({ NODE_ENV: "   " })).toEqual([{ name: "NODE_ENV", problem: "missing" }]);
    expect(parseServerEnv({ NODE_ENV: "production", LOG_LEVEL: "  " }).LOG_LEVEL).toBe("info");
  });

  it("rejects invalid enum values by name, and is case-sensitive", () => {
    expect(problems({ NODE_ENV: "staging" })).toEqual([{ name: "NODE_ENV", problem: "invalid" }]);
    expect(problems({ NODE_ENV: "Production" })).toEqual([{ name: "NODE_ENV", problem: "invalid" }]);
    expect(problems({ NODE_ENV: "production", LOG_LEVEL: "verbose" })).toEqual([
      { name: "LOG_LEVEL", problem: "invalid" },
    ]);
  });

  it("reports every problem at once", () => {
    const issues = problems({ NODE_ENV: "x", LOG_LEVEL: "y", NEXT_PUBLIC_FOO: "1" });
    expect(issues.map((i) => i.name).sort()).toEqual(["LOG_LEVEL", "NEXT_PUBLIC_FOO", "NODE_ENV"]);
  });

  it("NEVER echoes a value in the error message (a secret pasted in the wrong variable)", () => {
    for (const source of [
      { NODE_ENV: SENTINEL },
      { NODE_ENV: "production", LOG_LEVEL: SENTINEL },
      { NODE_ENV: "production", NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY: SENTINEL },
      { NODE_ENV: "production", NEXT_PUBLIC_ANYTHING: SENTINEL },
    ]) {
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
    expect(parseServerEnv({ NODE_ENV: "test", PATH: "/usr/bin", HOME: "/root" }).NODE_ENV).toBe("test");
  });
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
    expect(problems({ NODE_ENV: "production", NEXT_PUBLIC_SECRET: "x" })).toEqual([
      { name: "NEXT_PUBLIC_SECRET", problem: "forbidden_public" },
    ]);
  });
});
