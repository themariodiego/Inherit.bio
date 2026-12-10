# Release 2 guarded production release, 10 December 2026 (UTC)

Transport: Supabase Management API SQL endpoint (`../../api/api-run.py`), project
`zuvloczwgrayonqabnss`, following `../../api/RUNBOOK.md` and `../../guarded/README.md`.
Owner approved back-to-back execution of Releases 2, 3, and 4 followed by a single
merge of PR #326 (`owner-review.md` §4 / Release 3 README open point).

## Preconditions and read-only pre-checks (steps 1–4, before owner Go)

- `generate.py --head e81bd2be final` matched tree `259a56dd` (`77d04563`); all
  `SHA256SUMS` lines `OK`.
- `p-session`: rc 0 (`postgres`, `2min`, `"$user", public, extensions`); `p-error`: rc 3 (`P0001`).
- `prechecks.json`: ledger `273` / `20261016221000`, `19/19` guards `ok`,
  `9/9` `must_be_zero=0`, `1/1` `compat_must_be_zero=0`, `definitions` equal mirror.
- `fp-pre.json`: `EQUAL batch 1 pre-state summary`.
- `d081.json`: `true`.

Owner gave Go via clickable confirmation before step 5.

## Whole-release dry run and batches (steps 5–6)

- `dry-all`: rc 3, sentinel `True`; `fp-after-dry-all`: `EQUAL batch 1 pre-state summary`.

| Batch | Dry run | After dry | Apply | Post | Ledger |
| --- | --- | --- | --- | --- | --- |
| 1 | rc 3, sentinel True | EQUAL pre | rc 0 | EQUAL post | 277 / `20261023110000` |
| 2 | rc 3, sentinel True | EQUAL pre | rc 0 | EQUAL post | 280 / `20261023140000` |
