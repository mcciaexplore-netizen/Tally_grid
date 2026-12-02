# Retention and backup — what exists, what does not (interim, D-038)

> Status: **interim policy adopted 2026-11-29 on the owner's instruction; final periods need CA/legal review (Q-007, CA-01, CA-10). This document makes no statutory-compliance claim.** Application-level retention and backup retention are separate things and are documented separately below.

## 1. Application-level retention (what the software does)
| Data | Rule today | Mechanism |
|------|------------|-----------|
| Financial audit log (`app.audit_log`) | **Never deleted automatically.** Append-only for every role | trigger rejects UPDATE/DELETE/TRUNCATE; no DML privilege for the application; no purge job exists |
| Posted accounting records (Phase 1C) | Immutable; corrected by reversal + replacement (D-008) | arrives with vouchers |
| Non-financial business records | **Soft delete** only (`is_active` / status), never `DELETE` | no role holds DELETE on any application table (tested) |
| Memberships | Suspended, never removed | `memberships.status`; history is in the audit log |
| Invitations | Kept (`pending` / `accepted` / `revoked`); expired ones stay as records | no deletion; the token hash is not readable by the application |
| Users | Kept; e-mail and name are **excluded** from audit images (privacy) | `audit_capture('email','full_name')` |

Limitations: a database superuser (the platform administrator) can disable the trigger or rewrite the table: the log is **not tamper-proof against the platform**; no hash chain exists. There is **no personal-data erasure path** (see CA-10). No IP address or user agent is stored.

## 2. Operational (application) logs — separate from the audit log
JSON lines on stdout/stderr through a redacting logger (`src/lib/logging`). The application **stores no logs itself**: they go to the platform's log drain. Retention is the platform's setting; the configured intention is `LOG_RETENTION_DAYS` (default 800 days, owner-confirmed in the CA register of 2026-12-01 — about 2.2 years, the register's own wording says "that is 2 years"; range 1–3650, `src/lib/env/schema.ts`) — configure the same number on the log platform when one is chosen. Changing it never touches the audit log. Logs must not contain secrets, tokens, invitation links, e-mail addresses or financial payloads (enforced by redaction and tests; redaction is a safety net, not a licence).

## 3. Backups (a different retention, owned by the platform)
- **Hosted backups: not tested, not set up.** **No hosted Supabase project has been touched** (D-018). Standard §6 requires a *tested restoration* before production; for the hosted project that is **not done**.
- **Local only (2026-12-01):** `pnpm db:backup` (logical dump of schemas `app` and `app_meta` with a manifest) and `pnpm db:restore-drill` (restores the newest backup into a scratch database and verifies it) exist and were run against the **local Docker database**. This proves the data and structure restore locally; it says nothing about hosted backups or point-in-time recovery. How to use them, what they verify and what they do not: [backup-restore.md](backup-restore.md); results: [restore-drill-log.md](restore-drill-log.md). Backups contain business data and are sensitive.
- The owner states a Supabase **Pro** subscription exists (not verified by us). Per vendor documentation retrieved 2026-11-26: Pro keeps daily backups for 7 days; **point-in-time recovery is a paid add-on that is NOT approved** (D-018).
- Backups contain **everything the application ever held, including data a user believes deleted and the full audit log**. Backup retention is therefore independent of application retention and must be decided with it (CA-01/CA-10): shorter backup retention does not shorten the legal retention of the books; longer retention keeps data past any erasure.
- Before production: choose the backup mechanism and retention (owner approval for any paid plan), schedule it, **perform and record a restore drill of the hosted backup**, and document the recovery procedure. [backup-restore.md](backup-restore.md) §7 outlines what hosted backups would need (an outline for the owner: nothing approved, bought or tested).

## 4. What would change this document
CA/legal answers to CA-01, CA-02, CA-10; an approved backup plan; a chosen log platform. Until then: nothing is deleted, backups are untested, and no document may claim statutory retention compliance.
