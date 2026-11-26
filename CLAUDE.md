# CLAUDE.md — Khata Grid

## 0. Mandatory development standard
**[docs/DEVELOPMENT_STANDARD.md](docs/DEVELOPMENT_STANDARD.md) — "Vibe Coding → Production-Ready SaaS Build Standard" — is mandatory for every application, module, feature, integration and release in this repository (D-019).** It is binding *in full and as written*:
- §1 Plan & Design, §2 Build, §3 Secure & Strengthen, §4 Test, Ship & Maintain;
- **§5 Definition of Done** — the checklist in the standard *is* this project's Definition of Done. It is embedded verbatim in every feature spec ([docs/templates/feature-spec.md](docs/templates/feature-spec.md)) and ticked **with evidence**. Do not use a condensed or paraphrased copy;
- **§6 Production Release Checklist** — gates Phase 6 (roadmap);
- **§7 Claude Code Working Rules** — all twelve apply to you; re-read them at the start of each phase.
If anything in this file or any other document conflicts with the standard, the standard wins; raise the conflict. The standard may only be changed by the owner.

Before substantial work read the execution queue `prompts.md` (saved as `prompts (2).md`), [README.md](README.md), [context.md](context.md), [architecture.md](architecture.md), [tech.md](tech.md), [db.md](db.md), [roadmap.md](roadmap.md) and [docs/decisions.md](docs/decisions.md). IDs: `INV-xx` invariants (context.md), `D-xxx` decisions and `Q-xxx` open questions (decisions.md).

## 1. Scope notes
- The parent folder (`..` relative to this repository) contains unrelated projects and a `CLAUDE.md`/`AGENTS.md` for a different app (`vedaai`). Ignore its project-specific content; never import from or edit anything outside this folder.
- **Next.js documentation rule:** Next.js in this repo may differ from your training data. Before writing any Next.js application code, read the relevant guide in `node_modules/next/dist/docs/` and heed deprecation notices. (When `create-next-app` generates an `AGENTS.md` containing this rule, reference it from here with `@AGENTS.md` rather than duplicating it.)

## 2. Current phase
**Phase 0B.** Step A (source control) is **complete** (branch `main`; baseline commit `0d5171f`, closeout commit `75d97c3`). **Step B has not started.** The execution queue is `prompts.md` (currently saved as `prompts (2).md`): read it at the start of every session, execute **only the first item whose status is READY**, report with its completion-report format, and **stop** until the owner says `APPROVE NEXT STEP`. **Mandatory stop after every implementation step (D-025).** Do not scaffold, install dependencies, start the database, touch Supabase/Vercel/GitHub resources, configure remotes or push, or commit unless the owner has asked for it. The owner's approvals are **only** D-001, D-006 (with the owner's amendment), D-007 (principle only), D-008, D-013, D-017, D-018 (existing Supabase Pro and Vercel Free; no additional spending), D-019, D-021 and D-025; **all other decisions are Proposed and not approved** ([docs/decision-audit.md](docs/decision-audit.md)). Security-sensitive design: [docs/security-design-review.md](docs/security-design-review.md); open security decisions SD-01…SD-12 are in [docs/decisions.md](docs/decisions.md) Part E.

## 3. Project hard rules (in addition to the standard)
1. **No accounting, GST or valuation logic from assumptions.** If a rule is not specified in the docs, raise a `Q-xxx`; a Chartered Accountant validates domain rules. Unresolved: Q-002, Q-003, Q-005, Q-006, Q-017 — do not invent rules for them.
2. **Never use JavaScript floating point for money or quantity:** `numeric` in the DB, decimal strings on the wire, `Decimal` via the single `Money` module. No `parseFloat`, `Number()`, or `+ - * /` on monetary values.
3. **Never trust a `company_id`** (or user id, role, ownership) from the client. Identity and tenant are derived server-side from a *verified* session (`withUser()` / `withTenant()`, D-024); a browser-supplied company id is only a **selection/request hint**, never proof of access: every tenant-scoped operation authenticates the user, re-verifies current membership and permission from trusted server-side data, and establishes tenant context inside the transaction (D-006 as approved). Ordinary business-mutation schemas must not carry tenant ids unless that specific schema is explicitly reviewed and the server re-verifies membership; there is **no blanket ban** on a legitimate company-selection input. Tenant = one company (D-017). **Row-level security with session variables is a guardrail against application mistakes, not a boundary against SQL injection or a compromised app** — never describe it as an absolute guarantee ([docs/security-design-review.md](docs/security-design-review.md) §2).
4. **No privileged credential in the browser:** only `NEXT_PUBLIC_*` values reach the client; DB credentials and secret/service keys are server-only; never commit `.env*` except `.env.example`.
5. App tables live in schema `app`; no Supabase Data API / `supabase-js` data access; the runtime DB role is `app_runtime` (non-owner, no RLS bypass).
6. Invariants are enforced in the database first (constraints, triggers, RLS), then in code. Never weaken a trigger/policy to make a test pass.
7. **Posted vouchers are never edited in place.** Corrections = reversal voucher + replacement voucher; the original and its audit history are preserved. Drafts are editable before posting (D-008).
8. Reports read posted entries only (INV-02, INV-09).
9. No microservices or extra infrastructure without a decision-log entry.
10. Spreadsheets are import/export only, never the database.
11. Pin exact versions of critical packages; never `@latest` blindly (Prisma CLI `latest` is a release candidate — D-003).
12. **No paid service, plan or add-on is purchased, upgraded or enabled without the owner's explicit approval (D-018).** Propose it with a vendor-verified price and wait. No deployment to paid or production infrastructure.
13. Never send the user's personal or business details to external services.
14. Tests for database behaviour run against real PostgreSQL; authentication in the walking skeleton and E2E tests is real (no fake auth, no mocked DB access).

## 4. Execution protocol (owner's Phase 0B rules)
Before each substantial step: explain what will change · identify risks and dependencies · state acceptance criteria. After each step: changed files · migrations · tests **actually executed** with results · acceptance criteria met/unmet · security observations · unresolved decisions · what was **not** verified · documentation updated (and the decision log when architecture, schema or business rules change). **Then stop and wait for explicit approval (D-025).** If a decision is unclear, **stop and ask**.

## 5. Commands
None yet — populated as Phase 0B steps are completed (install, dev, lint, typecheck, test, test:db, e2e, migrate).
