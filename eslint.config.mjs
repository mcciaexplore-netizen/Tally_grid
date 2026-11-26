// ESLint flat config (Next.js 16: `next lint` was removed; run `pnpm lint`, i.e. `eslint .`).
//
// Layers:
//   1. Next.js + React + TypeScript recommended rules (eslint-config-next), Prettier-compatible.
//   2. Khata Grid guardrails (local plugin, tools/eslint-plugin-khata):
//        - D-007 (principle): no floating-point money
//        - D-006 (amended):   no tenant ids in business input schemas unless explicitly reviewed
//        - server-only boundary and module boundaries (D-001, modular monolith)
//        - owner-required control: no unsafe raw-SQL APIs
//   All guardrails are verified against THIS configuration by tests/lint/guardrails.test.ts.
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";
import khata from "./tools/eslint-plugin-khata/index.mjs";

const SRC = ["src/**/*.{ts,tsx}"];

/** Files that carry business INPUT schemas (Zod). Company-selection schemas need an explicit review tag. */
const SCHEMA_FILES = [
  "src/modules/**/schema.ts",
  "src/modules/**/*.schema.ts",
  "src/modules/**/schemas/**/*.ts",
  "src/lib/**/*.schema.ts",
];

/** Files that must never be bundled for the browser (convention from docs/architecture.md). */
const SERVER_ONLY_FILES = [
  "src/**/*.server.{ts,tsx}",
  "src/modules/**/repo.ts",
  "src/modules/**/service.ts",
  "src/lib/db/**/*.ts",
];

const restrict = (patterns) => ["error", { patterns }];

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  prettier,

  globalIgnores([".next/**", "out/**", "build/**", "coverage/**", "next-env.d.ts"]),

  // A disable comment that no longer suppresses anything is itself an error (stops stale/blanket disables).
  { linterOptions: { reportUnusedDisableDirectives: "error" } },

  // --- Khata Grid guardrails -------------------------------------------------------------
  {
    files: SRC,
    plugins: { khata },
    rules: {
      "khata/no-float-money": "error",
      "khata/no-server-import-in-client": "error",
      // Owner-required control (execution queue, "Critical security model"): no unsafe raw SQL.
      // Individually reviewed exceptions need `// eslint-disable-next-line no-restricted-syntax -- <reason>`.
      "no-restricted-syntax": [
        "error",
        {
          selector: "Identifier[name=/^\\$(query|execute)RawUnsafe$/]",
          message:
            "Unsafe raw SQL APIs ($queryRawUnsafe / $executeRawUnsafe) are not allowed. Use parameterised queries; a reviewed, narrowly scoped exception needs a disable comment with a reason.",
        },
      ],
    },
  },
  {
    files: SCHEMA_FILES,
    plugins: { khata },
    rules: { "khata/no-tenant-id-in-mutation-schema": "error" },
  },
  {
    files: SERVER_ONLY_FILES,
    ignores: ["**/*.test.{ts,tsx}"],
    plugins: { khata },
    rules: { "khata/require-server-only": "error" },
  },

  // --- Module boundaries (D-001: modular monolith) ----------------------------------------
  // Disjoint file sets so each `no-restricted-imports` block applies cleanly.
  {
    files: ["src/lib/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": restrict([
        {
          group: ["@/modules", "@/modules/**", "@/components", "@/components/**", "@/app", "@/app/**"],
          message: "src/lib is foundational: it must not depend on modules, components or app routes.",
        },
      ]),
    },
  },
  {
    files: ["src/components/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": restrict([
        {
          group: ["@/lib/db", "@/lib/db/**", "@/modules/*/repo", "@/modules/*/service", "@/app", "@/app/**"],
          message:
            "UI components must not import repositories, services, database access or app routes. Receive data as props.",
        },
      ]),
    },
  },
  {
    files: ["src/modules/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": restrict([
        {
          group: ["@/app", "@/app/**", "@/components", "@/components/**"],
          message: "Domain modules must not depend on UI or app routes.",
        },
        {
          group: ["@/modules/*/*"],
          message:
            "Import another module only through its public index (`@/modules/<name>`), never its internals. Use relative imports inside your own module.",
        },
      ]),
    },
  },
  {
    files: ["src/app/**/*.{ts,tsx}", "src/proxy.ts"],
    rules: {
      "no-restricted-imports": restrict([
        {
          group: ["@/modules/*/*"],
          message: "Import a module only through its public index (`@/modules/<name>`), never its internals.",
        },
      ]),
    },
  },
]);
