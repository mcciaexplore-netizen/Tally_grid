# GitHub and CI verification (inspected 2026-12-01)

> Read-only inspection. Nothing was pushed, force-pushed, deleted or rewritten. A local push does **not** prove CI passed: what ran on GitHub and what ran only on this computer are listed separately below.

## 1. Repository state
| Item | Finding |
|---|---|
| Branch and HEAD | `main` at `e49cc44` ("Phase 1B, 1C and start of Phase 2 ...") |
| Working tree | clean except four **untracked tool folders/files** (`.agents/`, `.claude/`, `.windsurf/`, `skills-lock.json`), deliberately not committed |
| Remote | `origin` = `https://github.com/mcciaexplore-netizen/Tally_grid.git` (fetch and push) |
| Remote `main` | `a747328` (the docs commit of 2026-11-30). **Local `main` is 2 commits ahead and 0 behind**: `0b843c5` (UI) and `e49cc44` (Phase 1B/1C and Phase 2 start) are **not on GitHub** |
| Other remote branches | four Dependabot update branches (minor-and-patch, `@types/node`, `typescript`, `vite`): unmerged, not reviewed here |
| Does `e49cc44` exist locally | yes |

## 2. What ran where
| Check | On GitHub | On this computer |
|---|---|---|
| Frozen-lockfile install, hygiene, format, lint, typecheck, unit tests | workflow exists; **result not readable from here** | green (final `pnpm verify`, 2026-12-01: exit 0) |
| Database + Auth tests (real PostgreSQL), migration drift, production build, bundle scan | workflow exists; result unknown | green (689 database tests, drift clean, build and scan green) |
| Browser E2E (production build) | workflow exists; result unknown | green (33 tests) |
| Secret scan (gitleaks, full history) | workflow step exists (pinned version and checksum); result unknown | **not run** (gitleaks is not installed here; the pre-commit hook warns every commit) |
| Dependency audit | workflow step exists | **FAILS locally: 1 critical advisory** (section 4) |

`gh` is not logged in on this machine and the repository is private, so the Actions tab could not be read. **To see CI results:** open the repository's Actions tab on GitHub, or run `gh auth login` and then `gh run list -R mcciaexplore-netizen/Tally_grid`. Until someone looks, the CI result must be treated as **unknown**.

## 2a. Secret exposure review (local, quick)
Tracked environment files: only `.env.example` and `infra/local/.env.example` (templates). A pattern search of tracked source for connection strings with passwords, JWT-shaped strings, `sb_secret_` and `service_role` found only placeholders, documentation text, the bundle-scanner's own patterns and a local seed that builds a short-lived test token from a local-only secret at run time. **This is not a replacement for gitleaks**; the CI step scans the full history once the push happens.

## 3. CI coverage against the requested list
Dependency install with frozen lockfile, formatting, lint, type checking, unit tests, database tests (Docker Postgres + Auth), production build, secret scanning, dependency vulnerability audit, bundle secret scan, migration drift check and browser E2E are **all present** in `.github/workflows/ci.yml` (actions pinned by commit). CODEOWNERS is active for `@akgitgo`; on a private repository on the Free plan it requests reviews but cannot enforce them (D-021). No missing CI check was found; the gap is that **the workflow has never been observed running**.

## 4. Finding: the CI dependency-audit step will fail (found today)
`pnpm audit` reports **1 critical**: `cross-spawn` 7.0.6 (via `eslint`), GHSA-ghv9-86vm-4v8m, command injection on Windows when spawning batch files; vulnerable `>=7.0.0 <7.1.0`, first patched `7.1.0`. It is a development-time dependency (ESLint) and CI runs on Linux, so real exposure is low, but the audit gate (`pnpm run audit:deps`) fails on any critical advisory. The patched version was published 2026-11-29 and the project's 7-day release-age rule (`minimumReleaseAge` in `pnpm-workspace.yaml`) refuses it until **2026-12-06**.
- **Done:** the exact override is documented as a pending comment in `pnpm-workspace.yaml`; the supply-chain rule was **not** weakened.
- **Decision for you:** (A, recommended) wait until 2026-12-06, then add `cross-spawn: 7.1.0` under `overrides:` and refresh the lockfile (the first CI run until then shows one red step); (B) allow a narrow, dated exception for `cross-spawn@7.1.0` in `minimumReleaseAgeExclude` now. Tell me which.

## 5. Exact next actions for you
1. Review the two local commits if you wish, then run `git push -u origin main` in your own terminal (the pre-push hook runs the full gate, about 15 minutes).
2. Open the repository's Actions tab and report the result of the first CI run (expect the dependency-audit step to fail until section 4 is settled).
3. Decide section 4 (A or B).
