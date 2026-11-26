# Decision Log

Status (corrected 2026-11-26 after the Step A audit): **Step A complete; Step B not started.** The owner's explicit approvals are **only**:
- **D-008** — posted-voucher correction by reversal + replacement; drafts editable (resolves Q-004).
- **D-017** — one company = one accounting tenant; users may belong to many companies and switch; no firm layer in the MVP (resolves Q-001).
- **D-018** — spend control; existing **Supabase Pro** and **Vercel Free** subscriptions; **no additional spending**.
- **D-019** — the development standard is mandatory (resolves Q-000).
- **D-021** — option B: private GitHub repository on the Free plan (resolves Q-016).
- **D-025** — mandatory stop after every implementation step (owner instruction).

**All other decisions are `Proposed` and are NOT approved** — in particular D-001…D-007, D-009…D-016, D-020, D-022, D-023, D-024. (An earlier revision of this log wrongly marked them Accepted "with the plan"; that has been corrected.) They become `Accepted` only after their exact content is presented and the owner approves it explicitly. The audit with exact statements, recommendations and step-blocking analysis is in [decision-audit.md](decision-audit.md); the security-sensitive ones are reviewed in [security-design-review.md](security-design-review.md). **Open until their phases (not decided, no rule invented):** Q-002, Q-003, Q-005, Q-006a/b, Q-007…Q-013, Q-015, Q-017, and the security decisions SD-01…SD-12 (Part E).
Governing rule (build standard §1): *implementation of a phase does not start while a material decision it depends on is unresolved — ask, or document an explicitly approved assumption.*
Format: lightweight ADR. IDs are referenced from other documents — never renumber; supersede instead.

Legend: `Proposed` = recommended by architecture review, not yet approved · `Accepted` = approved by owner · `Open` = needs an owner/domain-expert answer before the affected phase starts.

---

## Part A — Architecture decisions

### D-001 — Modular monolith, single Next.js app (Proposed)
- **Context:** Small team, accounting correctness matters more than horizontal scale.
- **Decision:** One deployable Next.js app + one PostgreSQL database. Internal modules (see `architecture.md` §4) with enforced import boundaries. No microservices, no message broker, no Redis, no separate API server.
- **Consequences:** Simple deploys and transactions. Revisit only if a measured bottleneck appears (e.g. very heavy report generation → background worker).

### D-002 — PostgreSQL enforces the invariants; application code is the second line (Proposed)
- **Proposed amendment (security review 2026-11-26 — NOT part of the decision statement until you approve it):** INV-06 (tenant isolation) is enforced in the database as a **guardrail against application mistakes** (missing filters, wrong IDs, missing context), **not** as a security boundary against a compromised application or SQL injection — see [security-design-review.md](security-design-review.md) §2. Wording that says PostgreSQL alone 'guarantees' isolation is withdrawn.
- **Context:** "Do not assume generated code is production-ready." App bugs, future scripts, or a mis-configured client must not be able to corrupt books.
- **Decision:** These are enforced **in the database** (constraints, constraint triggers, RLS, privileges), and *also* validated in app code for good error messages: voucher balance (INV-01), posted-voucher immutability (INV-03), tenant isolation (INV-06), audit append-only (INV-05), FY date rules (INV-08).
- **Consequences:** Hand-written SQL migrations are first-class (D-003). Integration tests must run against real PostgreSQL (D-014).

