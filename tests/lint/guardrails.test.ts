/**
 * Verifies the lint guardrails against the PROJECT'S REAL ESLint configuration (eslint.config.mjs).
 * Source snippets are linted under virtual file paths so we also prove WHICH rule applies WHERE.
 *
 * These tests prove the guardrails catch the patterns they claim to catch. They do not prove
 * that no float ever touches money: the money rule is a naming heuristic (see its header).
 */
import path from "node:path";
import { ESLint, type Linter } from "eslint";
import { beforeAll, describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "../..");
let eslint: ESLint;

// ESLint loads Next.js' config, typescript-eslint and the plugins from disk on its FIRST lint call,
// which can take tens of seconds on a slow or busy filesystem. Pay that cold start once, here, with
// its own generous timeout, so no individual test can time out because it happened to run first
// (an intermittent 30 s timeout of the first test was observed before this warm-up was added).
beforeAll(async () => {
  eslint = new ESLint({ cwd: root, overrideConfigFile: path.join(root, "eslint.config.mjs") });
  await eslint.lintText("export {};", { filePath: path.join(root, "src/lib/warmup.ts") });
}, 180_000);

async function lint(code: string, filePath: string): Promise<Linter.LintMessage[]> {
  const [result] = await eslint.lintText(code, { filePath: path.join(root, filePath) });
  const messages = result?.messages ?? [];
  // A snippet that does not even parse would make every "no violation" assertion meaningless.
  expect(messages.filter((m) => m.fatal)).toEqual([]);
  return messages;
}

const only = (messages: Linter.LintMessage[], ruleId: string) => messages.filter((m) => m.ruleId === ruleId);

