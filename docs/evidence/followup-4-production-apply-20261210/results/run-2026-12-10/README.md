# Release 5 guarded production release, 10 December 2026 (UTC)

Transport: Supabase Management API SQL endpoint (`../../api/api-run.py`), project
`zuvloczwgrayonqabnss`, following `../../api/RUNBOOK.md` and `../../guarded/README.md`.

## Preconditions and read-only pre-checks (steps 1–4, before owner Go)

- Kit `followup-4-production-apply-20261210` built and locally rehearsed against an
  exact mirror of production's Release 4 post-state (`RESULT EQUAL` across all 1,453
  functions and 268 tables). All 11 `SHA256SUMS` lines `OK`.
- `p-session`: rc 0 (`postgres`, `2min`, `"$user", public, extensions`); `p-error`: rc 3 (`P0001`).
- `prechecks.json`: ledger `305` / `20261122200000`, `17/17` guards `ok`,
  `1/1` `constraint_guards` `ok`, `3/3` `must_be_zero=0` — all equal mirror.
- `fp-pre.json`: `EQUAL batch 1 pre-state summary`.
- `sizes`/`context`: `generated_exports=0`, `export_archive_jobs=0`,
  `retention_due_phases=197`, `live_embryo_draft_phases=0`, `pending_account_deletions=1`.

Owner gave Go via clickable confirmation before step 5.

## Whole-release dry run and batch 1 (steps 5–6)

- `dry-all`: rc 3, sentinel `True`; `fp-after-dry-all`: `EQUAL batch 1 pre-state summary`.

| Batch | Dry run | After dry | Apply | Post | Ledger |
| --- | --- | --- | --- | --- | --- |
| 1 | rc 3, sentinel True | EQUAL pre | rc 0 | EQUAL post | 307 / `20261209110000` |
