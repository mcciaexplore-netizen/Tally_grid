# Khata Grid

A modern, multi-company **accounting and inventory SaaS** inspired by Tally's workflows — India-first (INR, GST, April–March financial year), double-entry at the core, with a beginner-friendly guided interface and Tally-style depth.

> **Status: Phase 0B — Steps A and B complete (baseline `0d5171f`, Next.js scaffold `e14d538`); the app is an application shell only (no database, authentication or accounting). Steps C onward have not started. Mandatory stop after every implementation step (D-025); the execution queue is `prompts.md`.** Approved decisions: D-001 (modular monolith), D-006 (server-side verified identity/tenant, with the owner's amendment), D-007 (exact decimals, principle only — scales/rounding open), D-008 (reversal + replacement corrections), D-013 (Node 24, pnpm, exact pins), D-017 (company = tenant; users in many companies), D-018 (existing Supabase Pro and Vercel Free; no additional spending), D-019 (mandatory development standard), D-021 (private GitHub Free repo), D-025. **All other decisions are proposed and unapproved** — see [docs/decision-audit.md](docs/decision-audit.md) and [docs/decisions.md](docs/decisions.md).

## Key properties
- Full double-entry accounting; every posted voucher balances; exact decimal arithmetic (no floats).
- Draft vs posted vouchers; posted vouchers are immutable; corrections are reversals that preserve audit history.
- Multiple companies and users; role-based permissions; tenant isolation guarded by PostgreSQL row-level security as defence in depth (not a boundary against a compromised application — see [docs/security-design-review.md](docs/security-design-review.md)).
- Reports (Daybook, Ledger, Trial Balance, P&L, Balance Sheet) derive only from posted entries.
- Perpetual inventory and GST (phased; rules validated by a Chartered Accountant before implementation).

## Proposed stack
Next.js · React · TypeScript · Tailwind CSS · shadcn/ui · PostgreSQL · Prisma · Supabase (Postgres + Auth only) · React Hook Form + Zod · Vitest · Playwright · GitHub Actions · Vercel (Mumbai region; the Pro plan needed for commercial use is proposed, not approved — D-018). Review and required changes: [tech.md](tech.md).

## Documentation map
| Document | Purpose |
|---|---|
| [context.md](context.md) | Product scope, personas, invariants (`INV-xx`), glossary, Phase 0 findings |
| [architecture.md](architecture.md) | System design, tenancy, auth, posting engine, security risks, env/secrets, testing, CI/CD, deployment & backup, folder structure |
| [tech.md](tech.md) | Stack verdicts, additions, rejected options, risks, version snapshot |
| [db.md](db.md) | PostgreSQL design: tables, DB-enforced rules, RLS, reporting queries |
| [roadmap.md](roadmap.md) | Phased plan with dependencies and exit criteria |
| [docs/decisions.md](docs/decisions.md) | Decision log (`D-xxx`) and open questions (`Q-xxx`) |
| [docs/DEVELOPMENT_STANDARD.md](docs/DEVELOPMENT_STANDARD.md) | **Mandatory** Vibe Coding → Production-Ready SaaS Build Standard (verbatim, owner-supplied) |
| [docs/phase-0b-plan.md](docs/phase-0b-plan.md) | Execution update (Step A results), documentation review log, Phase 0B plan (steps A–F, walking skeleton, acceptance criteria) |
| [docs/decision-audit.md](docs/decision-audit.md) | Every decision: exact statement, status, recommendation, which step it blocks |
| [docs/security-design-review.md](docs/security-design-review.md) | Threat model for session variables/RLS, session verification, roles, `SECURITY DEFINER`, migration table |
| [docs/templates/feature-spec.md](docs/templates/feature-spec.md) | Per-feature plan/design template (embeds the standard's Definition of Done) |
| [CLAUDE.md](CLAUDE.md) | Binding references to the standard plus project-specific rules for AI-assisted development |

The documents are cross-referenced by ID; if one changes, the others must be updated in the same change.

## Getting started (local development)

**Prerequisites:** Node.js 24 (see `.nvmrc`), pnpm 10.33.x (the version pinned in `packageManager`), git. **No database, Docker or cloud account is needed yet.** `engine-strict` is on, so the wrong Node/pnpm version fails fast.

```bash
pnpm install --frozen-lockfile   # installs exactly what pnpm-lock.yaml pins
pnpm dev                         # http://localhost:3000 (Next.js dev server, Turbopack)
```

| Command | What it does |
|---|---|
| `pnpm dev` / `pnpm build` / `pnpm start` | Development server / production build / production server |
| `pnpm lint` · `pnpm lint:fix` | ESLint (`--max-warnings 0`) including the project guardrails |
| `pnpm typecheck` | `next typegen && tsc --noEmit` (strict TypeScript) |
| `pnpm format` · `pnpm format:check` | Prettier (docs, generated shadcn components and the vendored stylesheet are excluded) |
| `pnpm test` · `pnpm test:watch` | Vitest unit tests and the lint-guardrail tests |
| `pnpm verify` | **Local quality gate** — format:check, lint, typecheck, test, build. Run before every commit; never merge on red. |

**Environment variables:** none are required yet. `.env.example` is the template (placeholders only); real values go in untracked `.env.local`. Validated variables arrive with queue item Q3.

**Project layout (src/ is the application)**
```
src/app/                 Next.js App Router: layout, pages, route handlers (api/health)
src/components/ui/       shadcn/ui components (generated; formatted exactly as upstream)
src/lib/                 shared foundation code (utils.ts); must not import modules/components/app
src/modules/             (future) domain modules; import each other only via their public index
tests/lint/              tests that run the real ESLint config against bad/good code
tools/eslint-plugin-khata/  local lint rules (money, tenant-id input, server-only)
docs/                    decisions, standard, plans, security review, runbooks
```

**Guardrails enforced by `pnpm lint`** (each verified by `tests/lint/guardrails.test.ts`; they catch common mistakes and are not proofs of correctness):
- no floating-point money — naming heuristic (D-007; the `Money` module in a later step is the real protection);
- no tenant id in business input schemas unless explicitly reviewed — a legitimate company selector is allowed (D-006 as amended);
- `server-only` required for repositories/services/DB/server-env files, and `"use client"` files may not import them;
- module boundaries (D-001) and no `$queryRawUnsafe` / `$executeRawUnsafe`.

**Dependency policy:** every dependency is an exact version; `pnpm-lock.yaml` is committed; pnpm refuses package versions published less than 7 days ago (`minimumReleaseAge`); dependency install scripts do not run (allow-list is empty and reviewed in `pnpm-workspace.yaml`). Add a dependency with `pnpm add <name>@<exact version>`, check its publish date and licence, and run `pnpm audit` and `pnpm verify`.

**Adding a shadcn/ui component:** `pnpm dlx shadcn@4.23.0 add <component>` (pinned, not installed as a dependency). Review the generated files and any dependency it adds before committing. The CLI package is deliberately not a dependency; its stylesheet is vendored in `src/app/shadcn-tailwind.css` (see its header).

## Security
Do not commit secrets. Report vulnerabilities privately to the maintainers (contact process to be defined in Phase 0B Step A).
