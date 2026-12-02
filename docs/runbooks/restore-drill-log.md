# Restore drill log (LOCAL database)

Append one entry per drill: date, the backup file name (no secrets, no paths), each check's result, duration, anything unexpected. How to run and read the drill: [backup-restore.md](backup-restore.md). **Every entry below is a drill against the local Docker database. No hosted backup or point-in-time recovery has been restored or tested** (D-018; [backup-restore.md](backup-restore.md) §7).

## 2026-12-01 — first drills of `pnpm db:backup` / `pnpm db:restore-drill` (PostgreSQL 17.12, local container)

### Development findings (the earlier runs of the same day)
The drill was built and run several times against the live local database before the recorded run below. What those runs found and what was done about it:

1. **Two bugs in the drill's own checks** (the audit UPDATE probe used an identity column that PostgreSQL refuses to update before the trigger can fire; a catalog fingerprint compared an ACL stored as `NULL` with the identical explicit default). Fixed in the drill; no change to the database.
2. **A real restore gap: database-wide default privileges are not in a two-schema dump.** After restore, `ALTER DEFAULT PRIVILEGES FOR ROLE app_owner REVOKE EXECUTE ON FUNCTIONS / USAGE ON TYPES FROM PUBLIC` (baseline migration) was missing, so a function created later by `app_owner` on the restored database would have been callable by PUBLIC. The existing objects were unaffected (their privileges are restored). Now part of the documented database-level prerequisites the drill creates before restoring; the structure check fails if another database-wide default is ever added without being added to the drill.
3. **PostgreSQL re-groups CHECK expressions on restore** (`a OR (b AND c AND d)` instead of `a OR ((b AND c) AND d)`): same expression, different parentheses. Reported as a WARN naming each item, never silently ignored.
4. **Negative tests** (each on a tampered copy of a real backup, run through the real drill): an extra audit row, a changed per-table digest, a changed migration checksum, a changed function, a flipped byte in the dump, `FORCE ROW LEVEL SECURITY` removed from a table plus the audit TRUNCATE trigger dropped, and one posted voucher line made unbalanced (`UPDATE … SET debit = debit + 1`). Every one made the drill exit 1 with the matching check(s) FAIL (and the scratch database dropped each time); refusal guards also exercised (`KHATA_DB_NAME=restore_drill`, a `--backup` path outside `backups/`, a missing backup, a missing container).

### Recorded run
- **Backup file:** `khata-grid-app-20261201T165024Z.dump` (442,937 bytes, 484 archive entries; taken by `pnpm db:backup` in 10.2 s, immediately before the drill)
- **Contents recorded in the manifest:** schemas `app` and `app_meta`, 19 tables, 3,837 rows, 14 migrations
- **Command:** `pnpm db:restore-drill` (newest backup) — exit code 0
- **Duration:** 10.3 s in total (`pg_restore` 4.6 s)
- **Scratch database:** `restore_drill`, created and dropped by the drill (UTF8, `en_US.UTF-8`, same as the live database)

| # | Check | Result | Detail |
|---|---|---|---|
| 1 | backup file integrity | PASS | sha256 and size equal the manifest |
| 2 | scratch database created | PASS | `restore_drill`, UTF8, `en_US.UTF-8` |
| 3 | pg_restore into the scratch database | PASS | single transaction, owners and privileges kept, 4.6 s |
| 4 | row counts equal the manifest | PASS | 19 tables, 3,837 rows |
| 5 | row contents equal the manifest | PASS | per-table sha256 digest of every row matches |
| 6 | posted vouchers balance (sum of debits = sum of credits) | PASS | 101 posted vouchers, 220 lines, total debit 1392220.50 = total credit 1392220.50 |
| 7 | every posted voucher has a number and an existing financial year | PASS | 101 posted vouchers |
| 8 | audit log intact and append-only triggers present | PASS | 2,224 rows; UPDATE rejected, DELETE rejected, TRUNCATE rejected; rows unchanged |
| 9 | row-level security enabled and forced on every table that has it in the live database | PASS | 18 tables |
| 10 | migration history matches | PASS | 14 migrations, all finished, checksums equal the manifest and the live database |
| 11 | structure restored identically | PASS | 512 catalog items: 20 relations, 57 functions, 46 triggers, 69 policies, 108 constraints, 54 indexes, owners and grants |
| — | expressions re-grouped by PostgreSQL on restore | WARN | 7 CHECK constraints differ only in redundant parentheses (see finding 3): `invoice_lines_description_valid`, `invoices_notes_valid`, `invoices_reference_valid`, `voucher_lines_narration_valid`, `voucher_reversals_reason_valid`, `vouchers_narration_valid`, +1 more |
| 12 | SECURITY DEFINER functions keep owner `app_definer` and an empty `search_path` | PASS | 37 functions |
| 13 | sequences restored at or beyond the backed-up positions | PASS | audit id sequence 13909 >= highest audit id 13909 |
| 14 | scratch database dropped | PASS | `restore_drill` no longer exists |

**Result: 14 PASS, 1 WARN, 0 FAIL — RESTORE DRILL PASSED.**

### What this run does not show
The restore went into a scratch database and was discarded; nothing was restored in place and no page of the application was run against the restored copy. The `auth` schema is not part of the backup (sign-in data is not covered). The data volume is small (a few thousand rows): restore time and memory at production size are unknown. Hosted backups and point-in-time recovery were not touched and are not tested. The WARN above is the only expression-level difference; the data, counts and every other catalog item are identical.