// ---------------------------------------------------------------------------------------------
describe("khata/no-float-money (D-007 principle)", () => {
  const FILE = "src/modules/ledger/domain/posting.ts";
  const RULE = "khata/no-float-money";

  const violations: Array<[string, string]> = [
    ["parseFloat on an amount", "const total = parseFloat(input.amount);"],
    ["Number() coercion of money", "const totalAmount = Number(form.amount);"],
    ["Number.parseFloat", "const price = Number.parseFloat(raw);"],
    ["multiplication with a price", "const gross = price * 1.18;"],
    ["addition of balances", "const net = balance + debit;"],
    ["compound assignment", "let total = '0'; total += credit;"],
    ["increment of money", "let balance = '0'; balance++;"],
    ["unary plus coercion", "const n = +amount;"],
    ["toFixed on money", "const s = amount.toFixed(2);"],
    ["Math.round on money", "const r = Math.round(total);"],
    ["numeric literal assigned to money", "const price = 99.99;"],
    ["integer literal assigned to money", "const amount = 100;"],
    ["numeric literal in an object", "const line = { debit: 10.5 };"],
    ["number-typed money in an interface", "export interface Line { amount: number }"],
    ["number-typed money parameter", "export function post(amount: number) { return amount; }"],
    ["nullable number money type", "export type T = { balance: number | null };"],
    ["z.number() money field", "const s = z.object({ amount: z.number().min(0) });"],
    ["z.coerce.number() money field", "const s = z.object({ price: z.coerce.number() });"],
  ];

  it.each(violations)("flags: %s", async (_label, code) => {
    expect(only(await lint(code, FILE), RULE).length).toBeGreaterThan(0);
  });

  const allowed: Array<[string, string]> = [
    ["money as a decimal string", 'const amount: string = "10.50";'],
    ["string concatenation with a money name", 'const label = "Total: " + total;'],
    ["Zod decimal-string schema", "const s = z.object({ amount: z.string().regex(/^\\d+(\\.\\d{1,2})?$/) });"],
    ["non-money 'total' words (pages)", "const totalPages: number = 3;"],
    ["non-money count", "const itemCount = rows.length + 1;"],
    ["plain loop counter", "for (let i = 0; i < 3; i++) { void i; }"],
    ["comparison is not arithmetic", "const ok = balance === other;"],
  ];

  it.each(allowed)("does not flag: %s", async (_label, code) => {
    expect(only(await lint(code, FILE), RULE)).toEqual([]);
  });

  it("is also active in React/UI files (not just domain code)", async () => {
    const msgs = await lint("export const x = () => parseFloat(amount);", "src/app/page.tsx");
    expect(only(msgs, RULE).length).toBeGreaterThan(0);
  });

  it("a disable comment WITH a reason suppresses it", async () => {
    const code = [
      "// eslint-disable-next-line khata/no-float-money -- test fixture for a reviewed exception",
      "const price = 99.99;",
    ].join("\n");
    const msgs = await lint(code, FILE);
    expect(only(msgs, RULE)).toEqual([]);
    expect(msgs.filter((m) => /Unused eslint-disable directive/.test(m.message))).toEqual([]);
  });

  it("a stale disable comment is itself an error (no blanket/leftover disables)", async () => {
    const code = ["// eslint-disable-next-line khata/no-float-money -- nothing to suppress", "const a = 1;"].join("\n");
    const msgs = await lint(code, FILE);
    expect(msgs.some((m) => /Unused eslint-disable directive/.test(m.message))).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------
describe("khata/no-tenant-id-in-mutation-schema (D-006 as amended: NOT a blanket ban)", () => {
  const FILE = "src/modules/ledger/schema.ts";
  const RULE = "khata/no-tenant-id-in-mutation-schema";
  const unreviewed = `import { z } from "zod";\nexport const createLedgerInput = z.object({ companyId: z.string(), name: z.string() });`;

  it("flags a tenant id in an ordinary business input schema", async () => {
    const found = only(await lint(unreviewed, FILE), RULE);
    expect(found).toHaveLength(1);
    expect(found[0]?.message).toMatch(/selection hint, never proof of access/);
  });

  it.each([["company_id"], ["tenantId"], ["tenant_id"]])("flags the key %s too", async (key) => {
    const code = `import { z } from "zod";\nexport const s = z.object({ ${key}: z.string() });`;
    expect(only(await lint(code, FILE), RULE)).toHaveLength(1);
  });

  it("allows a REVIEWED company-selection schema (comment above the statement)", async () => {
    const code = [
      'import { z } from "zod";',
      "// tenant-input-reviewed: company selector used for switching; membership re-verified server-side (D-006)",
      "export const selectCompanyInput = z.object({ companyId: z.string() });",
    ].join("\n");
    expect(only(await lint(code, FILE), RULE)).toEqual([]);
  });

  it("allows a reviewed property (comment above the property)", async () => {
    const code = [
      'import { z } from "zod";',
      "export const s = z.object({",
      "  // tenant-input-reviewed: company switcher hint; server verifies membership on every request",
      "  companyId: z.string(),",
      "});",
    ].join("\n");
    expect(only(await lint(code, FILE), RULE)).toEqual([]);
  });

  it("rejects a review tag without a real reason", async () => {
    const code = [
      'import { z } from "zod";',
      "// tenant-input-reviewed: ok",
      "export const s = z.object({ companyId: z.string() });",
    ].join("\n");
    const found = only(await lint(code, FILE), RULE);
    expect(found).toHaveLength(1);
    expect(found[0]?.message).toMatch(/needs a real reason/);
  });

  it("does not flag schemas without tenant ids", async () => {
    const code = `import { z } from "zod";\nexport const s = z.object({ name: z.string(), notes: z.string().optional() });`;
    expect(only(await lint(code, FILE), RULE)).toEqual([]);
  });

  it("is scoped to schema files: the same code elsewhere is not blocked (no blanket ban)", async () => {
    expect(only(await lint(unreviewed, "src/app/page.tsx"), RULE)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------
describe("server-only guardrails", () => {
  const REQUIRE = "khata/require-server-only";
  const NO_CLIENT = "khata/no-server-import-in-client";

  it.each([
    ["repository", "src/modules/ledger/repo.ts"],
    ["service", "src/modules/ledger/service.ts"],
    ["database access", "src/lib/db/client.ts"],
    ["server env", "src/lib/env.server.ts"],
  ])('requires `import "server-only"` in a %s file', async (_what, file) => {
    expect(only(await lint("export const x = 1;", file), REQUIRE)).toHaveLength(1);
    expect(only(await lint('import "server-only";\nexport const x = 1;', file), REQUIRE)).toEqual([]);
  });

  it("does not require it in test files or ordinary modules", async () => {
    expect(only(await lint("export const x = 1;", "src/modules/ledger/repo.test.ts"), REQUIRE)).toEqual([]);
    expect(only(await lint("export const x = 1;", "src/modules/ledger/domain/posting.ts"), REQUIRE)).toEqual([]);
  });

  it.each([
    ['import "server-only";'],
    ['import { env } from "@/lib/env.server";'],
    ['import { db } from "@/lib/db/client";'],
    ['import { q } from "@/modules/ledger/repo";'],
  ])('a "use client" file must not import: %s', async (importLine) => {
    const code = `"use client";\n${importLine}\nexport const W = () => null;`;
    expect(only(await lint(code, "src/components/widget.tsx"), NO_CLIENT)).toHaveLength(1);
  });

  it("does not object when there is no use-client directive, or the import is client-safe", async () => {
    expect(
      only(await lint('import "server-only";\nexport const W = () => null;', "src/app/page.tsx"), NO_CLIENT),
    ).toEqual([]);
    const ok = '"use client";\nimport { Button } from "@/components/ui/button";\nexport const W = () => Button;';
    expect(only(await lint(ok, "src/components/widget.tsx"), NO_CLIENT)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------
describe("module boundaries (D-001: modular monolith)", () => {
  const RULE = "no-restricted-imports";

  it("src/lib may not depend on modules, components or app", async () => {
    expect(only(await lint('import { x } from "@/modules/ledger";\nvoid x;', "src/lib/a.ts"), RULE)).toHaveLength(1);
    expect(only(await lint('import { x } from "@/components/ui/button";\nvoid x;', "src/lib/a.ts"), RULE)).toHaveLength(
      1,
    );
  });

  it("UI components may not import repositories, services or database access", async () => {
    for (const src of ["@/modules/ledger/repo", "@/modules/ledger/service", "@/lib/db/client"]) {
      expect(only(await lint(`import { q } from "${src}";\nvoid q;`, "src/components/a.tsx"), RULE)).toHaveLength(1);
    }
  });

  it("routes must use a module's public index, not its internals", async () => {
    expect(
      only(await lint('import { q } from "@/modules/ledger/repo";\nvoid q;', "src/app/page.tsx"), RULE),
    ).toHaveLength(1);
    expect(only(await lint('import { q } from "@/modules/ledger";\nvoid q;', "src/app/page.tsx"), RULE)).toEqual([]);
  });

  it("modules may not depend on UI/app, and may not reach into another module's internals", async () => {
    const file = "src/modules/ledger/domain/a.ts";
    expect(only(await lint('import { x } from "@/app/page";\nvoid x;', file), RULE)).toHaveLength(1);
    expect(only(await lint('import { x } from "@/components/ui/button";\nvoid x;', file), RULE)).toHaveLength(1);
    expect(only(await lint('import { x } from "@/modules/vouchers/repo";\nvoid x;', file), RULE)).toHaveLength(1);
    expect(only(await lint('import { x } from "@/modules/vouchers";\nvoid x;', file), RULE)).toEqual([]);
    expect(only(await lint('import { y } from "../repo";\nvoid y;', file), RULE)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------
describe("owner-required control: no unsafe raw SQL APIs", () => {
  const RULE = "no-restricted-syntax";

  it.each([["$queryRawUnsafe"], ["$executeRawUnsafe"]])("flags %s", async (api) => {
    const code = `export const f = (db: { ${api}: (s: string) => unknown }) => db.${api}("select 1");`;
    expect(only(await lint(code, "src/modules/ledger/domain/q.ts"), RULE).length).toBeGreaterThan(0);
  });

  it("does not flag the parameterised tagged-template forms", async () => {
    const code =
      "export const f = (db: { $queryRaw: (s: TemplateStringsArray) => unknown }) => db.$queryRaw`select 1`;";
    expect(only(await lint(code, "src/modules/ledger/domain/q.ts"), RULE)).toEqual([]);
  });
});
