# Technology Stack Review

> Status: **PROPOSED (revised in Phase 0B planning)**. Versions below were observed on the npm registry on **2026-11-26** and are **not yet chosen** — exact versions are pinned in Phase 0B Step B after reading changelogs and the version-matched docs. Governing standard: [DEVELOPMENT_STANDARD.md](docs/DEVELOPMENT_STANDARD.md). Decisions: [docs/decisions.md](docs/decisions.md).

## 1. Verdict on the proposed stack
| Proposed | Verdict | Change / condition |
|---|---|---|
| Next.js + TypeScript | **Keep** | Latest observed 16.4.6. Next 16 conventions differ from older releases → read `node_modules/next/dist/docs/` before writing code. TypeScript 7.0.2 is `latest` (new major): don't adopt until the toolchain is verified (D-013). |
| React | **Keep** | 19.x (observed 19.3.1); use the version Next pins. |
| Tailwind CSS | **Keep** | v4 (observed 4.3.5). |
| shadcn/ui | **Keep** | Components are copied into the repo (we own and audit them). Add a dense data-grid approach for voucher entry (see §3). |
| PostgreSQL | **Keep (source of truth)** | Invariants live in the DB (D-002). Needs extensions `btree_gist` (FY overlap), `citext`. |
| Prisma ORM | **Keep, with constraints** | Pin the same stable 7.10.x for `prisma`/`@prisma/client`/`@prisma/adapter-pg`; npm `latest` for the CLI is **8.0.0-rc.35 (release candidate)**. Prisma can't express CHECKs, triggers, RLS, grants → SQL-first migrations; `$queryRaw` for reports. Escape hatch: Kysely for reporting (D-003). |
| Supabase (infra + auth) | **Keep, narrowed** | Use as managed Postgres + Auth **only**; app tables in unexposed `app` schema; no Data API / `supabase-js` data access; Mumbai region (D-004, D-012). |
| React Hook Form + Zod | **Keep** | Zod 4.x. Money fields are **strings** validated by a decimal Zod type; server re-validates everything (never trust client validation). |
| Vitest + Playwright | **Keep** | Add: real-Postgres integration tests, `fast-check` property tests (D-014). |
| GitHub + CI/CD | **Keep** | Add gitleaks, CodeQL, dependency review, protected environments. |
| Vercel | **Keep, with condition** | Hobby is non-commercial only → **Pro required** for a commercial SaaS — *not approved; requires explicit owner approval (D-018)*. Pin function region `bom1` (default is `iad1`). Serverless + pooled DB connections need care (below). |

## 2. Additions (small, justified)
| Addition | Why |
|---|---|
| `decimal.js` (via `Prisma.Decimal`) behind a `Money` module | Exact decimal arithmetic (D-007). `big.js` is an alternative; one library only. |
| `fast-check` | Property tests for balance/rounding invariants. |
| `@prisma/adapter-pg` / `pg` | Required driver adapter in Prisma 7. |
| `server-only` | Compile-time guard against importing server code/secrets into client bundles. |
| `pino` (or Vercel logger) + Sentry | Structured, redacted logs and error monitoring. |
| `eslint-plugin-boundaries` (or equivalent) | Enforce module boundaries (D-001). |
| gitleaks **CLI** (not `gitleaks-action`), `pnpm audit`, Dependabot | Secret/vuln scanning with no licence/spend. `gitleaks-action` v2 needs a licence key for organisation repos. Dependabot availability on private free repos to be confirmed. |
| CodeQL | **Only when D-021 allows:** free for public repositories; private repositories need a paid GitHub Code Security licence (verified 2026-11-26). The workflow is authored but not enabled under option B. |
| Supabase CLI (pinned devDependency) | Local Postgres + Auth stack in Docker for dev, integration and E2E tests (D-020); needs Docker (docs recommend ≥ 7 GB RAM). |
| `age` (CLI) in backup workflow | Encrypt off-platform dumps. |
| Playwright + axe | E2E and accessibility checks. |

