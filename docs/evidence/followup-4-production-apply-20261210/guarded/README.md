# Guarded production Release 5 (`20261209100000` and `20261209110000`)

Applies the 2 guarded migrations added by PR #327 (migration tree `ef3cb47f…`)
over Release 4's verified post-state (migration tree `d43b12a8…`, ledger `305` /
`20261122200000`) in one atomic `DO` batch:

1. `20261209100000_account_deletion_retires_exports.sql` (D-150)
2. `20261209110000_embryo_withdrawal_draft_purge_reason.sql` (D-149)

Ending ledger: `307` rows, max `20261209110000`.

## Local mirror rehearsal (10 December 2026 UTC)

- Rebuilt local mirror from `049c4b03:supabase/migrations` (302 files) + 3
  production ledger stand-ins + `pg_cron` + the 8 comment-stripped production
  bodies. Compared with `fpcompare.py` against production's actual Release 4
  read-back (`../../followup-3-production-apply-20261122/results/run-2026-12-10/fp-4-post.json`):
  `RESULT EQUAL` across all 1,453 functions, 268 tables, 6 extensions, 9
  sequences, 4 storage buckets, 1 storage policy, 5 types, 2 schema ACLs.
- `production-readonly-prechecks.sql` on mirror: `17/17` guards `ok`,
  `1/1` `constraint_guards` `ok`, `3/3` `must_be_zero == 0`.
- `generate.py measure` -> `record` -> `final`: all 11 `SHA256SUMS` lines `OK`.
- Lock probe (`rehearsal/data/batch-1-locks.txt`): only user-table strong lock
  is `AccessExclusiveLock` on `public.generated_exports` (0 rows in production).
- `all-batches-dry-run.sql` and `batch-1-dry-run.sql`: `rc=3`, exact sentinel
  `DRY_RUN_COMPLETE_ALL_CHECKS_PASSED`, read-back `EQUAL batch 1 pre-state summary`.
- `batch-1-apply.sql`: `rc=0`, read-back `EQUAL batch 1 post-state summary`,
  ledger `307 / 20261209110000`.
- Negative re-run on post-state refused (`rc=3`, `predecessor: ledger has 307 rows`).
