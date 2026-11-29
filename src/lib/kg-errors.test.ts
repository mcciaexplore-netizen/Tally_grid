import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { KG_MESSAGES, kgTokenOf, refused } from "./kg-errors";
import { PERMISSIONS, SYSTEM_ROLES, covers, isPermission } from "./permissions";

describe("kgTokenOf", () => {
  it("finds a token in the shapes Prisma wraps database errors in", () => {
    expect(kgTokenOf(new Error("Raw query failed. Code: `P0001`. Message: `ERROR: kg_forbidden`"))).toBe(
      "kg_forbidden",
    );
    expect(kgTokenOf({ message: "x", meta: { code: "42501", message: "kg_fy_overlap" } })).toBe("kg_fy_overlap");
    expect(kgTokenOf({ message: "outer", cause: { message: "inner kg_last_owner" } })).toBe("kg_last_owner");
    expect(kgTokenOf("kg_conflict")).toBe("kg_conflict");
  });

  it("prefers the most specific token and ignores unknown ones and non-errors", () => {
    expect(kgTokenOf(new Error("kg_invalid_name"))).toBe("kg_invalid_name");
    expect(kgTokenOf(new Error("kg_something_new"))).toBeNull();
    expect(kgTokenOf(new Error("connection refused"))).toBeNull();
    for (const v of [null, undefined, 5, {}, []]) expect(kgTokenOf(v)).toBeNull();
  });

  it("survives cyclic errors", () => {
    const a: { message: string; cause?: unknown } = { message: "a" };
    a.cause = a;
    expect(kgTokenOf(a)).toBeNull();
  });

  it("a user-facing message never contains database text or the token name", () => {
    for (const [token, message] of Object.entries(KG_MESSAGES)) {
      expect(message, token).not.toMatch(/kg_|sql|postgres|constraint|violat/i);
    }
    expect(refused("kg_forbidden")).toEqual({ ok: false, token: "kg_forbidden", error: KG_MESSAGES.kg_forbidden });
  });

  it("every kg_* token RAISED by a migration has a message (a new token without one fails here)", () => {
    const dir = path.resolve(__dirname, "../../prisma/migrations");
    const raised = new Set<string>();
    for (const d of readdirSync(dir, { withFileTypes: true }).filter((x) => x.isDirectory())) {
      const sql = readFileSync(path.join(dir, d.name, "migration.sql"), "utf8");
      for (const m of sql.matchAll(/RAISE EXCEPTION '(kg_[a-z_]+)'/g)) raised.add(m[1]!);
    }
    expect(raised.size).toBeGreaterThan(15);
    // kg_audit_append_only is raised to administrators and the migration role, never shown to a user
    const missing = [...raised].filter((t) => !(t in KG_MESSAGES) && t !== "kg_audit_append_only");
    expect(missing).toEqual([]);
  });
});

describe("permissions helpers", () => {
  it("isPermission and covers", () => {
    expect(isPermission("fy.unlock")).toBe(true);
    expect(isPermission("fy.delete")).toBe(false);
    expect(isPermission(5)).toBe(false);
    expect(covers(["a", "b"], ["a"])).toBe(true);
    expect(covers(["a"], ["a", "b"])).toBe(false);
    expect(covers([], [])).toBe(true);
  });
  it("every system role holds only catalogue permissions, with no duplicates", () => {
    for (const [name, perms] of Object.entries(SYSTEM_ROLES)) {
      expect(
        perms.every((p) => PERMISSIONS.includes(p)),
        name,
      ).toBe(true);
      expect(new Set(perms).size, name).toBe(perms.length);
    }
  });
});