## 3. Deliberately **not** adopted (YAGNI / risk)
Microservices, Kafka/queues, Redis, GraphQL, tRPC (Server Actions + typed services suffice), Supabase Realtime/Storage/Edge Functions, ORM-level "multi-tenant" magic as the only isolation, any spreadsheet-as-database, stored/denormalised balance tables (until measured). Background jobs: none in MVP (Vercel Cron or `pg_cron` later, Phase 6, if needed).

## 4. Known technical risks & mitigations
| Risk | Mitigation |
|---|---|
| Serverless connection exhaustion | Pooled `DATABASE_URL` (transaction mode) for runtime; direct/session connection only for migrations; small per-instance pool; statement timeout. |
| Transaction-mode pooling vs session state | Only transaction-local `set_config(..., true)`; never `SET` at session level; no advisory session locks. |
| Prisma interactive transactions + RLS context | The `withUser()`/`withTenant()` helpers (D-024) wrap every use case in one interactive transaction; tested for context leakage between requests (concurrent-request test). Prisma's own RLS extension is described by community as not production-ready — we use our own minimal, tested helper. |
| Prisma 7/8 churn | Exact pins; upgrade only via a dedicated PR with full DB test suite. |
| Prisma schema vs hand-written SQL drift | CI applies migrations to empty DB, runs `prisma migrate diff`, and runs invariant tests. |
| Next.js 16 behavioural changes (caching, request APIs, middleware naming) | Follow bundled docs; never code from memory of earlier majors. |
| Heavy reports in serverless time limits | SQL aggregation, date-bounded + paginated, indexes company-first; revisit with worker only if measured. |
| Dense accounting UX in a web app | Keyboard-first entry grid designed in the Phase 1C prototype; accessibility checks; mobile-friendly read views first. |
| Supabase direct DB host may be IPv6-only on some plans | Verify when setting up CI; use session pooler for CI migrations if needed. |

## 5. Local development environment
Observed 2026-11-26: Node 24.12.0, npm 11.6.2, pnpm 10.33.0, git (global identity configured), GitHub CLI installed but **not logged in**, **Docker 29.9.2 running**. Not installed: `psql`, Supabase CLI. Plan (D-020): Supabase CLI as a pinned devDependency runs the local Postgres + Auth stack in Docker; `psql` is used inside the container. pnpm 10 does not run dependency build scripts unless allow-listed (`onlyBuiltDependencies`) — each allow-listed package is reviewed.

## 6. Version snapshot (informational, 2026-11-26)
next 16.4.6 · react 19.3.1 · typescript 7.0.2 (latest tag) · prisma CLI `latest` 8.0.0-rc.35 / `prev` 7.10.1 · @prisma/client 7.10.1 · @prisma/adapter-pg 7.10.1 · @supabase/supabase-js 2.119.2 · @supabase/ssr 0.12.7 · tailwindcss 4.3.5 · zod 4.6.7 · react-hook-form 7.92.0 · vitest 5.1.2 · @playwright/test 1.65.1 · decimal.js 10.6.0 · pg 8.23.1 · shadcn 4.23.1 · @tanstack/react-query 5.108.4 (not adopted initially).

## 7. Unverified items to confirm during Phase 0B (each verified at the step named in docs/phase-0b-plan.md)
Whether custom roles can hold `BYPASSRLS` on hosted Supabase (Phase 6 only); whether personal GitHub Pro suffices to enforce rulesets on a private repo (vendor docs vs community reports disagree); Dependabot on free private repos; Prisma multi-schema + location of `_prisma_migrations`; keys printed by `supabase status`; Supabase CLI local-stack RAM needs on this machine;
Prisma 7.10 config-file name and multi-schema support; Supabase key naming (publishable vs anon) and recommended server-side session verification call; Supabase direct-connection IPv6 constraint; current Vercel/Supabase prices and plan limits; Next 16 Server Action CSRF/origin behaviour.
