# Production pre-checks for the follow-up release, 10 December 2026

Read-only, through the Supabase connector (`execute_sql`, project
`zuvloczwgrayonqabnss`), after PR 324's release read back EQUAL to its batch-4
post-state (`../../../pr324-production-apply-20261022/results/readback-2026-12-10/`).
Nothing was written. No dry run or apply was started.

**Pre-state read-back:** the same summary checks `EQUAL batch 1 pre-state summary`
against this kit's `../../guarded/expected-summaries.json`.

**Pre-checks:** `../../guarded/production-readonly-prechecks.sql`, run with its output
trimmed to fit the connector (each guard reported as `ok`, `present`, `md5_ok`,
`acl_ok` rather than the full md5 and ACL text; `sizes` and `context` reduced to the
keys below). Every stop-rule expression is the file's own. Against
`../../guarded/README.md`, "Pre-check stop rules":

| Rule | Production |
|---|---|
| `session.current_user` | `postgres` (`search_path` `"$user", public, extensions`; `statement_timeout` 2min) |
| ledger | 273 rows, max `20261016221000`, `above_pr324_max` 0, `pr324_versions_present` 25, `release_versions_present` 0 |
| 19 guards | 19 of 19 `ok` (md5 and ACL) |
| `must_be_zero` (9 keys) | all 0 |
| `compat_must_be_zero.normalization_runs_with_read_calls` | 0 |
| `definitions` | `parsed_like_120000` the nine values, `literal_count` 9 |

Read before choosing a window: `sizes.account_operation_nonces` 195, `subjects` 110,
`permission_documents` 0; `context.account_archive_r2_enabled` false,
`export_archive_jobs` 0, `generated_exports_open` 0,
`unconsumed_account_operation_nonces` 0.

Precondition 3 of `../../api/RUNBOOK.md` (the follow-up head's migration tree equals
77d04563's) does not hold for PR 326's head, which also carries releases 3 and 4. The
seven files this release applies are byte-identical at that head. How to proceed is
the owner's decision.