### D-003 — Prisma ORM, pinned to stable 7.10.x, SQL-first for what Prisma cannot model (Proposed)
- **Context (verified 2026-11-26 via npm):** `prisma` CLI `latest` dist-tag is **8.0.0-rc.35** (a release candidate) while `@prisma/client` `latest` is **7.10.1** and `prisma` `prev` is 7.10.1. Running `npx prisma@latest` would pull an RC CLI.
- **Decision:** Pin `prisma`, `@prisma/client`, `@prisma/adapter-pg` to the same exact stable version (7.10.1 at time of writing). Prisma is used for typed CRUD and migration orchestration. CHECK constraints, triggers, constraint triggers, RLS policies, roles/grants and PL/pgSQL functions live in **hand-written SQL inside migration files** (Prisma's schema cannot express them). Reports may use `$queryRaw` (typed with Zod) or Kysely if Prisma becomes limiting.
- **Alternatives considered:** Drizzle / Kysely + plain SQL migrations — more SQL control, but discards the owner's chosen stack and adds a second paradigm; kept as an escape hatch for the reporting layer only.
- **Open check at scaffold time:** Prisma 7 config file name and multi-schema (`app` schema) support must be confirmed against the 7.10 docs (a search result claimed a `prisma7.config.ts` rename in 7.10 — unverified).

### D-004 — Supabase is used as managed Postgres + Auth only (Proposed)
- **Decision:** App tables live in a dedicated non-exposed schema (`app`), **not** `public`. The Supabase Data API (PostgREST/GraphQL) must not expose any accounting table; `anon` and `authenticated` roles get **no** privileges on `app`. The browser uses Supabase only for sign-in/session. All data access goes through our server (Prisma → Postgres). No `supabase-js` `.from()` data calls anywhere.
- **Why:** Prisma connects directly to Postgres, so Data API settings do not protect it, and the Data API is a second, unrequested attack surface. (Supabase docs recommend a dedicated schema for the API surface; changelog of 2026-04-28 says new tables are no longer auto-exposed — we still do not rely on defaults.)
- **Consequences:** Supabase Storage/Realtime are not used in MVP. A CI test asserts that `anon`/`authenticated` have no grants on schema `app`.

### D-005 — Multi-company tenancy: shared schema + `company_id` + FORCE'd RLS (Proposed)
- **Proposed amendment (security review 2026-11-26 — NOT part of the decision statement until you approve it):** Same threat-model wording as D-002. The residual risk (anything able to run arbitrary SQL as `app_runtime` can set another tenant's context) is recorded as **SD-02** for explicit owner acceptance; blast radius is limited by the privilege matrix (SD-05).
- **Decision:** One database, one schema. Every tenant-owned table has `company_id NOT NULL`. RLS is `ENABLE` + `FORCE`d on all of them. Child tables reference parents via **composite FKs** `(company_id, parent_id)` so cross-company references are structurally impossible. Runtime connects as a non-owner, non-`BYPASSRLS` role (`app_runtime`). Each request runs inside a transaction that sets `app.user_id` (and, for company-scoped work, `app.company_id`) with `set_config(..., true)` (transaction-local, safe with transaction-mode pooling). Two contexts exist — user-scoped and company-scoped — see D-024.
- **Alternatives rejected:** schema-per-company (migration and pooling complexity, cross-company user views painful); database-per-company (cost/ops, unnecessary at this scale).
- **Resolved:** Q-001 → see D-017 (tenant = company; no organisation layer in MVP).

### D-006 — Company identity is derived server-side, never trusted from the client (Proposed)
- **Proposed amendment (security review 2026-11-26 — NOT part of the decision statement until you approve it):** The user id given to `withUser()`/`withTenant()` comes **only** from server-side *verified* session claims (never from cookies we parse ourselves, headers, query strings, bodies or Server Action arguments). 'Not a member' and 'company does not exist' return the same response.
- **Decision:** The active company may appear in the URL (`/c/[companySlug]/...`) purely as a **selector**. On every request the server resolves it to a `company_id` **only if** the authenticated user has an active membership; request bodies/queries/Server Action arguments never carry `company_id` as an authority. Exactly two functions build database contexts — `withUser()` and `withTenant()` (D-024); lint rule + review checklist forbid raw `prisma.*` outside them.
- **Why:** Satisfies "do not trust company IDs supplied by the frontend" while keeping bookmarkable URLs.

### D-007 — Money and quantities: `numeric` in DB, decimal strings on the wire, `Decimal` in code (Proposed)
- **Decision:** INR amounts `numeric(18,2)`; quantities `numeric(18,3)`; rates/prices `numeric(18,4)`; tax rates `numeric(7,4)` (scales are provisional — Q-006). JSON and form transport use **strings**. In code use `decimal.js` (bundled as `Prisma.Decimal`) behind a single `Money` module. JS `number` is forbidden for monetary/quantity values: enforced by ESLint rules (`no-restricted-syntax` on `parseFloat`/`Number()`/arithmetic in money modules), branded types, and code review.
- **Rounding:** Rounding mode and where rounding occurs (line vs invoice level, round-off ledger) is **not decided** — Q-006.

### D-008 — Voucher lifecycle and corrections (**Accepted 2026-11-26** for the correction model; table/trigger mechanics remain subject to Phase 1C design review)
- **Owner-approved rules (Q-004):** (1) Posted vouchers **cannot be edited in place**. (2) Corrections happen through a **reversal voucher and a replacement voucher**. (3) The **original voucher and full audit history are preserved**. (4) **Draft vouchers can be edited before posting.**
- **Mechanics (proposed, to be confirmed in the Phase 1C feature spec):** States `draft` → `posted`. Drafts are mutable and invisible to all reports. Posting assigns the voucher number, verifies balance and freezes the voucher and its lines; posted vouchers/lines cannot be UPDATEd or DELETEd (DB triggers). Reversal = a new posted voucher with Dr/Cr swapped, linked via `voucher_reversals`; the original row is never touched ("reversed" is derived). The replacement is a new voucher (initially a draft pre-filled from the original, editable, then posted) that records `replaces_voucher_id` at creation, so the chain original → reversal → replacement is visible without mutating any posted row. Between the reversal and the replacement being posted, the original's effect is zero in the books — a visible, deliberate state.
- **UX:** an "Alter" action performs reversal and opens the pre-filled replacement draft, showing the link — familiar to Tally users, history never mutated.

### D-009 — Posting engine is a hybrid: TypeScript computes, PostgreSQL commits (Proposed)
- **Decision:** Domain code in TypeScript (pure functions, `Decimal`, heavily unit-tested) turns a business document (e.g. a sales invoice with GST and stock lines) into a balanced set of ledger lines. A PL/pgSQL function `app.post_voucher(voucher_id)` performs the state transition atomically: lock → check FY open → check balance → allocate number → mark posted. A DEFERRED constraint trigger re-verifies `SUM(debit)=SUM(credit)` at commit as a backstop.
- **Why:** Tax/valuation logic is easier to test and evolve in TS; atomic guarantees belong in the DB.

### D-010 — Reports read posted lines only, computed in SQL (Proposed)
- **Decision:** All reports query a view/CTE over `status='posted'` voucher lines (security-invoker view). No report reads drafts. No stored/derived balance tables in MVP; add materialisation only after measuring (and never as a source of truth).

### D-011 — Authentication: Supabase Auth; authorization: our own tables (Proposed)
- **Proposed amendment (security review 2026-11-26 — NOT part of the decision statement until you approve it):** Never use `getSession()` or raw cookie contents for authorization on the server. Which verified check is used where (`getClaims()` vs `getUser()`) is **open: SD-01**, to be decided at Step E from the installed library's docs. Recommended default: `getUser()` at the data-access boundary for all mutations and company selection; `getClaims()` only for read-only gating if measured.
- **Decision:** Supabase Auth for identity (email+password, email OTP/magic link; TOTP MFA mandatory for Owner/Admin roles). Sessions via `@supabase/ssr` cookies; server verifies the session on every request (confirm `getUser()` vs JWT-claims verification against current docs at implementation time). Memberships, roles and permissions live in our schema and are the sole source of authorization, **read from the database on every request** — no company, role or permission claims are placed in the JWT, so suspending a membership takes effect immediately. Supabase `service_role`/secret key is never needed by request handlers (only optional admin tasks such as invitations, server-only).

### D-012 — Hosting: Vercel (Pro) + Supabase (Pro, Mumbai) (Proposed — **any paid plan or add-on is subject to D-018**; owner 2026-11-26: Vercel stays on Free, deployment decisions pending; a Supabase Pro subscription already exists but no hosted project is touched without specific approval)
- **Facts (verified from vendor docs 2026-11-26):** Vercel Hobby is non-commercial only; Pro/Enterprise required for commercial use. Vercel region `bom1` = Mumbai; functions default to `iad1`, so set `regions: ["bom1"]` explicitly. Supabase offers South Asia (Mumbai) `ap-south-1`; a project's region cannot be changed after creation. Supabase Pro provides 7 days of daily backups; PITR is a paid add-on (7/14/28-day windows) and a PITR-enabled project stops receiving daily backups.
- **Decision:** Production and staging are separate Supabase projects, both `ap-south-1`; production enables PITR **plus** our own scheduled encrypted logical dump (see `architecture.md` §12). Vercel function region `bom1`.
- **Unverified:** exact current prices and the Pro-plan region-count limit (docs and changelog disagree: 3 vs 5) — only matters if multi-region is ever wanted.

### D-013 — Tooling baseline (Proposed)
- Node.js 24 LTS, **pnpm** (installed locally), lockfile committed, exact-pinned critical packages. TypeScript: npm `latest` is **7.0.2** (new major); do **not** adopt blindly — use the version `create-next-app` supports and verify `typescript-eslint`, Next, Prisma and Vitest compatibility before moving to 7.x.

### D-014 — Tests run against real PostgreSQL (Proposed)
- **Decision:** Database behaviour (triggers, RLS, constraints, posting function, reports) is tested only against a real Postgres (local container / CI service), never mocks. Local Docker Desktop is installed; its daemon was not running during the first Phase 0 inspection and **was running (Docker 29.9.2) on 2026-11-26 during Phase 0B planning**.

### D-015 — Migrations: forward-only, reviewed, run by CI, never by the app (Proposed)
- **Proposed amendment (security review 2026-11-26 — NOT part of the decision statement until you approve it):** Open **SD-03**: data migrations on `FORCE`d tenant tables (the owner role is itself subject to RLS unless it has `BYPASSRLS`, whose availability on hosted Supabase is unverified) — to be decided before the first data migration; Step C schema-only migrations are not affected.
- **Decision:** Migrations run with a separate owner role from CI (manual approval for production), before the app deploy, using expand/contract for breaking changes. The runtime role cannot alter schema. Posted accounting data is never rewritten by a migration without a documented, reviewed, reversible procedure.

### D-016 — Audit trail by DB triggers plus app events (Proposed)
- **Proposed amendment (security review 2026-11-26 — NOT part of the decision statement until you approve it):** The '≥ 8 years' retention figure is a working assumption, **not** a decision; it stays unresolved under Q-007.
- **Decision:** Append-only `audit_log`. Row-level changes on accounting/security tables are captured by triggers (cannot be bypassed by app bugs); authentication and permission events are written by the app. `UPDATE`/`DELETE` revoked and blocked by trigger. Retention ≥ 8 years pending Q-007.

### D-017 — Tenant = one company; users may belong to many companies (**Accepted 2026-11-26**, resolves Q-001)
- **Owner-approved rules (Q-001):** (1) One company is exactly one accounting tenant. (2) A user can belong to multiple companies (a role per membership). (3) A user can switch between companies. (4) **No CA-firm or parent-organisation layer in the MVP.** (5) The architecture must stay extensible for a future firm-level layer **without implementing it now**.
- **How extensibility is kept (design constraints, not features):** all access resolution goes through exactly one SQL function `app.is_member(company_id)` and one server function `resolveCompanyAccess(user, company)` — a future firm layer changes those two places only; `companies` carries **no** organisation column or assumption of a single owner-user; company remains the isolation boundary; no code may infer access from anything except `memberships`; any cross-company view is an explicit use case iterating memberships, never a relaxed RLS policy. No `organisations` table, column, route or UI is created now.
- **Switching:** the active company is selected via the URL segment (D-006) and revalidated against membership on every request; switching never reuses a previous company's context (D-024).
- **Consequences:** `memberships` is the only link between users and companies (db.md §4). Billing (Q-010) is out of scope and would attach to the company if introduced.

### D-018 — Spend control: no paid service or add-on without explicit owner approval (**Accepted 2026-11-26**, covers Q-014)
- **Owner infrastructure statements (2026-11-26):** (1) GitHub: private repo on Free (D-021). (2) **Supabase: an active Pro subscription already exists** (owner statement; not verified by Claude — no Supabase resource has been inspected or modified). It may be used "when the relevant database and authentication steps are approved"; Phase 0B still uses the local stack (D-020) and **no Supabase project is created or modified without a specific approval**. The PITR add-on and any other add-on are **not** approved. (3) **Vercel: Free plan; no upgrade, no commercial production workloads; deployment decisions are pending.** (4) No additional paid services without explicit approval. (5) The owner handles GitHub authentication and repository creation.
- **Decision:** Claude/automation never signs up for, upgrades, or enables any paid plan, add-on or usage-billed feature (e.g. Vercel Pro, Supabase Pro, PITR, Sentry paid tiers, extra GitHub features). Each such step is proposed with its (vendor-verified) price and waits for explicit approval. Until approved, development uses free tiers/local tooling only.
- **Known consequences (to confirm at the time):** (a) Vercel Hobby is non-commercial — acceptable for private pre-launch development only at the owner's judgement (vendor guidance on pre-launch private use is ambiguous), **not for production**; (b) free Supabase projects do not include PITR and have limited backups, so staging holds no irreplaceable data and **production cannot launch without an approved backup plan**; (c) the production release checklist (standard §6) cannot be passed without approved production hosting and tested backups; (d) **GitHub (verified 2026-11-26):** on the free plan, branch protection/rulesets, CodeQL code scanning and secret-scanning push protection are available for *public* repositories only; for *private* repositories they need a paid plan (Pro/Team, plus Code Security / Secret Protection licences for CodeQL and push protection; the vendor docs and community reports disagree on whether personal Pro suffices) — see D-021/Q-016.

### D-019 — Adopt the "Vibe Coding → Production-Ready SaaS Build Standard" (**Accepted 2026-11-26**, resolves Q-000)
- **Decision:** The owner-supplied standard is mandatory for every application, module, feature, integration and release. A verbatim copy is stored in [DEVELOPMENT_STANDARD.md](DEVELOPMENT_STANDARD.md). `CLAUDE.md` references it as binding in full (it deliberately contains **no** condensed copy of the rules or checklist); the §5 Definition of Done is embedded verbatim in every feature spec ([templates/feature-spec.md](templates/feature-spec.md)); the §6 production checklist gates Phase 6; the §7 working rules apply to Claude Code.
- **Consequence:** A phase's exit requires evidence (test output, CI results, restore-drill record), not assertions. Owner explicitly accepts outstanding risks (Part D) before release. If the standard in the owner's project instructions differs from the copy stored here, the owner's version wins and the copy must be updated.

### D-020 — Local and CI stack: Supabase CLI local stack (Docker) for Postgres + Auth; Prisma Migrate is the only migration tool (Proposed)
- **Context:** The walking skeleton needs **real** authentication and a **real** PostgreSQL (owner requirement), with no paid service. Supabase's local development stack runs in Docker (Postgres + Auth + others); its docs recommend Docker with ≥ 7 GB RAM; `supabase start` includes the Auth service (GoTrue), which can be excluded with `-x`; it needs `supabase/config.toml`. Docker is available (29.9.2).
- **Decision:** (1) Use the Supabase CLI (pinned `devDependency`, run via `pnpm exec supabase`) to run the local stack for development, integration tests and E2E — locally and in GitHub Actions. (2) **Prisma Migrate is the single source of schema migrations** for schema `app`; `supabase/migrations/` is not used and Prisma never manages the `auth`/`storage` schemas. (3) DB-layer integration tests may connect to the local Postgres directly and set `app.user_id`/`app.company_id` themselves (this tests database behaviour, not authentication); every **skeleton and E2E test authenticates through the real Auth service**. (4) No hosted Supabase project is needed for Phase 0B.
- **Risks/verify at Step C:** CLI/stack versions and RAM; `config.toml` hardening (password length, rate limits, signup disabled except seeded users); exact keys printed by `supabase status` (publishable vs anon naming); Prisma multi-schema support and where `_prisma_migrations` lives (it must not be exposed to `anon`/`authenticated` — revoke grants).

### D-021 — GitHub repository visibility and merge enforcement (**Accepted 2026-11-26: option B — private repository on the GitHub Free plan**; resolves Q-016)
- **Owner decision (2026-11-26):** private repo on Free; owner performs GitHub authentication and repository creation using [runbooks/github-setup.md](runbooks/github-setup.md); branches `main` (release) and `develop` (integration, default branch); no remote is configured by Claude. Branch protection, required checks, CodeQL and push protection are **not available/enforceable** on this plan (documented in the runbook §7); compensating controls are the local pre-push gate, pre-commit secret scan, 2FA and discipline. Re-decide before Phase 1C or when a collaborator joins.
- *Original analysis retained below.*
- **Facts (verified 2026-11-26):** see D-018(d). Free private repositories cannot enforce required status checks, and CodeQL / push protection are unavailable for them. `gitleaks-action` v2 requires a licence key for organisation-owned repos (not for personal accounts); running the open-source `gitleaks` CLI directly avoids this.
- **Options:** **A** public repo (all protections free; source and architecture visible) · **B** private repo on the free plan — CI still runs and reports, but merges are *not technically blocked*; compensate with a local pre-push gate (`pnpm verify`) and pre-commit secret scan, and follow the rule "no merge with red CI" by discipline · **C** paid plan (needs D-018 approval).
- **Recommendation (not approved):** B for Phase 0B (zero spend, no source exposure), and decide A/C before Phase 1C (first accounting data logic) or before any second contributor joins. Phase 0B delivers workflows that *would* block merges once enforcement exists, and states plainly that enforcement is not active under B.

### D-022 — Money module scope in Phase 0B: exact operations only (Proposed)
- **Decision:** The `Money` module provides exact decimal arithmetic only: parse from a validated decimal string (rejects `NaN`, exponent notation, whitespace, more fraction digits than the declared scale — **never rounds silently**), add, subtract, negate, abs, compare/equals, sum, `isZero`, canonical string output. It ships **no** rounding, percentage, division or tax functions: those depend on the unresolved rounding policy (Q-006b) and are **not invented**. Multiplication is also deferred until Q-006b because its result scale and rounding are policy.
- **Why:** Honours "do not invent accounting rules" while still delivering the exact-arithmetic foundation and property tests.

### D-023 — Walking-skeleton scope (Proposed)
- **Decision:** Sign-in by **email + password** via real Supabase Auth (no sign-up, invitations or MFA yet — Phase 1A). Test/dev users and two demo companies are created by an idempotent **dev/test-only** seed that calls Auth's admin API and the database (never run against hosted environments). "Protected company-scoped record" = the **company profile row** (`companies`: name and non-statutory profile fields) plus the **member list** (`memberships` of that company) — both real domain tables needed later, no throw-away tables. Required tables: `users`, `companies`, `roles` (minimal), `memberships`. No accounting tables.

### D-024 — Two database contexts: `withUser()` and `withTenant()`; company creation via a controlled function (Proposed)
- **Proposed amendment (security review 2026-11-26 — NOT part of the decision statement until you approve it):** (1) Not an absolute security boundary — same threat model as D-002/D-005. (2) `SECURITY DEFINER` functions are owned by a dedicated `NOLOGIN` role with minimal grants (not `app_owner`), with policies `TO` that role, `SET search_path = ''`, `REVOKE EXECUTE … FROM PUBLIC`, `GRANT EXECUTE` to `app_runtime` only, no dynamic SQL, and a catalog test (SD-04). (3) `app_runtime` gets no direct INSERT/UPDATE/DELETE on `companies`, `memberships`, `roles` — writes only through reviewed functions (Phase 1A); the Phase 0B seed runs as the owner role — to prevent self-escalation (SD-05).
- **Problem found in review:** The first-draft RLS template (`company_id = current_company_id() AND is_member(...)`) cannot support "show the companies I belong to" — before a company is selected there is no `app.company_id`; and a user creating a company is not yet a member.
- **Decision:** (1) `withUser(userId)` runs a transaction with only `app.user_id` set; allowed operations: select **own** memberships and the **companies they belong to**, via narrow policies on `memberships` (`user_id = app.current_user_id()`) and `companies` (exists an active membership for the current user). (2) `withTenant(userId, companyId)` first verifies the membership (inside the same transaction, from the database), then sets `app.company_id`; all other tenant tables use the company-scoped policy. (3) Company creation (Phase 1A) is only possible through a minimal `SECURITY DEFINER` function `app.create_company()` (fixed `search_path`, reviewed) that inserts the company and the creator's Owner membership atomically; `app_runtime` has no direct INSERT on `companies`. (4) Both contexts use only transaction-local `set_config`.
- **Tests:** user A cannot list user B's companies or memberships; context from request 1 never leaks to request 2 (concurrent-request test); `withTenant` for a non-member company fails closed.

### D-025 — Execution control: mandatory stop after every implementation step (**Accepted 2026-11-26**, owner instruction)
- **Decision:** The owner requires a **mandatory stop after every implementation step**. Claude does not automatically continue from Step A to Step B, or from any step to another; each step starts only on the owner's explicit authorisation. After each step Claude reports: changed files · migrations · actual tests and results · acceptance criteria met/unmet · security observations · unresolved decisions · what was not verified. This **supersedes** the earlier plan wording 'proceed to the next step unless something unexpected happened'.
- **Also:** no commits beyond those the owner has asked for; the Step A closeout corrections are left uncommitted until the owner says to commit.

---

## Part B — Open questions (must be answered by the owner / a Chartered Accountant before the listed phase)

| ID | Question | Blocks | Why it matters |
|----|----------|--------|----------------|
| Q-000 | ~~Build standard not provided.~~ | — | **RESOLVED 2026-11-26** → D-019, [DEVELOPMENT_STANDARD.md](DEVELOPMENT_STANDARD.md). |
| Q-001 | ~~Tenant structure.~~ | — | **RESOLVED 2026-11-26** → D-017 (company = tenant; multi-company users; no firm layer in MVP). |
| Q-002 | Inventory valuation: weighted average, FIFO, or both (Tally supports several)? Negative stock allowed? Batches/serials/expiry in scope? Multiple godowns? | Phase 3 | **OPEN.** Owner's working recommendation: evaluate *moving weighted average* for the initial version — **not approved**; must be confirmed (with the negative-stock policy and the remaining sub-questions) before any inventory implementation. |
| Q-003 | GST scope for first release: tax invoices only? GSTR-1/3B data exports? e-Invoice (IRN), e-Way Bill, composition scheme, reverse charge, ITC reconciliation, TDS/TCS? | Phase 4 | **OPEN.** Guidance: design the foundation (party GSTIN/state, tax-ledger structure, effective-dated rate masters) so Indian GST can be supported, but **validate every tax rule with a CA before implementation**; nothing implemented from assumption. |
| Q-004 | ~~Reverse + re-enter instead of in-place alteration.~~ | — | **RESOLVED 2026-11-26** → D-008 (Accepted). |
| Q-005 | Year-end: Tally-style (carry forward closing balances as next-year openings, FY lock) vs explicit closing journal transferring P&L to a reserves ledger? Can a closed year be re-opened, by whom? | Phase 1A (FY `open`/`locked` states only, neutral to this choice), Phase 5 | **OPEN.** Guidance: design the workflow first; the accounting treatment must be approved before it is implemented. |
| Q-006 | Rounding policy: decimals per amount/qty/rate, rounding mode, line-level vs invoice-level GST rounding, "Round Off" ledger handling. Split for dependency ordering (no policy decided): **Q-006a** — entry precision of *manually entered* voucher amounts (e.g. INR to 2 decimals; over-precision rejected vs rounded); **Q-006b** — rounding of *computed* values (GST, valuation, percentages, multiplication results, round-off ledger). | **Q-006a:** Phase 1C · **Q-006b:** Phases 3–4 | **OPEN (both).** Guidance: a documented rounding policy **and its test cases** must exist before any computed amount or GST calculation. Phase 1C posts only manually entered amounts, so it needs only Q-006a. Until Q-006b is decided, the Money module has no rounding/percentage/division/multiplication (D-022). |
| Q-007 | Regulatory audit-trail and retention obligations (India's Companies (Accounts) Rules require audit trail in accounting software and retention — **verify exact rule and period with a CA/lawyer**; 8 years is the working assumption). DPDP Act 2023 obligations. | Phase 1A | Retention, deletion, and edit-log design. |
| Q-008 | Voucher numbering: gapless per type per FY? prefixes? manual override? Number assigned at posting (proposed) vs at draft? | Phase 1C | Statutory sequence expectations for invoices. |
| Q-009 | Import from Tally (XML/Excel) or only manual opening balances? | Phase 1B | Large onboarding-effort item. |
| Q-010 | SaaS commercial layer (subscriptions/billing, plans, usage limits) — in scope? | Phase 6+ | Affects tenancy and auth modelling. |
| Q-011 | Expected scale: companies, users per company, vouchers per year, concurrent users. | Phase 2 (performance baseline); **not a Phase 0B blocker** — 0B makes no sizing assumptions beyond defaults | Sizing, indexing, pooling, report strategy. |
| Q-012 | Multi-currency, or INR only? | Phase 1B | INR-only is assumed. |
| Q-013 | Desired Tally parity: keyboard-first entry grid? Tally's default group list & report layouts exactly? "Guided mode" wording? | Phases 1B–2 | UX scope. |
| Q-014 | Production budget approval: Vercel Pro, Supabase Pro + PITR add-on, error monitoring. Exact prices to be confirmed from vendor pricing pages. | Before production (Phase 6); not a Phase 0B blocker | **POLICY RESOLVED** → D-018 (nothing paid without explicit approval). **Specific approvals still OPEN** and requested only when each is needed; Phase 0B proceeds on local tooling/free tiers. |
| Q-015 | GitHub details: account/org, repository name, who approves production deploys. | Remote creation only (owner-performed) | **PARTLY RESOLVED 2026-11-26:** owner will authenticate (`gh auth login`) and create the private repository themselves following [runbooks/github-setup.md](runbooks/github-setup.md). Owner/name to be chosen by the owner; deploy-approval authority still open (Phase 6). |
| Q-016 | ~~GitHub visibility and merge enforcement.~~ | — | **RESOLVED 2026-11-26** → D-021 option B (private, Free plan; unenforced protections documented in the runbook). Re-decide before Phase 1C or when a collaborator joins. |
| Q-017 | **Opening-balance representation.** Found in review: `db.md` stored `opening_balance` columns on ledgers, which sit outside the double-entry invariant INV-01. Options: (a) columns on ledgers; (b) a system *Opening Balance* journal voucher per company/FY, posted through the normal posting engine. How to treat Σ Dr ≠ Σ Cr at opening (reject vs a visible "difference in opening balances" suspense ledger as Tally does)? | Phase 1B | Accounting rule — **not assumed**. Recommendation: (b), requiring Σ Dr = Σ Cr before it posts; a CA must confirm the difference-handling rule. |

---

## Part C — Superseded / rejected

_None yet._

---

## Part D — Risks explicitly accepted by the owner (build standard §6)

_None yet._ Each entry: risk · why accepted · date · owner · review date. Nothing may be assumed accepted by default.

---

## Part E — Open security decisions (from the 2026-11-26 security design review)

Full reasoning: [security-design-review.md](security-design-review.md). **None of these is decided.** Each needs an owner decision (or an explicit owner acceptance of residual risk, Part D) before the phase shown.

| ID | Unresolved security decision | Needed by | Recommendation (not approved) |
|----|------------------------------|-----------|-------------------------------|
| SD-01 | Which verified session check is used where: `getUser()` (server round-trip, detects revoked sessions) vs `getClaims()` (local JWT verification on asymmetric keys; cannot see revocation until expiry); JWT lifetime | Step E (before the skeleton) | `getUser()` at the data-access boundary for mutations/company selection; `getClaims()` for read-only gating only if measured; never `getSession()` for authorization |
| SD-02 | Accept that the custom-setting tenant context is a **guardrail, not a boundary**, against SQL injection / a compromised app / a leaked `DATABASE_URL`; or invest in a stronger mechanism (signed context verified in the database, DB-side JWT verification, per-tenant roles) | Before Phase 6 hardening (record acceptance in Part D); revisit at the pen-test | Accept for the MVP with the mitigations in the review §2.5; reassess DB-side verification of an asymmetric JWT before launch |
| SD-03 | How data migrations see `FORCE`d tables: `BYPASSRLS` on the migration role (hosted availability unverified), temporary `NO FORCE`, or dedicated migration policies | Before the first data migration (Phase 1A) | Dedicated migration role with `BYPASSRLS` if the platform allows; otherwise `NO FORCE` inside a reviewed migration transaction |
| SD-04 | `SECURITY DEFINER` design: dedicated NOLOGIN owner role, `TO <role>` policies, fixed `search_path`, EXECUTE grants, catalog test | Step C | As in the review §6 |
| SD-05 | Privilege matrix for `app_runtime` (per table, per operation; no access to `auth`, `storage`, `_prisma_migrations`) | Step C | Read-only on `companies`/`memberships`/`roles` in Phase 0B; writes via reviewed functions in 1A |
| SD-06 | Where Prisma's `_prisma_migrations` lives, who owns it, and its grants | Step C | Locate under a non-exposed schema owned by `app_owner`; revoke all from everyone else; test |
| SD-07 | Raw-SQL policy | Step B (lint) / Step E | Ban `$queryRawUnsafe`/`$executeRawUnsafe`; tagged-template raw SQL only inside `lib/db` and repositories |
| SD-08 | Credentials and network posture for the **hosted** Supabase Pro project (separate roles, pooler usernames, rotation, IP restrictions, key types) — unverified | Before any hosted step is approved | Do not touch hosted resources until a specific step is approved; verify then |
| SD-09 | Isolation of the `auth` schema: confirm `app_runtime` cannot read `auth.users` (password hashes) | Step C (test) | Add a privilege test |
| SD-10 | Identity linking: map users **only** by Auth `sub`, never by e-mail; require verified e-mail before any membership is granted (Phase 1A); anonymous sign-ins disabled | Step C config / Phase 1A | As stated |
| SD-11 | Abuse controls for sign-in and company creation (rate limits, lockout, CAPTCHA, per-user company cap) | Step C config / Phase 1A | Configure Auth rate limits locally in Step C; cap companies per user in 1A |
| SD-12 | Error-handling policy that prevents existence leaks (unique/FK violations, not-a-member vs nonexistent company, timing) | Step E / skeleton | One generic response; per-company unique constraints; non-guessable company identifiers in URLs |
