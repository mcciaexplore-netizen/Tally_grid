# Khata Grid

A modern, multi-company **accounting and inventory SaaS** inspired by Tally's workflows — India-first (INR, GST, April–March financial year), double-entry at the core, with a beginner-friendly guided interface and Tally-style depth.

> **Status: Phase 0B — Step A (source control) complete (baseline `0d5171f`, closeout `75d97c3`); no application code exists; Step B has not started. Mandatory stop after every implementation step (D-025); the execution queue is `prompts.md` (saved as `prompts (2).md`).** Approved decisions: D-001 (modular monolith), D-006 (server-side verified identity/tenant, with the owner's amendment), D-007 (exact decimals, principle only — scales/rounding open), D-008 (reversal + replacement corrections), D-013 (Node 24, pnpm, exact pins), D-017 (company = tenant; users in many companies), D-018 (existing Supabase Pro and Vercel Free; no additional spending), D-019 (mandatory development standard), D-021 (private GitHub Free repo), D-025. **All other decisions are proposed and unapproved** — see [docs/decision-audit.md](docs/decision-audit.md) and [docs/decisions.md](docs/decisions.md).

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

## Getting started
Not yet applicable — the application is scaffolded in Phase 0B Step B, which has not been authorised yet. Setup instructions are added here as each step completes.

## Security
Do not commit secrets. Report vulnerabilities privately to the maintainers (contact process to be defined in Phase 0B Step A).
