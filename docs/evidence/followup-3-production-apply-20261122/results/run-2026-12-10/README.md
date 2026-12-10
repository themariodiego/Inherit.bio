# Release 4 guarded production release, 10 December 2026 (UTC)

Transport: Supabase Management API SQL endpoint (`../../api/api-run.py`), project
`zuvloczwgrayonqabnss`, following `../../api/RUNBOOK.md` and `../../guarded/README.md`.

## Preconditions and read-only pre-checks (steps 1–4, before owner Go)

- `generate.py --head 049c4b03 final` matched tree `d43b12a8`; all 21 `SHA256SUMS` lines `OK`.
- `p-session`: rc 0 (`postgres`, `2min`, `"$user", public, extensions`); `p-error`: rc 3 (`P0001`).
- `prechecks.json`: ledger `284` / `20261025400000`, `87/87` guards `ok`,
  `5/5` `constraint_guards` `ok`, `31/31` `must_be_zero=0`, `context_locks` equal mirror.
- `fp-pre.json`: `EQUAL batch 1 pre-state summary`.

Owner gave Go via clickable confirmation before step 5.

## Whole-release dry run and batches (steps 5–6)

- `dry-all`: rc 3, sentinel `True`; `fp-after-dry-all`: `EQUAL batch 1 pre-state summary`.

| Batch | Dry run | After dry | Apply | Post | Ledger |
| --- | --- | --- | --- | --- | --- |
| 1 | rc 3, sentinel True | EQUAL pre | rc 0 | EQUAL post | 286 / `20261119120000` |
| 2 | rc 3, sentinel True | EQUAL pre | rc 0 | EQUAL post | 291 / `20261120100000` |
| 3 | rc 3, sentinel True | EQUAL pre | rc 0 | EQUAL post | 292 / `20261120110000` |
| 4 | rc 3, sentinel True | EQUAL pre | rc 0 | EQUAL post | 305 / `20261122200000` |
