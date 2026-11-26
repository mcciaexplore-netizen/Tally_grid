# Khata Grid

A modern, multi-company **accounting and inventory SaaS** inspired by Tally's workflows — India-first (INR, GST, April–March financial year), double-entry at the core, with a beginner-friendly guided interface and Tally-style depth.

> **Status: Phase 0B — plan accepted; Step A (source control) done; no application code exists yet. Step B onward awaits owner approval.** Approved so far: tenant = one company, users in many companies with switching, no firm layer in the MVP (D-017) · posted vouchers corrected by reversal + replacement, drafts editable (D-008) · no paid services without approval (D-018) · the development standard is mandatory (D-019). Decision status (Accepted / Proposed / Open) is tracked in [docs/decisions.md](docs/decisions.md); hosting (D-012) is still pending. Plan: [docs/phase-0b-plan.md](docs/phase-0b-plan.md). GitHub setup (owner-performed): [docs/runbooks/github-setup.md](docs/runbooks/github-setup.md).

## Key properties
- Full double-entry accounting; every posted voucher balances; exact decimal arithmetic (no floats).
- Draft vs posted vouchers; posted vouchers are immutable; corrections are reversals that preserve audit history.
- Multiple companies and users; role-based permissions; tenant isolation enforced by PostgreSQL itself.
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
| [docs/phase-0b-plan.md](docs/phase-0b-plan.md) | Documentation review log + Phase 0B execution plan (steps A–F, walking skeleton, acceptance criteria) |
| [docs/templates/feature-spec.md](docs/templates/feature-spec.md) | Per-feature plan/design template (embeds the standard's Definition of Done) |
| [CLAUDE.md](CLAUDE.md) | Binding references to the standard plus project-specific rules for AI-assisted development |

The documents are cross-referenced by ID; if one changes, the others must be updated in the same change.

## Getting started
Not yet applicable — the application is scaffolded in Phase 0B after the owner approves the plan. Setup instructions are added here as each step completes.

## Security
Do not commit secrets. Report vulnerabilities privately to the maintainers (contact process to be defined in Phase 0B Step A).
