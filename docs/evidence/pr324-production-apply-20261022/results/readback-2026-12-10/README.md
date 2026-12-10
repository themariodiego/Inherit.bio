# Production read-back after PR 324's release and merge, 10 December 2026

PR 324's release was applied to production outside this session; this session holds
no record of the run itself (no `run-<date>/` directory was committed with it). PR 324
was merged by the owner at 2026-12-10 06:13 UTC as `418a27fd`, and Vercel's
production deployment of that commit (`dpl_7TmhmqttWNo4aUW3dYn85kefJpiG`) is READY.

Read back here, read-only, through the Supabase connector (`execute_sql`, project
`zuvloczwgrayonqabnss`), after the merge and deployment:

- **Ledger:** 273 migrations, max `20261016221000`; all 25 of PR 324's versions present
  (`list_migrations`, and `ledger` in the follow-up kit's pre-checks).
- **Fingerprint:** `../../fingerprint.sql` wrapped as `select (q.fp->'summary') from (…) q`
  so that only the per-category summary is returned. `fp-summary-after-merge.json` is
  that summary. `python3 -I ../../guarded/check-readback.py fp-summary-after-merge.json 4 post`
  prints `EQUAL batch 4 post-state summary`, so production is PR 324's batch-4
  post-state (runbook step 7.4).
